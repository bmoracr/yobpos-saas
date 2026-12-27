import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  requirePlatformSession,
  verifyPassword,
} from "@/lib/auth";
import { canPlatformRole } from "@/lib/platform-rbac";
import { recordPlatformAudit } from "@/lib/platform-audit";
import {
  createTenantBackupSnapshot,
  verifyTenantBackupIntegrity,
  type TenantBackupSnapshot,
} from "@/lib/tenant-backup";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("VERIFY") }),
  z.object({
    action: z.literal("RESTORE"),
    confirmPassword: z.string().min(1, "Ingrese su contraseña actual."),
    confirmTenantName: z.string().trim().min(1, "Confirme el nombre exacto del comercio."),
  }),
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requirePlatformSession("DATABASE_VIEW");
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";

    const backup = await prisma.tenantBackup.findUnique({
      where: { id },
      include: { tenant: { select: { name: true } } },
    });
    if (!backup) {
      return NextResponse.json({ error: "Respaldo no encontrado." }, { status: 404 });
    }

    if (download) {
      const safeName = backup.tenant.name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 40);
      return new NextResponse(backup.snapshotJson, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="yobpos-backup-${safeName}-${backup.id.slice(-6)}.json"`,
        },
      });
    }

    return NextResponse.json({
      backup: {
        id: backup.id,
        tenantId: backup.tenantId,
        tenantName: backup.tenant.name,
        backupType: backup.backupType,
        status: backup.status,
        sizeBytes: backup.sizeBytes,
        sha256Checksum: backup.sha256Checksum,
        recordCountsJson: backup.recordCountsJson,
        note: backup.note,
        verifiedAt: backup.verifiedAt,
        createdAt: backup.createdAt,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePlatformSession("DATABASE_VIEW");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Acción inválida." },
        { status: 400 }
      );
    }

    const backup = await prisma.tenantBackup.findUnique({
      where: { id },
      include: { tenant: { select: { id: true, name: true } } },
    });
    if (!backup) {
      return NextResponse.json({ error: "Respaldo no encontrado." }, { status: 404 });
    }

    if (parsed.data.action === "VERIFY") {
      const result = await verifyTenantBackupIntegrity(backup.id);
      const operationId = await recordPlatformAudit({
        actorUserId: session.userId,
        actorName: session.name,
        actorRole: session.platformRole,
        action: "BACKUP_VERIFIED",
        module: "databases",
        targetTenantId: backup.tenantId,
        targetTenantName: backup.tenant.name,
        entityType: "TenantBackup",
        entityId: backup.id,
        summary: `Integridad SHA-256 verificada para respaldo ${backup.id}: ${result?.valid ? "ÍNTEGRO" : "CORRUPTO"}.`,
        result: result?.valid ? "SUCCESS" : "FAILED",
        severity: result?.valid ? "INFO" : "CRITICAL",
      });
      return NextResponse.json({ operationId, verification: result });
    }

    // RESTORE requiere permiso destructivo + step-up password + confirmación exacta + respaldo previo
    if (!canPlatformRole(session.platformRole, "DATABASE_DESTRUCTIVE")) {
      return NextResponse.json(
        { error: "Solo el Propietario de Plataforma puede restaurar respaldos." },
        { status: 403 }
      );
    }

    if (parsed.data.confirmTenantName !== backup.tenant.name) {
      return NextResponse.json(
        { error: "El nombre del comercio no coincide exactamente con el respaldo." },
        { status: 400 }
      );
    }

    const adminUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { passwordHash: true },
    });
    const ok = adminUser
      ? await verifyPassword(parsed.data.confirmPassword, adminUser.passwordHash)
      : false;
    if (!ok) {
      return NextResponse.json(
        { error: "Contraseña de confirmación incorrecta." },
        { status: 403 }
      );
    }

    const verification = await verifyTenantBackupIntegrity(backup.id);
    if (!verification?.valid) {
      return NextResponse.json(
        { error: "La verificación SHA-256 falló. Restauración cancelada." },
        { status: 400 }
      );
    }

    // Respaldo obligatorio previo antes de restaurar
    const preBackup = await createTenantBackupSnapshot({
      tenantId: backup.tenantId,
      backupType: "PRE_RESET",
      actorUserId: session.userId,
      actorName: session.name,
      note: `Respaldo automático previo a restaurar ${backup.id}`,
    });

    const snap = JSON.parse(backup.snapshotJson) as TenantBackupSnapshot;
    const tenantId = backup.tenantId;

    await prisma.$transaction(async (tx) => {
      // Restauración segura de configuración y catálogos maestros del comercio (sin afectar otros tenants)
      if (snap.categories?.length) {
        for (const cat of snap.categories) {
          const catId = String(cat.id);
          await tx.category.upsert({
            where: { id: catId },
            update: { name: String(cat.name), color: String(cat.color || "#059669") },
            create: {
              id: catId,
              tenantId,
              name: String(cat.name),
              color: String(cat.color || "#059669"),
            },
          });
        }
      }

      if (snap.products?.length) {
        for (const p of snap.products) {
          const pid = String(p.id);
          await tx.product.upsert({
            where: { id: pid },
            update: {
              name: String(p.name),
              price: Number(p.price || 0),
              cost: Number(p.cost || 0),
              stock: Number(p.stock || 0),
              isActive: Boolean(p.isActive ?? true),
            },
            create: {
              id: pid,
              tenantId,
              categoryId: p.categoryId ? String(p.categoryId) : null,
              name: String(p.name),
              description: String(p.description || ""),
              sku: String(p.sku || pid),
              barcode: String(p.barcode || ""),
              cabysCode: String(p.cabysCode || "6222100000000"),
              ivaRate: Number(p.ivaRate ?? 13),
              ivaTariffCode: String(p.ivaTariffCode || "08"),
              unitOfMeasure: String(p.unitOfMeasure || "Unid"),
              allowDecimalQty: Boolean(p.allowDecimalQty ?? false),
              hasVariants: Boolean(p.hasVariants ?? false),
              price: Number(p.price || 0),
              cost: Number(p.cost || 0),
              stock: Number(p.stock || 0),
              minStock: Number(p.minStock ?? 5),
              isActive: Boolean(p.isActive ?? true),
            },
          });
        }
      }

      if (snap.customers?.length) {
        for (const c of snap.customers) {
          const cid = String(c.id);
          await tx.customer.upsert({
            where: { id: cid },
            update: {
              name: String(c.name),
              phone: String(c.phone || ""),
              creditLimit: Number(c.creditLimit ?? 50000),
              creditEnabled: Boolean(c.creditEnabled ?? true),
              isActive: Boolean(c.isActive ?? true),
            },
            create: {
              id: cid,
              tenantId,
              name: String(c.name),
              idType: String(c.idType || "01"),
              taxId: String(c.taxId || ""),
              phone: String(c.phone || ""),
              email: String(c.email || ""),
              creditLimit: Number(c.creditLimit ?? 50000),
              creditEnabled: Boolean(c.creditEnabled ?? true),
              notes: String(c.notes || ""),
              isActive: Boolean(c.isActive ?? true),
            },
          });
        }
      }

      await tx.tenantBackup.update({
        where: { id: backup.id },
        data: { status: "RESTORED" },
      });
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "BACKUP_RESTORED",
      module: "databases",
      targetTenantId: tenantId,
      targetTenantName: backup.tenant.name,
      entityType: "TenantBackup",
      entityId: backup.id,
      summary: `Respaldo ${backup.id} restaurado en "${backup.tenant.name}" (respaldo previo obligatorio: ${preBackup.backup.id}).`,
      after: {
        restoredCategories: snap.categories?.length || 0,
        restoredProducts: snap.products?.length || 0,
        restoredCustomers: snap.customers?.length || 0,
        preBackupId: preBackup.backup.id,
      },
      severity: "CRITICAL",
    });

    return NextResponse.json({
      operationId,
      preBackupId: preBackup.backup.id,
      restored: {
        categories: snap.categories?.length || 0,
        products: snap.products?.length || 0,
        customers: snap.customers?.length || 0,
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

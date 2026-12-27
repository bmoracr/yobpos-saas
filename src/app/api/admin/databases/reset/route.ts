import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  apiErrorResponse,
  requirePlatformSession,
  verifyPassword,
} from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";
import { createTenantBackupSnapshot } from "@/lib/tenant-backup";

const resetSchema = z.object({
  tenantId: z.string().min(1, "Seleccione explícitamente un comercio."),
  operation: z.enum([
    "CLEAR_TEST_DATA",
    "RESET_CONFIG",
    "RESET_MODULE_PRODUCTS",
    "RESET_MODULE_CUSTOMERS",
    "RESET_MODULE_SALES",
    "PURGE_TENANT",
  ]),
  confirmTenantName: z
    .string()
    .trim()
    .min(1, "Escriba el nombre exacto del comercio para confirmar."),
  confirmPassword: z
    .string()
    .min(1, "Ingrese su contraseña actual para autorizar esta operación crítica."),
  reason: z.string().trim().min(5, "Indique el motivo del restablecimiento.").max(300),
});

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("DATABASE_DESTRUCTIVE");
    const body = await request.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const tenant = await prisma.tenant.findUnique({
      where: { id: d.tenantId },
      select: { id: true, name: true, operationalStatus: true },
    });
    if (!tenant) {
      return NextResponse.json({ error: "Comercio no encontrado." }, { status: 404 });
    }

    if (d.confirmTenantName !== tenant.name) {
      return NextResponse.json(
        { error: `Confirmación fallida: debe escribir exactamente "${tenant.name}".` },
        { status: 400 }
      );
    }

    if (d.operation === "PURGE_TENANT") {
      if (tenant.id === session.homeTenantId) {
        return NextResponse.json(
          { error: "No puede eliminar el comercio principal de su cuenta administrativa." },
          { status: 400 }
        );
      }
      if (tenant.operationalStatus !== "ARCHIVED") {
        return NextResponse.json(
          {
            error:
              "Por seguridad, primero debe archivar el comercio antes de ejecutar una eliminación definitiva.",
          },
          { status: 400 }
        );
      }
    }

    const adminUser = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { passwordHash: true },
    });
    const passwordOk = adminUser
      ? await verifyPassword(d.confirmPassword, adminUser.passwordHash)
      : false;
    if (!passwordOk) {
      return NextResponse.json(
        { error: "Contraseña administrativa incorrecta." },
        { status: 403 }
      );
    }

    // Respaldo previo obligatorio para poder recuperar datos si fuera necesario
    const { backup: preBackup } = await createTenantBackupSnapshot({
      tenantId: tenant.id,
      backupType: "PRE_RESET",
      actorUserId: session.userId,
      actorName: session.name,
      note: `Respaldo obligatorio previo a ${d.operation}: ${d.reason}`,
    });

    const affected: Record<string, number> = {};

    await prisma.$transaction(async (tx) => {
      const tId = tenant.id;

      if (d.operation === "CLEAR_TEST_DATA" || d.operation === "RESET_MODULE_SALES") {
        const cn = await tx.creditNote.deleteMany({ where: { tenantId: tId } });
        const sl = await tx.sale.deleteMany({ where: { tenantId: tId } });
        const cm = await tx.cashMovement.deleteMany({ where: { tenantId: tId } });
        const cs = await tx.cashRegisterSession.deleteMany({ where: { tenantId: tId } });
        const im = await tx.inventoryMovement.deleteMany({ where: { tenantId: tId } });
        await tx.tenant.update({
          where: { id: tId },
          data: { nextTeSeq: 1, nextFeSeq: 1, nextNcSeq: 1 },
        });
        affected.creditNotes = cn.count;
        affected.sales = sl.count;
        affected.cashMovements = cm.count;
        affected.cashSessions = cs.count;
        affected.inventoryMovements = im.count;
      }

      if (d.operation === "RESET_CONFIG") {
        await tx.tenant.update({
          where: { id: tId },
          data: {
            brandColor: "#059669",
            receiptFooter: "¡Gracias por su compra! Pura Vida.",
            usdExchangeRate: 515,
            onboardingDismissed: false,
            featureOverridesJson: "{}",
          },
        });
        affected.configReset = 1;
      }

      if (d.operation === "RESET_MODULE_PRODUCTS") {
        const im = await tx.inventoryMovement.deleteMany({ where: { tenantId: tId } });
        const si = await tx.saleItem.deleteMany({
          where: { sale: { tenantId: tId } },
        });
        const pv = await tx.productVariant.deleteMany({ where: { tenantId: tId } });
        const pr = await tx.product.deleteMany({ where: { tenantId: tId } });
        const ct = await tx.category.deleteMany({ where: { tenantId: tId } });
        affected.inventoryMovements = im.count;
        affected.saleItems = si.count;
        affected.variants = pv.count;
        affected.products = pr.count;
        affected.categories = ct.count;
      }

      if (d.operation === "RESET_MODULE_CUSTOMERS") {
        const cp = await tx.creditPayment.deleteMany({ where: { tenantId: tId } });
        const ca = await tx.creditAccount.deleteMany({ where: { tenantId: tId } });
        const cu = await tx.customer.deleteMany({ where: { tenantId: tId } });
        affected.creditPayments = cp.count;
        affected.creditAccounts = ca.count;
        affected.customers = cu.count;
      }

      if (d.operation === "PURGE_TENANT") {
        await tx.tenant.delete({ where: { id: tId } });
        affected.tenantPurged = 1;
      }
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "TENANT_RESET",
      module: "databases",
      targetTenantId: d.operation === "PURGE_TENANT" ? null : tenant.id,
      targetTenantName: tenant.name,
      entityType: "Tenant",
      entityId: tenant.id,
      summary: `Operación controlada ${d.operation} ejecutada únicamente sobre "${tenant.name}". Respaldo previo: ${preBackup.id}. Motivo: ${d.reason}`,
      after: { operation: d.operation, affected, preBackupId: preBackup.id },
      severity: "CRITICAL",
    });

    return NextResponse.json({
      operationId,
      preBackupId: preBackup.id,
      affected,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

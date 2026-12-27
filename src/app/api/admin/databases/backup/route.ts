import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";
import { createTenantBackupSnapshot } from "@/lib/tenant-backup";

const createBackupSchema = z.object({
  tenantId: z.string().min(1, "Seleccione un comercio explícitamente."),
  note: z.string().trim().max(300).optional().default(""),
});

const policySchema = z.object({
  autoBackupEnabled: z.boolean(),
  frequency: z.enum(["DAILY", "WEEKLY", "MONTHLY"]),
  retentionCount: z.number().int().min(3).max(90),
});

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("DATABASE_BACKUP");
    const body = await request.json();
    const parsed = createBackupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: parsed.data.tenantId },
      select: { id: true, name: true },
    });
    if (!tenant) {
      return NextResponse.json({ error: "Comercio no encontrado." }, { status: 404 });
    }

    const { backup, recordCounts } = await createTenantBackupSnapshot({
      tenantId: tenant.id,
      backupType: "MANUAL",
      actorUserId: session.userId,
      actorName: session.name,
      note: parsed.data.note || "Respaldo manual desde Centro de Control Global",
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "BACKUP_CREATED",
      module: "databases",
      targetTenantId: tenant.id,
      targetTenantName: tenant.name,
      entityType: "TenantBackup",
      entityId: backup.id,
      summary: `Respaldo manual creado para "${tenant.name}" (${backup.sizeBytes} bytes, SHA-256 verificado).`,
      after: { sha256: backup.sha256Checksum, recordCounts },
      severity: "INFO",
    });

    return NextResponse.json({ operationId, backup, recordCounts }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requirePlatformSession("DATABASE_BACKUP");
    const body = await request.json();
    const parsed = policySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Política inválida." },
        { status: 400 }
      );
    }

    await prisma.platformSetting.upsert({
      where: { id: "global" },
      update: {
        backupPolicyJson: JSON.stringify(parsed.data),
        updatedByName: session.name,
      },
      create: {
        id: "global",
        backupPolicyJson: JSON.stringify(parsed.data),
        updatedByName: session.name,
      },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_SETTING_UPDATED",
      module: "databases",
      entityType: "PlatformSetting",
      entityId: "global",
      summary: `Política de respaldos actualizada (${parsed.data.autoBackupEnabled ? `activa ${parsed.data.frequency}` : "manual"}).`,
      after: parsed.data,
      severity: "INFO",
    });

    return NextResponse.json({ operationId, backupPolicy: parsed.data });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

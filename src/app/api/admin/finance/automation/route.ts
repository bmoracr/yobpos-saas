import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import {
  ensurePlatformDefaults,
  recordPlatformAudit,
} from "@/lib/platform-audit";

export async function POST() {
  try {
    const session = await requirePlatformSession("FINANCE_MANAGE");
    await ensurePlatformDefaults();

    const setting = await prisma.platformSetting.findUnique({
      where: { id: "global" },
    });
    const graceDays = setting?.defaultGraceDays ?? 5;
    const autoSuspend = setting?.autoSuspendOverdue ?? true;
    const now = new Date();

    const tenants = await prisma.tenant.findMany({
      include: { subscription: true },
    });

    const movedToGrace: string[] = [];
    const suspendedTenants: string[] = [];
    const markedOverdue: string[] = [];

    for (const t of tenants) {
      const sub = t.subscription;
      if (!sub) continue;
      if (t.operationalStatus === "ARCHIVED" || sub.financialStatus === "CANCELLED") {
        continue;
      }

      // Paso 1: Detectar vencidos sin gracia vigente -> iniciar período de gracia y notificar
      if (
        sub.currentPeriodEnd < now &&
        ["UP_TO_DATE", "TRIAL", "PENDING_PAYMENT"].includes(sub.financialStatus) &&
        !sub.gracePeriodEndsAt
      ) {
        const graceEndsAt = new Date(now.getTime() + graceDays * 86400000);
        await prisma.$transaction(async (tx) => {
          await tx.subscription.update({
            where: { tenantId: t.id },
            data: {
              financialStatus: "GRACE_PERIOD",
              gracePeriodEndsAt: graceEndsAt,
              status: "PAST_DUE",
            },
          });
          await tx.platformAnnouncement.create({
            data: {
              title: "Aviso de pago vencido — Período de gracia activo",
              message: `Tu suscripción (${sub.planCode}) venció. Tienes ${graceDays} días de gracia hasta el ${graceEndsAt.toISOString().slice(0, 10)} para reportar tu pago y evitar la suspensión del servicio.`,
              severity: "WARN",
              targetTenantId: t.id,
              isActive: true,
              createdByName: "Automatización Financiera",
            },
          });
        });
        movedToGrace.push(t.name);
        continue;
      }

      // Paso 2: Si el período de gracia ya venció -> marcar moroso y suspender si aplica
      if (
        sub.financialStatus === "GRACE_PERIOD" &&
        sub.gracePeriodEndsAt &&
        sub.gracePeriodEndsAt < now
      ) {
        await prisma.$transaction(async (tx) => {
          await tx.subscription.update({
            where: { tenantId: t.id },
            data: {
              financialStatus: "OVERDUE",
              status: "PAST_DUE",
            },
          });
          if (autoSuspend && t.id !== session.tenantId) {
            await tx.tenant.update({
              where: { id: t.id },
              data: {
                operationalStatus: "SUSPENDED",
                suspendedAt: now,
                suspendedReason:
                  "Suspensión automática por mora tras vencer período de gracia.",
              },
            });
          }
        });
        markedOverdue.push(t.name);
        if (autoSuspend && t.id !== session.tenantId) {
          suspendedTenants.push(t.name);
        }
      }
    }

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "FINANCE_AUTOMATION_RUN",
      module: "finance",
      entityType: "PlatformSetting",
      entityId: "global",
      summary: `Automatización ejecutada: ${movedToGrace.length} en gracia, ${markedOverdue.length} morosos, ${suspendedTenants.length} suspendidos.`,
      after: { movedToGrace, markedOverdue, suspendedTenants, graceDays, autoSuspend },
      severity: suspendedTenants.length > 0 ? "WARN" : "INFO",
    });

    return NextResponse.json({
      operationId,
      movedToGrace,
      markedOverdue,
      suspendedTenants,
      policy: { graceDays, autoSuspend },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

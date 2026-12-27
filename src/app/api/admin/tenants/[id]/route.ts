import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { getSaasPlan } from "@/lib/constants";
import { recordPlatformAudit } from "@/lib/platform-audit";
import {
  canPlatformRole,
  deriveDisplayStatus,
} from "@/lib/platform-rbac";

const patchTenantSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("ENABLE"),
    reason: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("ACTIVATE"),
    reason: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("SUSPEND"),
    reason: z.string().trim().min(3, "Indique el motivo de suspensión.").max(240),
  }),
  z.object({
    action: z.literal("REACTIVATE"),
    reason: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("DISABLE_TEMP"),
    reason: z.string().trim().min(3, "Indique el motivo de desactivación.").max(240),
  }),
  z.object({
    action: z.literal("CANCEL_SUBSCRIPTION"),
    reason: z.string().trim().min(3, "Indique el motivo de cancelación.").max(240),
  }),
  z.object({
    action: z.literal("CHANGE_PLAN"),
    planCode: z.string().trim().min(2).max(40),
    billingCycle: z.enum(["MONTHLY", "ANNUAL"]).optional(),
    reason: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("UPDATE_EXPIRATION"),
    currentPeriodEnd: z.string().min(8, "Fecha de vencimiento inválida."),
    reason: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("GRANT_GRACE"),
    graceDays: z.number().int().min(1).max(60),
    reason: z.string().trim().max(240).optional().default(""),
  }),
  z.object({
    action: z.literal("ARCHIVE"),
    reason: z.string().trim().min(3, "Indique el motivo de archivado.").max(240),
  }),
  z.object({
    action: z.literal("UPDATE_INFO"),
    name: z.string().trim().min(2).max(120).optional(),
    legalName: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(30).optional(),
    sinpePhone: z.string().trim().max(30).optional(),
    email: z.string().trim().email().optional(),
    branchesCount: z.number().int().min(1).max(100).optional(),
  }),
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requirePlatformSession("TENANTS_VIEW");
    const { id } = await context.params;

    const [tenant, auditLogs, lastSale, lastEvent] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id },
        include: {
          subscription: true,
          users: {
            select: {
              id: true,
              name: true,
              email: true,
              username: true,
              role: true,
              platformRole: true,
              isActive: true,
              createdAt: true,
            },
            orderBy: { createdAt: "asc" },
          },
          subscriptionPayments: {
            orderBy: { createdAt: "desc" },
            take: 30,
          },
          planHistory: {
            orderBy: { createdAt: "desc" },
            take: 25,
          },
          _count: {
            select: {
              products: true,
              sales: true,
              customers: true,
              cashSessions: true,
              backups: true,
            },
          },
        },
      }),
      prisma.platformAuditLog.findMany({
        where: { targetTenantId: id },
        orderBy: { createdAt: "desc" },
        take: 40,
      }),
      prisma.sale.findFirst({
        where: { tenantId: id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
      prisma.productEvent.findFirst({
        where: { tenantId: id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ]);

    if (!tenant) {
      return NextResponse.json({ error: "Comercio no encontrado." }, { status: 404 });
    }

    const candidates = [
      tenant.lastActivityAt,
      lastSale?.createdAt || null,
      lastEvent?.createdAt || null,
    ].filter((d): d is Date => Boolean(d));
    const lastActivityAt =
      candidates.length > 0
        ? candidates.reduce((latest, cur) => (cur > latest ? cur : latest))
        : null;

    const financialStatus = tenant.subscription?.financialStatus || "TRIAL";

    return NextResponse.json({
      tenant: {
        ...tenant,
        lastActivityAt,
        displayStatus: deriveDisplayStatus(tenant.operationalStatus, financialStatus),
      },
      auditLogs,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePlatformSession("TENANTS_VIEW");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchTenantSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Acción inválida." },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const requiredPermission =
      payload.action === "UPDATE_INFO" ? "TENANTS_MANAGE" : "TENANTS_LIFECYCLE";

    if (!canPlatformRole(session.platformRole, requiredPermission)) {
      return NextResponse.json(
        { error: "Su rol administrativo no tiene permiso para ejecutar esta acción." },
        { status: 403 }
      );
    }

    const existing = await prisma.tenant.findUnique({
      where: { id },
      include: { subscription: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Comercio no encontrado." }, { status: 404 });
    }

    // Protección contra auto-bloqueo del comercio del propio Super Admin
    if (
      existing.id === session.tenantId &&
      ["SUSPEND", "DISABLE_TEMP", "ARCHIVE"].includes(payload.action)
    ) {
      return NextResponse.json(
        {
          error:
            "Por seguridad no puede suspender, desactivar ni archivar el comercio principal al que está vinculada su propia cuenta de plataforma.",
        },
        { status: 400 }
      );
    }

    const beforeSnapshot = {
      operationalStatus: existing.operationalStatus,
      suspendedReason: existing.suspendedReason,
      branchesCount: existing.branchesCount,
      planCode: existing.subscription?.planCode || null,
      financialStatus: existing.subscription?.financialStatus || null,
      subscriptionStatus: existing.subscription?.status || null,
      currentPeriodEnd: existing.subscription?.currentPeriodEnd?.toISOString() || null,
      gracePeriodEndsAt: existing.subscription?.gracePeriodEndsAt?.toISOString() || null,
    };

    const now = new Date();
    let auditAction = "TENANT_UPDATED";
    let auditSummary = "";
    let auditSeverity: "INFO" | "WARN" | "CRITICAL" = "INFO";

    const updated = await prisma.$transaction(async (tx) => {
      let tenant = existing;
      let subscription = existing.subscription;

      switch (payload.action) {
        case "ENABLE": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              operationalStatus:
                subscription?.financialStatus === "TRIAL" ? "TRIAL" : "ACTIVE",
              suspendedAt: null,
              suspendedReason: "",
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_ENABLED";
          auditSummary = `Comercio "${existing.name}" habilitado.${payload.reason ? ` Motivo: ${payload.reason}` : ""}`;
          break;
        }
        case "ACTIVATE": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              operationalStatus: "ACTIVE",
              suspendedAt: null,
              suspendedReason: "",
              archivedAt: null,
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_ACTIVATED";
          auditSummary = `Comercio "${existing.name}" activado operativamente (estado financiero independiente conservado).`;
          break;
        }
        case "SUSPEND": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              operationalStatus: "SUSPENDED",
              suspendedAt: now,
              suspendedReason: payload.reason,
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_SUSPENDED";
          auditSummary = `Comercio "${existing.name}" suspendido. Motivo: ${payload.reason}`;
          auditSeverity = "CRITICAL";
          break;
        }
        case "REACTIVATE": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              operationalStatus: "ACTIVE",
              suspendedAt: null,
              suspendedReason: "",
              archivedAt: null,
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_REACTIVATED";
          auditSummary = `Comercio "${existing.name}" reactivado.${payload.reason ? ` Nota: ${payload.reason}` : ""}`;
          auditSeverity = "WARN";
          break;
        }
        case "DISABLE_TEMP": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              operationalStatus: "DISABLED",
              suspendedAt: now,
              suspendedReason: payload.reason,
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_DISABLED_TEMP";
          auditSummary = `Comercio "${existing.name}" desactivado temporalmente. Motivo: ${payload.reason}`;
          auditSeverity = "WARN";
          break;
        }
        case "CANCEL_SUBSCRIPTION": {
          if (!subscription) {
            throw new Error("El comercio no tiene suscripción configurada.");
          }
          subscription = await tx.subscription.update({
            where: { tenantId: id },
            data: {
              status: "CANCELLED",
              financialStatus: "CANCELLED",
              cancelledAt: now,
              cancelReason: payload.reason,
            },
          });
          auditAction = "SUBSCRIPTION_CANCELLED";
          auditSummary = `Suscripción financiera de "${existing.name}" cancelada. Motivo: ${payload.reason}`;
          auditSeverity = "CRITICAL";
          break;
        }
        case "CHANGE_PLAN": {
          if (!subscription) {
            throw new Error("El comercio no tiene suscripción configurada.");
          }
          const dbPlan = await tx.subscriptionPlan.findUnique({
            where: { code: payload.planCode },
          });
          const fallback = getSaasPlan(payload.planCode);
          const nextCycle = payload.billingCycle || subscription.billingCycle;
          const nextPrice =
            nextCycle === "ANNUAL"
              ? dbPlan?.annualPriceCrc ?? fallback.annualPriceCrc
              : dbPlan?.monthlyPriceCrc ?? fallback.monthlyPriceCrc;
          const prevPlan = subscription.planCode;
          const prevPrice = subscription.priceCrc;

          subscription = await tx.subscription.update({
            where: { tenantId: id },
            data: {
              planCode: dbPlan?.code || fallback.code,
              billingCycle: nextCycle,
              priceCrc: nextPrice,
              maxUsers: dbPlan?.maxUsers ?? fallback.maxUsers,
              maxProducts: dbPlan?.maxProducts ?? fallback.maxProducts,
              maxBranches: dbPlan?.maxBranches ?? subscription.maxBranches,
              maxStorageMb: dbPlan?.maxStorageMb ?? subscription.maxStorageMb,
            },
          });

          await tx.planChangeHistory.create({
            data: {
              tenantId: id,
              fromPlanCode: prevPlan,
              toPlanCode: subscription.planCode,
              fromPriceCrc: prevPrice,
              toPriceCrc: nextPrice,
              billingCycle: nextCycle,
              changedByUserId: session.userId,
              changedByName: session.name,
              reason: payload.reason || "Cambio administrativo de plan",
            },
          });

          auditAction = "SUBSCRIPTION_PLAN_CHANGED";
          auditSummary = `Plan de "${existing.name}" actualizado de ${prevPlan} a ${subscription.planCode} (${nextCycle}).`;
          break;
        }
        case "UPDATE_EXPIRATION": {
          if (!subscription) {
            throw new Error("El comercio no tiene suscripción configurada.");
          }
          const nextDate = new Date(payload.currentPeriodEnd);
          if (Number.isNaN(nextDate.getTime())) {
            throw new Error("Fecha de vencimiento inválida.");
          }
          subscription = await tx.subscription.update({
            where: { tenantId: id },
            data: {
              currentPeriodEnd: nextDate,
              financialStatus:
                nextDate > now && subscription.financialStatus === "OVERDUE"
                  ? "UP_TO_DATE"
                  : subscription.financialStatus,
              status:
                nextDate > now && subscription.status === "PAST_DUE"
                  ? "ACTIVE"
                  : subscription.status,
            },
          });
          auditAction = "SUBSCRIPTION_EXPIRATION_UPDATED";
          auditSummary = `Vencimiento de "${existing.name}" actualizado a ${nextDate.toISOString().slice(0, 10)}.`;
          break;
        }
        case "GRANT_GRACE": {
          if (!subscription) {
            throw new Error("El comercio no tiene suscripción configurada.");
          }
          const base =
            subscription.gracePeriodEndsAt && subscription.gracePeriodEndsAt > now
              ? subscription.gracePeriodEndsAt
              : now;
          const graceEndsAt = new Date(base.getTime() + payload.graceDays * 86400000);
          subscription = await tx.subscription.update({
            where: { tenantId: id },
            data: {
              gracePeriodEndsAt: graceEndsAt,
              financialStatus: "GRACE_PERIOD",
            },
          });
          auditAction = "SUBSCRIPTION_GRACE_GRANTED";
          auditSummary = `Período de gracia de +${payload.graceDays} días concedido a "${existing.name}" hasta ${graceEndsAt.toISOString().slice(0, 10)}.`;
          auditSeverity = "WARN";
          break;
        }
        case "ARCHIVE": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              operationalStatus: "ARCHIVED",
              archivedAt: now,
              suspendedReason: payload.reason,
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_ARCHIVED";
          auditSummary = `Comercio "${existing.name}" archivado. Motivo: ${payload.reason}`;
          auditSeverity = "CRITICAL";
          break;
        }
        case "UPDATE_INFO": {
          tenant = await tx.tenant.update({
            where: { id },
            data: {
              ...(payload.name ? { name: payload.name } : {}),
              ...(payload.legalName !== undefined ? { legalName: payload.legalName } : {}),
              ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
              ...(payload.sinpePhone !== undefined ? { sinpePhone: payload.sinpePhone } : {}),
              ...(payload.email ? { email: payload.email.toLowerCase() } : {}),
              ...(payload.branchesCount !== undefined
                ? { branchesCount: payload.branchesCount }
                : {}),
            },
            include: { subscription: true },
          });
          auditAction = "TENANT_UPDATED";
          auditSummary = `Información general de "${tenant.name}" actualizada por Super Admin.`;
          break;
        }
      }

      return { tenant, subscription };
    });

    const afterSnapshot = {
      operationalStatus: updated.tenant.operationalStatus,
      suspendedReason: updated.tenant.suspendedReason,
      branchesCount: updated.tenant.branchesCount,
      planCode: updated.subscription?.planCode || null,
      financialStatus: updated.subscription?.financialStatus || null,
      subscriptionStatus: updated.subscription?.status || null,
      currentPeriodEnd: updated.subscription?.currentPeriodEnd?.toISOString() || null,
      gracePeriodEndsAt: updated.subscription?.gracePeriodEndsAt?.toISOString() || null,
    };

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: auditAction,
      module: "tenants",
      targetTenantId: existing.id,
      targetTenantName: updated.tenant.name,
      entityType: "Tenant",
      entityId: existing.id,
      summary: auditSummary,
      before: beforeSnapshot,
      after: afterSnapshot,
      severity: auditSeverity,
    });

    return NextResponse.json({
      operationId,
      tenant: {
        ...updated.tenant,
        subscription: updated.subscription,
        displayStatus: deriveDisplayStatus(
          updated.tenant.operationalStatus,
          updated.subscription?.financialStatus || "TRIAL"
        ),
      },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

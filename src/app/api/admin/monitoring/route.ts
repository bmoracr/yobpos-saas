import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";

export async function GET() {
  try {
    await requirePlatformSession("MONITORING_VIEW");

    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const staleShiftCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Medir latencia real de PostgreSQL
    const t0 = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - t0;

    let dbSizeBytes = 0;
    try {
      const rows = await prisma.$queryRaw<Array<{ size_bytes: bigint | number }>>`
        SELECT pg_database_size(current_database()) AS size_bytes
      `;
      if (rows[0]) dbSizeBytes = Number(rows[0].size_bytes);
    } catch {
      dbSizeBytes = 0;
    }

    const [
      errors24h,
      errors7d,
      recentErrors,
      tenants,
      staleShifts,
      backupsCount,
      activeSupportCount,
      pendingPaymentsCount,
    ] = await Promise.all([
      prisma.productEvent.count({
        where: {
          createdAt: { gte: last24h },
          eventType: { in: ["API_ERROR", "CLIENT_ERROR", "DEAD_CLICK"] },
        },
      }),
      prisma.productEvent.count({
        where: {
          createdAt: { gte: last7d },
          eventType: { in: ["API_ERROR", "CLIENT_ERROR", "DEAD_CLICK"] },
        },
      }),
      prisma.productEvent.findMany({
        where: {
          createdAt: { gte: last7d },
          eventType: { in: ["API_ERROR", "CLIENT_ERROR", "DEAD_CLICK"] },
        },
        include: { tenant: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
      prisma.tenant.findMany({
        include: {
          subscription: {
            select: { financialStatus: true, currentPeriodEnd: true, planCode: true },
          },
          haciendaConfig: {
            select: {
              environment: true,
              lastTestStatus: true,
              lastTestAt: true,
              p12FileName: true,
            },
          },
          paymentGateways: {
            select: {
              provider: true,
              isEnabled: true,
              lastTestStatus: true,
              environment: true,
            },
          },
          backups: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { createdAt: true, status: true },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.cashRegisterSession.findMany({
        where: { status: "OPEN", openedAt: { lt: staleShiftCutoff } },
        include: {
          tenant: { select: { name: true } },
          user: { select: { name: true } },
        },
        take: 20,
      }),
      prisma.tenantBackup.count(),
      prisma.supportSession.count({
        where: { status: "ACTIVE", expiresAt: { gt: now } },
      }),
      prisma.subscriptionPayment.count({
        where: { status: "PENDING_VERIFICATION" },
      }),
    ]);

    const alerts: Array<{
      severity: "CRITICAL" | "WARN" | "INFO";
      title: string;
      detail: string;
      href: string;
    }> = [];

    if (dbLatencyMs > 800) {
      alerts.push({
        severity: "WARN",
        title: "Latencia elevada en PostgreSQL",
        detail: `La consulta de salud tardó ${dbLatencyMs} ms.`,
        href: "/admin/bases-datos",
      });
    }
    if (errors24h > 0) {
      alerts.push({
        severity: errors24h >= 10 ? "CRITICAL" : "WARN",
        title: `${errors24h} error(es) registrados en 24h`,
        detail: "Revisa los endpoints o botones afectados en telemetría.",
        href: "/admin",
      });
    }
    if (pendingPaymentsCount > 0) {
      alerts.push({
        severity: "WARN",
        title: `${pendingPaymentsCount} comprobante(s) pendiente(s) de verificación`,
        detail: "Requieren aprobación o rechazo manual en Finanzas.",
        href: "/admin/finanzas",
      });
    }
    if (staleShifts.length > 0) {
      alerts.push({
        severity: "WARN",
        title: `${staleShifts.length} caja(s) abierta(s) por más de 24 horas`,
        detail: staleShifts.map((s) => `${s.tenant.name} (${s.user.name})`).slice(0, 3).join(", "),
        href: "/admin/comercios",
      });
    }

    const problemTenants = tenants
      .filter((t) => {
        const sub = t.subscription;
        const haciendaErr = t.haciendaConfig?.lastTestStatus === "ERROR";
        const gwErr = t.paymentGateways.some((g) => g.lastTestStatus === "ERROR");
        return (
          t.operationalStatus === "SUSPENDED" ||
          sub?.financialStatus === "OVERDUE" ||
          sub?.financialStatus === "GRACE_PERIOD" ||
          haciendaErr ||
          gwErr
        );
      })
      .map((t) => ({
        id: t.id,
        name: t.name,
        operationalStatus: t.operationalStatus,
        financialStatus: t.subscription?.financialStatus || "TRIAL",
        haciendaStatus: t.haciendaConfig?.lastTestStatus || "UNCONFIGURED",
        gatewayError: t.paymentGateways.some((g) => g.lastTestStatus === "ERROR"),
      }));

    return NextResponse.json({
      health: {
        platformStatus: errors24h >= 20 ? "DEGRADED" : "OPERATIONAL",
        dbStatus: "CONNECTED",
        dbLatencyMs,
        dbSizeBytes,
        errors24h,
        errors7d,
        backupsCount,
        activeSupportCount,
        pendingPaymentsCount,
        staleShiftsCount: staleShifts.length,
        checkedAt: now.toISOString(),
      },
      alerts,
      problemTenants,
      integrations: tenants.map((t) => ({
        tenantId: t.id,
        tenantName: t.name,
        haciendaMode: t.haciendaMode,
        haciendaEnv: t.haciendaConfig?.environment || "LOCAL_SIMULATION",
        haciendaStatus: t.haciendaConfig?.lastTestStatus || "UNCONFIGURED",
        hasP12: Boolean(t.haciendaConfig?.p12FileName),
        gateways: t.paymentGateways,
        lastBackupAt: t.backups[0]?.createdAt || null,
      })),
      recentErrors: recentErrors.map((e) => ({
        id: e.id,
        tenantName: e.tenant?.name || "Público",
        eventType: e.eventType,
        module: e.module,
        path: e.path,
        statusCode: e.statusCode,
        errorMessage: e.errorMessage,
        createdAt: e.createdAt,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

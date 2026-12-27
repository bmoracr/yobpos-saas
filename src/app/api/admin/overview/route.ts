import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { ensurePlatformDefaults } from "@/lib/platform-audit";

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthShortLabel(date: Date): string {
  return date.toLocaleDateString("es-CR", { month: "short" }).replace(".", "");
}

export async function GET() {
  try {
    await requirePlatformSession("PLATFORM_DASHBOARD_VIEW");
    await ensurePlatformDefaults();

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const in7Days = new Date(now.getTime() + 7 * 86400000);
    const last24h = new Date(now.getTime() - 86400000);

    const [tenants, payments, recentErrorsCount, openSupportCount] = await Promise.all([
      prisma.tenant.findMany({
        include: { subscription: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.subscriptionPayment.findMany({
        orderBy: { createdAt: "asc" },
      }),
      prisma.productEvent.count({
        where: {
          createdAt: { gte: last24h },
          eventType: { in: ["API_ERROR", "CLIENT_ERROR", "DEAD_CLICK"] },
        },
      }),
      prisma.supportSession.count({
        where: { status: "ACTIVE", expiresAt: { gt: now } },
      }),
    ]);

    let activeTenants = 0;
    let suspendedTenants = 0;
    let pendingTenants = 0;
    let paidUpToDate = 0;
    let pendingPaymentsTenants = 0;
    let overdueTenants = 0;
    let mrrCrc = 0;
    let upcomingExpirationsCount = 0;

    const planCounts = new Map<string, number>();
    const finStatusCounts = new Map<string, number>();

    const alerts: Array<{
      id: string;
      severity: "CRITICAL" | "WARN" | "INFO";
      title: string;
      detail: string;
      href: string;
    }> = [];

    for (const t of tenants) {
      if (t.operationalStatus === "ACTIVE" || t.operationalStatus === "TRIAL") {
        activeTenants += 1;
      } else if (
        t.operationalStatus === "SUSPENDED" ||
        t.operationalStatus === "DISABLED"
      ) {
        suspendedTenants += 1;
      } else if (t.operationalStatus === "PENDING") {
        pendingTenants += 1;
      }

      const sub = t.subscription;
      if (!sub) continue;

      planCounts.set(sub.planCode, (planCounts.get(sub.planCode) || 0) + 1);
      finStatusCounts.set(
        sub.financialStatus,
        (finStatusCounts.get(sub.financialStatus) || 0) + 1
      );

      if (sub.financialStatus === "UP_TO_DATE") {
        paidUpToDate += 1;
        mrrCrc = round2(
          mrrCrc + (sub.billingCycle === "ANNUAL" ? sub.priceCrc / 12 : sub.priceCrc)
        );
      } else if (sub.financialStatus === "GRACE_PERIOD") {
        mrrCrc = round2(
          mrrCrc + (sub.billingCycle === "ANNUAL" ? sub.priceCrc / 12 : sub.priceCrc)
        );
        pendingPaymentsTenants += 1;
      } else if (sub.financialStatus === "PENDING_PAYMENT") {
        pendingPaymentsTenants += 1;
      } else if (sub.financialStatus === "OVERDUE") {
        overdueTenants += 1;
      }

      if (
        sub.financialStatus !== "CANCELLED" &&
        t.operationalStatus !== "ARCHIVED" &&
        sub.currentPeriodEnd <= in7Days
      ) {
        upcomingExpirationsCount += 1;
      }
    }

    let monthlyRevenueCrc = 0;
    let annualRevenueCrc = 0;
    let approvedPayments = 0;
    let pendingVerificationPayments = 0;
    let rejectedPayments = 0;

    for (const p of payments) {
      if (p.status === "APPROVED") {
        approvedPayments += 1;
        const d = p.verifiedAt || p.paidAt || p.createdAt;
        if (d >= startOfMonth) monthlyRevenueCrc = round2(monthlyRevenueCrc + p.amountCrc);
        if (d >= startOfYear) annualRevenueCrc = round2(annualRevenueCrc + p.amountCrc);
      } else if (p.status === "PENDING_VERIFICATION") {
        pendingVerificationPayments += 1;
      } else if (p.status === "REJECTED") {
        rejectedPayments += 1;
      }
    }

    // Series reales de los últimos 6 meses
    const months: Array<{ key: string; label: string }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: monthKey(d), label: monthShortLabel(d) });
    }

    const growthSeries = months.map((m) => {
      const endOfMonth = new Date(
        Number(m.key.split("-")[0]),
        Number(m.key.split("-")[1]),
        0,
        23,
        59,
        59
      );
      return {
        label: m.label,
        totalTenants: tenants.filter((t) => t.createdAt <= endOfMonth).length,
      };
    });

    const revenueSeries = months.map((m) => {
      const sum = payments
        .filter((p) => {
          if (p.status !== "APPROVED") return false;
          const d = p.verifiedAt || p.paidAt || p.createdAt;
          return monthKey(d) === m.key;
        })
        .reduce((acc, p) => acc + p.amountCrc, 0);
      return { label: m.label, revenueCrc: round2(sum) };
    });

    if (pendingVerificationPayments > 0) {
      alerts.push({
        id: "pending-proofs",
        severity: "WARN",
        title: `${pendingVerificationPayments} comprobante(s) por validar`,
        detail: "Pagos manuales reportados esperando aprobación o rechazo.",
        href: "/admin/finanzas",
      });
    }
    if (overdueTenants > 0) {
      alerts.push({
        id: "overdue",
        severity: "CRITICAL",
        title: `${overdueTenants} comercio(s) con pago vencido`,
        detail: "Revisa el módulo de Finanzas o ejecuta la automatización de mora.",
        href: "/admin/finanzas",
      });
    }
    if (suspendedTenants > 0) {
      alerts.push({
        id: "suspended",
        severity: "CRITICAL",
        title: `${suspendedTenants} comercio(s) suspendido(s)`,
        detail: "Verifica motivo de suspensión o reactivación pendiente.",
        href: "/admin/comercios",
      });
    }
    if (recentErrorsCount > 0) {
      alerts.push({
        id: "errors-24h",
        severity: recentErrorsCount >= 10 ? "CRITICAL" : "WARN",
        title: `${recentErrorsCount} error(es) de sistema en 24h`,
        detail: "Inspecciona botones y endpoints afectados en Monitoreo.",
        href: "/admin/monitoreo",
      });
    }
    if (openSupportCount > 0) {
      alerts.push({
        id: "active-support",
        severity: "INFO",
        title: `${openSupportCount} sesión(es) de soporte activa(s)`,
        detail: "Acceso temporal vigente a entornos de clientes.",
        href: "/admin/soporte",
      });
    }

    return NextResponse.json({
      kpis: {
        totalTenants: tenants.length,
        activeTenants,
        suspendedTenants,
        pendingTenants,
        paidUpToDate,
        pendingPaymentsTenants,
        overdueTenants,
        monthlyRevenueCrc,
        annualRevenueCrc,
        mrrCrc,
        upcomingExpirationsCount,
        alertsCount: alerts.length,
      },
      charts: {
        growthSeries,
        revenueSeries,
        planDistribution: Array.from(planCounts.entries()).map(([label, value]) => ({
          label,
          value,
        })),
        subscriptionStatus: Array.from(finStatusCounts.entries()).map(
          ([label, value]) => ({ label, value })
        ),
        paymentBehavior: [
          { label: "Aprobados", value: approvedPayments, color: "#10b981" },
          {
            label: "Pendientes",
            value: pendingVerificationPayments,
            color: "#f59e0b",
          },
          { label: "Rechazados", value: rejectedPayments, color: "#ef4444" },
        ],
      },
      alerts,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

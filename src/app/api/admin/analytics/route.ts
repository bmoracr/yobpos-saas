import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import { CORE_MODULES } from "@/lib/telemetry";
import { FeatureKey, PLAN_FEATURES } from "@/lib/features";

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  try {
    await requireSession(["SUPER_ADMIN"]);
    const { searchParams } = new URL(request.url);
    const rawDays = Number(searchParams.get("days") || "7");
    const days = [1, 7, 30].includes(rawDays) ? rawDays : 7;
    const format = searchParams.get("format") || "";
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [tenants, events, salesInPeriodCount] = await Promise.all([
      prisma.tenant.findMany({
        include: {
          subscription: true,
          _count: {
            select: {
              products: { where: { isActive: true } },
              sales: true,
              users: { where: { isActive: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.productEvent.findMany({
        where: { createdAt: { gte: since } },
        include: {
          tenant: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 2500,
      }),
      prisma.sale.count({
        where: {
          createdAt: { gte: since },
          status: { not: "REFUNDED" },
        },
      }),
    ]);

    if (format === "csv") {
      const headers = [
        "fecha",
        "comercio",
        "tipo_evento",
        "modulo",
        "elemento_o_boton",
        "ruta",
        "estado",
        "http_status",
        "duracion_ms",
        "mensaje_error",
      ];
      const rows = events.map((ev) => [
        ev.createdAt.toISOString(),
        ev.tenant?.name || "Visitante / Público",
        ev.eventType,
        ev.module,
        ev.elementId,
        ev.path,
        ev.status,
        ev.statusCode ?? "",
        ev.durationMs ?? "",
        ev.errorMessage,
      ]);
      const csv = [headers, ...rows]
        .map((row) => row.map(escapeCsvCell).join(","))
        .join("\r\n");

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="yobpos-analitica-${days}d.csv"`,
        },
      });
    }

    // 1. Resumen SaaS y MRR
    let activeTenants = 0;
    let trialTenants = 0;
    let estimatedMrrCrc = 0;

    for (const t of tenants) {
      const sub = t.subscription;
      if (!sub) continue;
      if (sub.status === "ACTIVE") {
        activeTenants += 1;
        const monthlyEq =
          sub.billingCycle === "ANNUAL" ? round2(sub.priceCrc / 12) : sub.priceCrc;
        estimatedMrrCrc = round2(estimatedMrrCrc + monthlyEq);
      } else if (sub.status === "TRIAL") {
        trialTenants += 1;
      }
    }

    // 2. Salud de botones y uso por módulo
    const clickAgg = new Map<
      string,
      { module: string; elementId: string; clicks: number; errors: number }
    >();
    const brokenAgg = new Map<
      string,
      {
        module: string;
        elementId: string;
        path: string;
        errorCount: number;
        deadClickCount: number;
        lastStatusCode: number | null;
        lastErrorMessage: string;
        lastOccurredAt: Date;
        tenants: Set<string>;
      }
    >();
    const moduleAgg = new Map<
      string,
      {
        module: string;
        pageViews: number;
        buttonClicks: number;
        featuresCompleted: number;
        errors: number;
      }
    >();
    for (const mod of CORE_MODULES) {
      moduleAgg.set(mod, {
        module: mod,
        pageViews: 0,
        buttonClicks: 0,
        featuresCompleted: 0,
        errors: 0,
      });
    }
    const featureMap = new Map<string, number>();
    const upgradeAgg = new Map<
      string,
      {
        feature: string;
        label: string;
        requiredPlan: string;
        module: string;
        clicks: number;
        lastOccurredAt: Date;
        tenants: Set<string>;
      }
    >();

    let totalClicks = 0;
    let totalErrors = 0;
    let landingViews = 0;
    let registroViews = 0;

    for (const ev of events) {
      const modEntry = moduleAgg.get(ev.module) || {
        module: ev.module,
        pageViews: 0,
        buttonClicks: 0,
        featuresCompleted: 0,
        errors: 0,
      };
      if (!moduleAgg.has(ev.module)) moduleAgg.set(ev.module, modEntry);

      if (ev.eventType === "PAGE_VIEW") {
        modEntry.pageViews += 1;
        if (ev.module === "landing") landingViews += 1;
        if (ev.module === "registro") registroViews += 1;
      } else if (ev.eventType === "BUTTON_CLICK") {
        totalClicks += 1;
        modEntry.buttonClicks += 1;
        const btnLabel = ev.elementId || ev.path || "Botón sin etiqueta";
        const key = `${ev.module}::${btnLabel}`;
        const prev = clickAgg.get(key) || {
          module: ev.module,
          elementId: btnLabel,
          clicks: 0,
          errors: 0,
        };
        prev.clicks += 1;
        clickAgg.set(key, prev);
      } else if (ev.eventType === "FEATURE_USED") {
        modEntry.featuresCompleted += 1;
        if (ev.elementId) {
          featureMap.set(ev.elementId, (featureMap.get(ev.elementId) || 0) + 1);
        }
      } else if (
        ev.eventType === "API_ERROR" ||
        ev.eventType === "CLIENT_ERROR" ||
        ev.eventType === "DEAD_CLICK"
      ) {
        totalErrors += 1;
        modEntry.errors += 1;

        const btnLabel = ev.elementId || ev.path || "Acción sin etiqueta";
        const clickKey = `${ev.module}::${btnLabel}`;
        const existingClick = clickAgg.get(clickKey);
        if (existingClick) {
          existingClick.errors += 1;
        }

        const brokenKey = `${ev.module}::${btnLabel}::${ev.path}`;
        const prevBroken = brokenAgg.get(brokenKey) || {
          module: ev.module,
          elementId: btnLabel,
          path: ev.path,
          errorCount: 0,
          deadClickCount: 0,
          lastStatusCode: ev.statusCode ?? null,
          lastErrorMessage: ev.errorMessage || "",
          lastOccurredAt: ev.createdAt,
          tenants: new Set<string>(),
        };
        if (ev.eventType === "DEAD_CLICK") {
          prevBroken.deadClickCount += 1;
        } else {
          prevBroken.errorCount += 1;
        }
        if (ev.createdAt >= prevBroken.lastOccurredAt) {
          prevBroken.lastOccurredAt = ev.createdAt;
          if (ev.statusCode) prevBroken.lastStatusCode = ev.statusCode;
          if (ev.errorMessage) prevBroken.lastErrorMessage = ev.errorMessage;
        }
        if (ev.tenant?.name) prevBroken.tenants.add(ev.tenant.name);
        brokenAgg.set(brokenKey, prevBroken);
      } else if (ev.eventType === "FEATURE_LOCKED") {
        const featureKey =
          (ev.elementId || "").replace(/^locked:/, "") || "FEATURE";
        const def = PLAN_FEATURES[featureKey as FeatureKey];
        const prevUpgrade = upgradeAgg.get(featureKey) || {
          feature: featureKey,
          label: def?.label || featureKey,
          requiredPlan: def?.requiredPlanName || "",
          module: ev.module,
          clicks: 0,
          lastOccurredAt: ev.createdAt,
          tenants: new Set<string>(),
        };
        prevUpgrade.clicks += 1;
        if (ev.createdAt >= prevUpgrade.lastOccurredAt) {
          prevUpgrade.lastOccurredAt = ev.createdAt;
        }
        if (ev.tenant?.name) {
          prevUpgrade.tenants.add(ev.tenant.name);
        }
        upgradeAgg.set(featureKey, prevUpgrade);
      }
    }

    const topButtons = Array.from(clickAgg.values())
      .map((item) => {
        const total = item.clicks;
        const success = Math.max(0, total - item.errors);
        const successRatePct = total > 0 ? Math.round((success / total) * 100) : 100;
        return { ...item, successRatePct };
      })
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 15);

    const brokenButtons = Array.from(brokenAgg.values())
      .map((item) => ({
        module: item.module,
        elementId: item.elementId,
        path: item.path,
        errorCount: item.errorCount,
        deadClickCount: item.deadClickCount,
        totalIssues: item.errorCount + item.deadClickCount,
        lastStatusCode: item.lastStatusCode,
        lastErrorMessage: item.lastErrorMessage,
        lastOccurredAt: item.lastOccurredAt,
        affectedTenants: Array.from(item.tenants),
      }))
      .sort((a, b) => b.totalIssues - a.totalIssues);

    const upgradeDemand = Array.from(upgradeAgg.values())
      .map((u) => ({
        feature: u.feature,
        label: u.label,
        requiredPlan: u.requiredPlan,
        module: u.module,
        clicks: u.clicks,
        affectedTenants: Array.from(u.tenants),
        lastOccurredAt: u.lastOccurredAt,
      }))
      .sort((a, b) => b.clicks - a.clicks);

    const moduleUsage = Array.from(moduleAgg.values())
      .filter((m) => m.module !== "other" || m.pageViews + m.buttonClicks > 0)
      .map((m) => ({
        ...m,
        totalActivity: m.pageViews + m.buttonClicks + m.featuresCompleted,
      }))
      .sort((a, b) => b.totalActivity - a.totalActivity);

    const underusedModules = moduleUsage
      .filter((m) => m.totalActivity <= 1 && m.module !== "other")
      .map((m) => m.module);

    const buttonSuccessRatePct =
      totalClicks > 0
        ? Math.max(0, Math.round(((totalClicks - Math.min(totalClicks, totalErrors)) / totalClicks) * 100))
        : 100;

    const tenantsWithSales = tenants.filter((t) => t._count.sales > 0).length;

    return NextResponse.json({
      days,
      saasSummary: {
        totalTenants: tenants.length,
        activeTenants,
        trialTenants,
        estimatedMrrCrc,
        totalSalesInPeriod: salesInPeriodCount,
        totalEvents: events.length,
        totalClicks,
        totalErrors,
        buttonSuccessRatePct,
      },
      brokenButtons,
      topButtons,
      upgradeDemand,
      moduleUsage,
      underusedModules,
      featureBreakdown: Array.from(featureMap.entries())
        .map(([feature, count]) => ({ feature, count }))
        .sort((a, b) => b.count - a.count),
      onboardingFunnel: {
        landingViews,
        registroViews,
        tenantsCreated: tenants.length,
        tenantsWithSales,
      },
      tenants: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        businessType: t.businessType,
        planCode: t.subscription?.planCode || "EMPRENDEDOR",
        status: t.subscription?.status || "TRIAL",
        priceCrc: t.subscription?.priceCrc || 0,
        haciendaMode: t.haciendaMode,
        productsCount: t._count.products,
        salesCount: t._count.sales,
        usersCount: t._count.users,
        createdAt: t.createdAt,
      })),
      recentEvents: events.slice(0, 60).map((ev) => ({
        id: ev.id,
        tenantName: ev.tenant?.name || "Público",
        eventType: ev.eventType,
        module: ev.module,
        elementId: ev.elementId,
        path: ev.path,
        status: ev.status,
        statusCode: ev.statusCode,
        durationMs: ev.durationMs,
        errorMessage: ev.errorMessage,
        createdAt: ev.createdAt,
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

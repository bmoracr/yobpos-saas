"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  Loader2,
  MousePointerClick,
  RefreshCw,
  ScrollText,
  ShieldAlert,
  TrendingUp,
} from "lucide-react";
import { formatCRC, formatDateCR } from "@/lib/format";

interface OverviewData {
  kpis: {
    totalTenants: number;
    activeTenants: number;
    suspendedTenants: number;
    pendingTenants: number;
    paidUpToDate: number;
    pendingPaymentsTenants: number;
    overdueTenants: number;
    monthlyRevenueCrc: number;
    annualRevenueCrc: number;
    mrrCrc: number;
    upcomingExpirationsCount: number;
    alertsCount: number;
  };
  charts: {
    growthSeries: Array<{ label: string; totalTenants: number }>;
    revenueSeries: Array<{ label: string; revenueCrc: number }>;
    planDistribution: Array<{ label: string; value: number }>;
    subscriptionStatus: Array<{ label: string; value: number }>;
    paymentBehavior: Array<{ label: string; value: number; color: string }>;
  };
  alerts: Array<{
    id: string;
    severity: "CRITICAL" | "WARN" | "INFO";
    title: string;
    detail: string;
    href: string;
  }>;
}

interface AnalyticsData {
  days: number;
  saasSummary: {
    totalEvents: number;
    totalClicks: number;
    totalErrors: number;
    buttonSuccessRatePct: number;
    totalSalesInPeriod: number;
  };
  brokenButtons: Array<{
    module: string;
    elementId: string;
    path: string;
    errorCount: number;
    deadClickCount: number;
    lastErrorMessage: string;
    lastOccurredAt: string;
  }>;
  topButtons: Array<{
    module: string;
    elementId: string;
    clicks: number;
    successRatePct: number;
  }>;
  moduleUsage: Array<{
    module: string;
    pageViews: number;
    buttonClicks: number;
    featuresCompleted: number;
    totalActivity: number;
  }>;
}

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<"overview" | "telemetry">("overview");
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, anRes] = await Promise.all([
        fetch("/api/admin/overview"),
        fetch(`/api/admin/analytics?days=${days}`),
      ]);
      if (ovRes.ok) setOverview(await ovRes.json());
      if (anRes.ok) setAnalytics(await anRes.json());
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (loading && !overview) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-fuchsia-600" />
        <span>Cargando Centro de Control Global...</span>
      </div>
    );
  }

  const k = overview?.kpis;
  const maxGrowth = Math.max(
    1,
    ...(overview?.charts.growthSeries.map((g) => g.totalTenants) || [1])
  );
  const maxRev = Math.max(
    1,
    ...(overview?.charts.revenueSeries.map((r) => r.revenueCrc) || [1])
  );
  const totalPlans = Math.max(
    1,
    overview?.charts.planDistribution.reduce((a, b) => a + b.value, 0) || 1
  );
  const totalFin = Math.max(
    1,
    overview?.charts.subscriptionStatus.reduce((a, b) => a + b.value, 0) || 1
  );
  const totalPayBeh = Math.max(
    1,
    overview?.charts.paymentBehavior.reduce((a, b) => a + b.value, 0) || 1
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            Dashboard General del Centro de Control
          </h1>
          <p className="text-xs text-slate-500">
            Visión global en tiempo real de comercios, finanzas, alertas y telemetría
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab("overview")}
              className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                tab === "overview" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Resumen Global
            </button>
            <button
              type="button"
              onClick={() => setTab("telemetry")}
              className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                tab === "telemetry" ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              Telemetría y Botones
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualizar</span>
          </button>

          <Link
            href="/admin/comercios"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Comercios</span>
          </Link>

          <Link
            href="/admin/auditoria"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span>Auditoría</span>
          </Link>
        </div>
      </div>

      {tab === "overview" && overview && k && (
        <>
          {/* 12 KPIs reales */}
          <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {[
              { label: "Total comercios", value: k.totalTenants, tone: "text-slate-900" },
              { label: "Activos / Prueba", value: k.activeTenants, tone: "text-emerald-700" },
              { label: "Suspendidos", value: k.suspendedTenants, tone: "text-red-600" },
              { label: "Pendientes", value: k.pendingTenants, tone: "text-slate-700" },
              { label: "Pagos al día", value: k.paidUpToDate, tone: "text-emerald-700" },
              {
                label: "Pagos pendientes / Gracia",
                value: k.pendingPaymentsTenants,
                tone: "text-amber-600",
              },
              { label: "Comercios vencidos", value: k.overdueTenants, tone: "text-red-600" },
              {
                label: "Próximos vencimientos (7d)",
                value: k.upcomingExpirationsCount,
                tone: "text-amber-700",
              },
              { label: "MRR Real", value: formatCRC(k.mrrCrc), tone: "text-emerald-700" },
              {
                label: "Ingresos del mes",
                value: formatCRC(k.monthlyRevenueCrc),
                tone: "text-slate-900",
              },
              {
                label: "Ingresos del año",
                value: formatCRC(k.annualRevenueCrc),
                tone: "text-slate-900",
              },
              {
                label: "Alertas activas",
                value: k.alertsCount,
                tone: k.alertsCount > 0 ? "text-amber-600" : "text-emerald-700",
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <p className="text-[11px] font-semibold text-slate-500">{card.label}</p>
                <p className={`mt-1 text-xl font-extrabold ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>

          {/* Gráficos 1 y 2: Crecimiento & Ingresos (6 meses) */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <TrendingUp className="h-4 w-4 text-fuchsia-600" />
                  Crecimiento de comercios (6 meses)
                </h2>
              </div>
              <div className="mt-5 flex h-40 items-end gap-3">
                {overview.charts.growthSeries.map((pt) => (
                  <div key={pt.label} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[11px] font-bold text-slate-700">
                      {pt.totalTenants}
                    </span>
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-violet-600 to-fuchsia-400"
                      style={{
                        height: `${Math.max(8, Math.round((pt.totalTenants / maxGrowth) * 110))}px`,
                      }}
                    />
                    <span className="text-[10px] font-medium uppercase text-slate-400">
                      {pt.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <BarChart3 className="h-4 w-4 text-emerald-600" />
                Evolución de ingresos aprobados (6 meses)
              </h2>
              <div className="mt-5 flex h-40 items-end gap-3">
                {overview.charts.revenueSeries.map((pt) => (
                  <div key={pt.label} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-bold text-slate-600">
                      {pt.revenueCrc > 0 ? `${Math.round(pt.revenueCrc / 1000)}k` : "0"}
                    </span>
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-emerald-600 to-teal-400"
                      style={{
                        height: `${Math.max(6, Math.round((pt.revenueCrc / maxRev) * 110))}px`,
                      }}
                    />
                    <span className="text-[10px] font-medium uppercase text-slate-400">
                      {pt.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Gráficos 3, 4 y 5 */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Distribución de planes</h3>
              {overview.charts.planDistribution.map((item) => (
                <div key={item.label} className="text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{item.label}</span>
                    <span>{item.value}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-violet-600"
                      style={{ width: `${Math.round((item.value / totalPlans) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Estado de suscripciones</h3>
              {overview.charts.subscriptionStatus.map((item) => (
                <div key={item.label} className="text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{item.label}</span>
                    <span>{item.value}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full bg-sky-600"
                      style={{ width: `${Math.round((item.value / totalFin) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Comportamiento de pagos</h3>
              {overview.charts.paymentBehavior.map((item) => (
                <div key={item.label} className="text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{item.label}</span>
                    <span>{item.value}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-slate-100">
                    <div
                      className="h-2 rounded-full"
                      style={{
                        width: `${Math.round((item.value / totalPayBeh) * 100)}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Panel de alertas */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900">
              Alertas y Acciones Prioritarias
            </h2>
            {overview.alerts.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Todo en orden. No hay alertas activas en la plataforma.</span>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {overview.alerts.map((a) => (
                  <Link
                    key={a.id}
                    href={a.href}
                    className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs hover:bg-amber-50"
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        a.severity === "CRITICAL" ? "text-red-600" : "text-amber-600"
                      }`}
                    />
                    <div>
                      <p className="font-bold text-slate-900">{a.title}</p>
                      <p className="text-[11px] text-slate-600">{a.detail}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {tab === "telemetry" && analytics && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              {([1, 7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                    days === d ? "bg-slate-900 text-white" : "text-slate-600"
                  }`}
                >
                  {d === 1 ? "24h" : `${d}d`}
                </button>
              ))}
            </div>
            <a
              href={`/api/admin/analytics?days=${days}&format=csv`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </a>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <MousePointerClick className="h-3.5 w-3.5 text-sky-600" />
                Eventos
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {analytics.saasSummary.totalEvents}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] text-slate-500">Clics en botones</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {analytics.saasSummary.totalClicks}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] text-slate-500">Éxito en botones</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                {analytics.saasSummary.buttonSuccessRatePct}%
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 text-red-600" />
                Errores
              </p>
              <p className="mt-1 text-2xl font-extrabold text-red-600">
                {analytics.saasSummary.totalErrors}
              </p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">
                Botones con errores ({analytics.brokenButtons.length})
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {analytics.brokenButtons.length === 0 ? (
                  <p className="text-emerald-700">Sin botones rotos en este período.</p>
                ) : (
                  analytics.brokenButtons.map((b, i) => (
                    <div key={i} className="rounded-xl border border-red-200 bg-red-50/50 p-3">
                      <p className="font-bold text-slate-900">
                        {b.module} · {b.elementId}
                      </p>
                      <p className="text-red-700">{b.lastErrorMessage || b.path}</p>
                      <p className="text-[10px] text-slate-500">
                        {formatDateCR(b.lastOccurredAt)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Activity className="h-4 w-4 text-emerald-600" />
                Uso por módulo
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {analytics.moduleUsage.slice(0, 10).map((m) => (
                  <div key={m.module} className="flex justify-between">
                    <span className="font-semibold uppercase text-slate-700">
                      {m.module}
                    </span>
                    <span className="text-slate-500">
                      {m.pageViews}v · {m.buttonClicks}c · {m.featuresCompleted}l
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

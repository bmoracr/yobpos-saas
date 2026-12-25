"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  LogOut,
  MousePointerClick,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Loader2,
  TrendingUp,
  Lock,
} from "lucide-react";
import { PLATFORM_BRAND } from "@/lib/brand";
import { getHaciendaModeLabel } from "@/lib/constants";
import { formatCRC, formatDateCR, formatShortDateCR } from "@/lib/format";

interface AnalyticsData {
  days: number;
  saasSummary: {
    totalTenants: number;
    activeTenants: number;
    trialTenants: number;
    estimatedMrrCrc: number;
    totalSalesInPeriod: number;
    totalEvents: number;
    totalClicks: number;
    totalErrors: number;
    buttonSuccessRatePct: number;
  };
  brokenButtons: Array<{
    module: string;
    elementId: string;
    path: string;
    errorCount: number;
    deadClickCount: number;
    totalIssues: number;
    lastStatusCode: number | null;
    lastErrorMessage: string;
    lastOccurredAt: string;
    affectedTenants: string[];
  }>;
  topButtons: Array<{
    module: string;
    elementId: string;
    clicks: number;
    errors: number;
    successRatePct: number;
  }>;
  upgradeDemand?: Array<{
    feature: string;
    label: string;
    requiredPlan: string;
    module: string;
    clicks: number;
    affectedTenants: string[];
    lastOccurredAt: string;
  }>;
  moduleUsage: Array<{
    module: string;
    pageViews: number;
    buttonClicks: number;
    featuresCompleted: number;
    errors: number;
    totalActivity: number;
  }>;
  underusedModules: string[];
  featureBreakdown: Array<{ feature: string; count: number }>;
  onboardingFunnel: {
    landingViews: number;
    registroViews: number;
    tenantsCreated: number;
    tenantsWithSales: number;
  };
  tenants: Array<{
    id: string;
    name: string;
    businessType: string;
    planCode: string;
    status: string;
    priceCrc: number;
    haciendaMode: string;
    productsCount: number;
    salesCount: number;
    usersCount: number;
    createdAt: string;
  }>;
  recentEvents: Array<{
    id: string;
    tenantName: string;
    eventType: string;
    module: string;
    elementId: string;
    path: string;
    status: string;
    statusCode: number | null;
    durationMs: number | null;
    errorMessage: string;
    createdAt: string;
  }>;
}

const FEATURE_LABELS: Record<string, string> = {
  sale_completed: "Ventas completadas en caja",
  credit_note_issued: "Notas de crédito emitidas",
  tenant_registered: "Comercios auto-registrados",
  hacienda_p12_uploaded: "Llaves .p12 de Hacienda cargadas",
  payment_gateway_saved: "Pasarelas de pago configuradas",
};

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const [days, setDays] = useState<1 | 7 | 30>(7);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [eventFilter, setEventFilter] = useState<
    "ALL" | "ERRORS" | "CLICKS" | "FEATURES" | "VIEWS"
  >("ALL");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?days=${days}`);
      if (res.status === 401 || res.status === 403) {
        router.push("/login");
        return;
      }
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  }, [days, router]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-slate-50 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando Torre de Control {PLATFORM_BRAND.name}...</span>
      </div>
    );
  }

  if (!data) return null;

  const maxModuleActivity = Math.max(
    1,
    ...data.moduleUsage.map((m) => m.totalActivity)
  );

  const filteredEvents = data.recentEvents.filter((ev) => {
    if (eventFilter === "ERRORS") {
      return (
        ev.eventType === "API_ERROR" ||
        ev.eventType === "CLIENT_ERROR" ||
        ev.eventType === "DEAD_CLICK"
      );
    }
    if (eventFilter === "CLICKS") return ev.eventType === "BUTTON_CLICK";
    if (eventFilter === "FEATURES") return ev.eventType === "FEATURE_USED";
    if (eventFilter === "VIEWS") return ev.eventType === "PAGE_VIEW";
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header Ejecutivo */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-xs font-extrabold text-slate-950">
              {PLATFORM_BRAND.shortCode}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold tracking-tight sm:text-base">
                  {PLATFORM_BRAND.name} · Torre de Control del Dueño
                </h1>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  Super Admin
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Salud de botones, uso de módulos, errores de clientes y métricas SaaS
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-800 p-1 text-xs font-bold">
              {([1, 7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                    days === d ? "bg-emerald-600 text-white" : "text-slate-300 hover:text-white"
                  }`}
                >
                  {d === 1 ? "24h" : `${d} días`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadAnalytics}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Actualizar</span>
            </button>

            <a
              href={`/api/admin/analytics?days=${days}&format=csv`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </a>

            <Link
              href="/app/pos"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Ir a Caja</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-red-400 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* KPIs */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Comercios e Ingreso Mensual</span>
              <Building2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatCRC(data.saasSummary.estimatedMrrCrc)}
              <span className="text-xs font-medium text-slate-400">/mes</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {data.saasSummary.totalTenants} comercios ({data.saasSummary.activeTenants} activos ·{" "}
              {data.saasSummary.trialTenants} prueba)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Interacciones ({days === 1 ? "24h" : `${days} días`})</span>
              <MousePointerClick className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              {data.saasSummary.totalEvents}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {data.saasSummary.totalClicks} clics en botones · {data.saasSummary.totalSalesInPeriod}{" "}
              ventas
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Tasa de Éxito en Botones</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700">
              {data.saasSummary.buttonSuccessRatePct}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Basado en clics sin error HTTP ni bloqueos
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Botones con Error / Sin Efecto</span>
              <ShieldAlert
                className={`h-4 w-4 ${
                  data.brokenButtons.length > 0 ? "text-red-600" : "text-emerald-600"
                }`}
              />
            </div>
            <p
              className={`mt-2 text-2xl font-extrabold ${
                data.saasSummary.totalErrors > 0 ? "text-red-600" : "text-slate-900"
              }`}
            >
              {data.saasSummary.totalErrors}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {data.brokenButtons.length} botones distintos reportaron fallos
            </p>
          </div>
        </div>

        {/* Sección 1: Qué falla vs Qué funciona */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Botones con Errores o Sin Respuesta */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Botones con Errores o Sin Respuesta
                </h2>
              </div>
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                Prioridad de corrección
              </span>
            </div>

            {data.brokenButtons.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                <p className="mt-2 text-sm font-bold text-slate-800">
                  ¡Todo está funcionando al 100%!
                </p>
                <p className="text-xs text-slate-500">
                  No se detectaron botones rotos ni clics sin respuesta en este período.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {data.brokenButtons.map((b, idx) => (
                  <div
                    key={`${b.module}-${b.elementId}-${idx}`}
                    className="rounded-xl border border-red-200 bg-red-50/60 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                          {b.module}
                        </span>
                        <span className="ml-2 font-bold text-slate-900">
                          {b.elementId}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {b.errorCount > 0 && (
                          <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            {b.errorCount} error{b.errorCount > 1 ? "es" : ""}
                            {b.lastStatusCode ? ` (${b.lastStatusCode})` : ""}
                          </span>
                        )}
                        {b.deadClickCount > 0 && (
                          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                            {b.deadClickCount} sin efecto
                          </span>
                        )}
                      </div>
                    </div>
                    {b.lastErrorMessage && (
                      <p className="mt-1.5 font-medium text-red-900">{b.lastErrorMessage}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-mono">{b.path}</span>
                      <span>
                        {b.affectedTenants.length > 0
                          ? `Comercios: ${b.affectedTenants.join(", ")}`
                          : "Visitante / Público"}{" "}
                        · {formatDateCR(b.lastOccurredAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Botones Más Usados y Efectivos */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Botones Más Usados y Efectivos
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">Top interacciones</span>
            </div>

            {data.topButtons.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                Aún no hay clics registrados en este rango de fechas.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {data.topButtons.map((btn, idx) => (
                  <div
                    key={`${btn.module}-${btn.elementId}-${idx}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          {btn.module}
                        </span>
                        <p className="truncate font-bold text-slate-900">{btn.elementId}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-slate-700">{btn.clicks} clics</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          btn.successRatePct >= 90
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {btn.successRatePct}% éxito
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sección 1.5: Demanda de Upgrades (Clics en Funciones Bloqueadas) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-amber-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Demanda de Upgrades (Clics en Funciones Bloqueadas)
              </h2>
            </div>
            <span className="text-[11px] text-slate-500">
              Señal directa de comercios en planes bajos que intentaron usar funciones Pro/Empresarial
            </span>
          </div>

          {!data.upgradeDemand || data.upgradeDemand.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Aún no se registran clics sobre candados de plan en este rango de fechas.
            </p>
          ) : (
            <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {data.upgradeDemand.map((u) => (
                <div
                  key={u.feature}
                  className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-900">{u.label}</p>
                    <span className="shrink-0 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {u.clicks} intento{u.clicks > 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    {u.requiredPlan && (
                      <span className="rounded bg-white px-1.5 py-0.5 font-semibold text-amber-900 ring-1 ring-amber-200">
                        {u.requiredPlan}
                      </span>
                    )}
                    <span className="uppercase text-slate-500">{u.module}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {u.affectedTenants.length > 0
                      ? `Comercios interesados: ${u.affectedTenants.join(", ")}`
                      : "Exploración registrada"}{" "}
                    · {formatDateCR(u.lastOccurredAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sección 2: Uso por Módulo y Embudo */}
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Uso por Módulo y Herramienta
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">
                Vistas + Clics + Acciones clave
              </span>
            </div>

            <div className="space-y-3">
              {data.moduleUsage.map((m) => {
                const widthPct = Math.round((m.totalActivity / maxModuleActivity) * 100);
                return (
                  <div key={m.module}>
                    <div className="flex justify-between text-xs">
                      <span className="font-bold uppercase text-slate-700">{m.module}</span>
                      <span className="text-slate-600">
                        {m.pageViews} vistas · {m.buttonClicks} clics ·{" "}
                        <strong className="text-emerald-700">{m.featuresCompleted} logros</strong>
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${Math.max(widthPct, m.totalActivity > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {data.underusedModules.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                <p className="font-bold text-amber-900">
                  Herramientas con menor uso en este período:
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {data.underusedModules.map((mod) => (
                    <span
                      key={mod}
                      className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold uppercase text-amber-800 border border-amber-200"
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Embudo + Logros Clave */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Embudo de Autogestión (Conversión)
                </h2>
              </div>

              <div className="space-y-2.5 text-xs">
                {[
                  { label: "1. Visitas a Portada (/)", val: data.onboardingFunnel.landingViews, color: "bg-slate-800" },
                  { label: "2. Visitas a Registro (/registro)", val: data.onboardingFunnel.registroViews, color: "bg-sky-600" },
                  { label: "3. Comercios Creados", val: data.onboardingFunnel.tenantsCreated, color: "bg-indigo-600" },
                  { label: "4. Comercios con Ventas Reales", val: data.onboardingFunnel.tenantsWithSales, color: "bg-emerald-600" },
                ].map((stage) => (
                  <div
                    key={stage.label}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5"
                  >
                    <span className="font-semibold text-slate-700">{stage.label}</span>
                    <span className={`rounded-lg px-2.5 py-1 font-extrabold text-white ${stage.color}`}>
                      {stage.val}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Funciones Clave Completadas
                </h2>
              </div>
              {data.featureBreakdown.length === 0 ? (
                <p className="text-xs text-slate-400">Sin logros registrados aún.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.featureBreakdown.map((f) => (
                    <div
                      key={f.feature}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <span className="font-medium text-slate-700">
                        {FEATURE_LABELS[f.feature] || f.feature}
                      </span>
                      <span className="font-extrabold text-emerald-700">{f.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sección 3: Comercios Suscritos */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Comercios Registrados en {PLATFORM_BRAND.name} ({data.tenants.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Comercio</th>
                  <th className="px-4 py-3">Plan / Estado</th>
                  <th className="px-4 py-3">Hacienda v4.4</th>
                  <th className="px-4 py-3">Actividad</th>
                  <th className="px-4 py-3">Alta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.tenants.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{t.name}</p>
                      <p className="text-[11px] text-slate-500">{t.businessType}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-slate-800">{t.planCode}</span>{" "}
                      <span
                        className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          t.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {t.status}
                      </span>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatCRC(t.priceCrc)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {getHaciendaModeLabel(t.haciendaMode)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {t.productsCount} prod · <strong>{t.salesCount} ventas</strong> ·{" "}
                      {t.usersCount} usr
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatShortDateCR(t.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Registro en vivo de eventos */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Registro Reciente de Eventos ({filteredEvents.length})
            </h2>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              {[
                { key: "ALL" as const, label: "Todos" },
                { key: "ERRORS" as const, label: "Solo Errores / Rotos" },
                { key: "CLICKS" as const, label: "Clics" },
                { key: "FEATURES" as const, label: "Logros" },
                { key: "VIEWS" as const, label: "Vistas" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setEventFilter(f.key)}
                  className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                    eventFilter === f.key
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Hora</th>
                  <th className="px-4 py-2.5">Comercio</th>
                  <th className="px-4 py-2.5">Tipo / Módulo</th>
                  <th className="px-4 py-2.5">Botón / Elemento</th>
                  <th className="px-4 py-2.5">Detalle / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((ev) => {
                  const isErr =
                    ev.eventType === "API_ERROR" ||
                    ev.eventType === "CLIENT_ERROR" ||
                    ev.eventType === "DEAD_CLICK";
                  return (
                    <tr key={ev.id} className={isErr ? "bg-red-50/40" : ""}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                        {formatDateCR(ev.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {ev.tenantName}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isErr
                              ? "bg-red-100 text-red-700"
                              : ev.eventType === "FEATURE_USED"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {ev.eventType}
                        </span>
                        <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                          {ev.module}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {ev.elementId || "-"}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {ev.errorMessage ? (
                          <span className="font-medium text-red-700">
                            {ev.errorMessage}
                          </span>
                        ) : (
                          <span className="font-mono text-[11px] text-slate-400">
                            {ev.path}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

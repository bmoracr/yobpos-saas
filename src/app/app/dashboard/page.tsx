"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  TrendingUp,
  Receipt,
  AlertTriangle,
  ShoppingCart,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Circle,
  Sparkles,
  X,
} from "lucide-react";
import { formatCRC } from "@/lib/format";
import { StoreBadge } from "@/components/StoreBadge";
import { usePlanGate } from "@/components/PlanGateProvider";
import { canRole } from "@/lib/rbac";

interface OnboardingStep {
  id: string;
  title: string;
  completed: boolean;
  href: string;
  cta: string;
}

interface DashboardResponse {
  kpis: {
    todayTotal: number;
    todayCount: number;
    todayAverage: number;
    monthTotal: number;
    monthCount: number;
    totalProducts: number;
    lowStockCount: number;
  };
  paymentBreakdown: Array<{
    code: string;
    label: string;
    amount: number;
    percentage: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    quantity: number;
    revenue: number;
    unit: string;
  }>;
  lowStockItems: Array<{
    productId: string;
    variantId: string | null;
    name: string;
    detail: string;
    stock: number;
    minStock: number;
    unit: string;
  }>;
  activeShift: {
    metrics: { expectedCash: number };
  } | null;
  onboarding?: {
    dismissed: boolean;
    tenantName: string;
    brandColor: string;
    logoInitials: string;
    logoUrl: string;
    steps: OnboardingStep[];
  };
}

function DashboardContent() {
  const { userRole } = usePlanGate();
  const canViewOnboarding = canRole(userRole, "INTEGRATIONS_MANAGE");
  const searchParams = useSearchParams();
  const isWelcome = searchParams.get("bienvenida") === "1";

  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  async function handleDismissOnboarding() {
    setDismissing(true);
    try {
      await fetch("/api/onboarding/dismiss", { method: "POST" });
      setData((prev) =>
        prev && prev.onboarding
          ? { ...prev, onboarding: { ...prev.onboarding, dismissed: true } }
          : prev
      );
    } finally {
      setDismissing(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando indicadores del comercio...</span>
      </div>
    );
  }

  const onboarding = data.onboarding;
  const completedSteps = onboarding
    ? onboarding.steps.filter((s) => s.completed).length
    : 0;
  const totalSteps = onboarding ? onboarding.steps.length : 4;
  const progressPct = Math.round((completedSteps / totalSteps) * 100);

  return (
    <div className="space-y-6">
      {/* Guía interactiva de autogestión inicial */}
      {canViewOnboarding && onboarding && !onboarding.dismissed && (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div
            className="h-2 w-full"
            style={{ backgroundColor: onboarding.brandColor || "#059669" }}
          />
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <StoreBadge
                  name={onboarding.tenantName}
                  brandColor={onboarding.brandColor}
                  logoInitials={onboarding.logoInitials}
                  logoUrl={onboarding.logoUrl}
                  size="lg"
                />
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    <Sparkles className="h-3 w-3 text-emerald-600" />
                    <span>
                      {isWelcome
                        ? "¡Bienvenido! Tu negocio ya está activo"
                        : "Guía de inicio rápido"}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-extrabold text-slate-900">
                    {onboarding.tenantName} — Primeros pasos ({completedSteps} de {totalSteps})
                  </h2>
                </div>
              </div>

              <button
                type="button"
                disabled={dismissing}
                onClick={handleDismissOnboarding}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Ocultar guía</span>
              </button>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(progressPct, 10)}%`,
                  backgroundColor: onboarding.brandColor || "#059669",
                }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {onboarding.steps.map((step) => (
                <Link
                  key={step.id}
                  href={step.href}
                  className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                    step.completed
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-slate-50/70 hover:border-emerald-400 hover:bg-white"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {step.completed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <p className="text-xs font-bold text-slate-900">{step.title}</p>
                  </div>
                  <span
                    className={`mt-3 inline-flex items-center gap-1 text-[11px] font-bold ${
                      step.completed ? "text-emerald-700" : "text-slate-700"
                    }`}
                  >
                    <span>{step.completed ? "Revisar" : step.cta}</span>
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Resumen del Comercio</h1>
          <p className="text-xs text-slate-500">
            Métricas en tiempo real de ventas, métodos de cobro y alertas de inventario.
          </p>
        </div>

        <Link
          href="/app/pos"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
        >
          <ShoppingCart className="h-4 w-4" />
          <span>Ir a Caja POS</span>
        </Link>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Ventas de Hoy</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatCRC(data.kpis.todayTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.kpis.todayCount} comprobantes hoy
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Últimos 30 Días</span>
            <Receipt className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatCRC(data.kpis.monthTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.kpis.monthCount} ventas válidas
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Ticket Promedio (Hoy)</span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatCRC(data.kpis.todayAverage)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.activeShift
              ? `Efectivo en caja: ${formatCRC(data.activeShift.metrics.expectedCash)}`
              : "Caja cerrada"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Alertas de Stock Bajo</span>
            <AlertTriangle
              className={`h-4 w-4 ${
                data.kpis.lowStockCount > 0 ? "text-amber-600" : "text-emerald-600"
              }`}
            />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {data.kpis.lowStockCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            De {data.kpis.totalProducts} productos activos
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Desglose por método de pago */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">
            Cobros por Método de Pago (30 días)
          </h2>
          <div className="mt-4 space-y-3.5">
            {data.paymentBreakdown.map((item) => (
              <div key={item.code}>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700">{item.label}</span>
                  <span className="font-bold text-slate-900">
                    {formatCRC(item.amount)} ({item.percentage}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      item.code === "06"
                        ? "bg-sky-500"
                        : item.code === "01"
                          ? "bg-emerald-500"
                          : item.code === "02"
                            ? "bg-indigo-500"
                            : "bg-amber-500"
                    }`}
                    style={{ width: `${Math.max(item.percentage, item.amount > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Productos más vendidos */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-900">Top 5 Productos Más Vendidos</h2>
          {data.topProducts.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Aún no hay ventas en este período. ¡Prueba realizar tu primera venta en Caja POS!
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {data.topProducts.map((tp) => (
                <div key={tp.productId} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-bold text-slate-800">{tp.name}</p>
                    <p className="text-slate-500">
                      {tp.quantity} {tp.unit} vendidos
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-emerald-700">
                    {formatCRC(tp.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Alertas de inventario */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            Productos / Variantes por Reabastecer
          </h2>
          <Link
            href="/app/productos"
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
          >
            <span>Ir a Inventario</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {data.lowStockItems.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Todo tu inventario está por encima del stock mínimo.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {data.lowStockItems.map((item, idx) => (
              <div
                key={`${item.productId}-${item.variantId || idx}`}
                className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0 pr-2">
                  <p className="truncate font-bold text-slate-900">{item.name}</p>
                  <p className="truncate text-[11px] text-amber-800">{item.detail}</p>
                </div>
                <span className="shrink-0 rounded-lg bg-amber-200 px-2 py-1 font-extrabold text-amber-900">
                  {item.stock} / mín {item.minStock}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>Cargando resumen...</span>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

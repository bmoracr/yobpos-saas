"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileSpreadsheet,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  Receipt,
  PackageMinus,
  Users,
  Crown,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { formatCRC, formatDateCR } from "@/lib/format";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { PLAN_FEATURES } from "@/lib/features";

interface ReportsData {
  period: { from: string; to: string };
  pnl: {
    grossSalesCrc: number;
    creditNotesTotalCrc: number;
    netRevenueWithTaxCrc: number;
    netRevenueExclTaxCrc: number;
    netTaxTotalCrc: number;
    purchasesTotalCrc?: number;
    purchaseTaxCreditCrc?: number;
    estimatedIvaPayableCrc?: number;
    discountsTotalCrc: number;
    cogsCrc: number;
    inventoryLossCrc: number;
    cashDifferenceCrc: number;
    grossProfitCrc: number;
    netOperatingProfitCrc: number;
    grossMarginPct: number;
    salesCount: number;
    creditNotesCount: number;
    purchasesCount?: number;
  };
  ivaSummary: Array<{
    rate: number;
    label: string;
    netBase: number;
    taxAmount: number;
    total: number;
  }>;
  paymentBreakdown: Array<{
    methodLabel: string;
    amount: number;
    count: number;
  }>;
  userPerformance: Array<{
    userId: string;
    name: string;
    role: string;
    salesCount: number;
    salesTotalCrc: number;
    creditNotesCount: number;
    creditNotesTotalCrc: number;
    lossesCount: number;
    lossesCrc: number;
  }>;
  inventoryLosses: Array<{
    id: string;
    date: string;
    productName: string;
    sku: string;
    type: string;
    quantity: number;
    unitOfMeasure: string;
    unitCost: number;
    totalCostCrc: number;
    note: string;
    userName: string;
  }>;
}

function todayCrIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export default function ReportesPage() {
  const { hasFeature, requestUpgrade } = usePlanGate();
  const canViewReports = hasFeature("FINANCIAL_REPORTS");
  const canExportCsv = hasFeature("REPORTS_EXPORT");

  const today = todayCrIso();
  const [from, setFrom] = useState(() => `${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReports = useCallback(async () => {
    if (!canViewReports) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ from, to });
      const res = await fetch(`/api/reports?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo cargar el reporte.");
      } else {
        setData(json);
      }
    } catch {
      setError("Error de conexión al generar el reporte.");
    } finally {
      setLoading(false);
    }
  }, [canViewReports, from, to]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  function applyQuickRange(kind: "this_month" | "last_month" | "last_30") {
    const nowCr = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const y = nowCr.getUTCFullYear();
    const m = nowCr.getUTCMonth();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    if (kind === "this_month") {
      setFrom(`${y}-${String(m + 1).padStart(2, "0")}-01`);
      setTo(fmt(nowCr));
    } else if (kind === "last_month") {
      const firstPrev = new Date(Date.UTC(y, m - 1, 1));
      const lastPrev = new Date(Date.UTC(y, m, 0));
      setFrom(fmt(firstPrev));
      setTo(fmt(lastPrev));
    } else {
      const start30 = new Date(nowCr.getTime() - 29 * 24 * 60 * 60 * 1000);
      setFrom(fmt(start30));
      setTo(fmt(nowCr));
    }
  }

  function handleExportCsv() {
    if (!canExportCsv) {
      requestUpgrade("REPORTS_EXPORT", "reportes");
      return;
    }
    const params = new URLSearchParams({ from, to, format: "csv" });
    window.location.href = `/api/reports?${params.toString()}`;
  }

  if (!canViewReports) {
    const def = PLAN_FEATURES.FINANCIAL_REPORTS;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                Reportes Financieros e IVA Mensual (D-104)
              </h1>
              <LockChip plan="Pro" />
            </div>
            <p className="text-xs text-slate-500">
              Balance de Ganancias y Pérdidas (P&L), mermas, rendimiento por cajero y declaración IVA Costa Rica.
            </p>
          </div>
          <button
            type="button"
            onClick={() => requestUpgrade("FINANCIAL_REPORTS", "reportes")}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600 cursor-pointer"
          >
            <Crown className="h-4 w-4" />
            <span>Desbloquear Reportes Pro</span>
          </button>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Disponible desde {def.requiredPlanName} ({def.priceText})</span>
              </span>
              <h2 className="text-lg font-extrabold text-slate-900">{def.title}</h2>
              <p className="text-sm text-slate-600">{def.description}</p>
            </div>
            <button
              type="button"
              onClick={() => requestUpgrade("FINANCIAL_REPORTS", "reportes")}
              className="shrink-0 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Ver Planes y Activar
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {def.benefits.map((b) => (
              <div
                key={b}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{b}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Reportes Financieros, Ganancias e IVA (D-104)
          </h1>
          <p className="text-xs text-slate-500">
            Estado de resultados mensual, cálculo fiscal por tarifa de IVA, mermas y desempeño por empleado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir Informe</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer ${
              canExportCsv
                ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800"
                : "border-indigo-200 bg-indigo-50/70 text-slate-800 hover:bg-indigo-50"
            }`}
          >
            <Download className="h-4 w-4" />
            <span>Exportar CSV Ejecutivo</span>
            {!canExportCsv && <LockChip plan="Empresarial" />}
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyQuickRange("this_month")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Este mes
          </button>
          <button
            type="button"
            onClick={() => applyQuickRange("last_month")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Mes anterior
          </button>
          <button
            type="button"
            onClick={() => applyQuickRange("last_30")}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Últimos 30 días
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Desde
            </label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              Hasta
            </label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="flex h-60 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>Calculando ganancias, pérdidas e impuestos del período...</span>
        </div>
      ) : (
        <>
          {/* KPIs principales P&L */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-500">
                Ventas Netas (con IVA)
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {formatCRC(data.pnl.netRevenueWithTaxCrc)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.pnl.salesCount} ventas · {data.pnl.creditNotesCount} devoluciones (-
                {formatCRC(data.pnl.creditNotesTotalCrc)})
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-500">
                Costo de Ventas (COGS)
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-800">
                {formatCRC(data.pnl.cogsCrc)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Margen bruto: {data.pnl.grossMarginPct}%
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-amber-900">
                  Pérdidas / Mermas + Caja
                </p>
                <TrendingDown className="h-4 w-4 text-amber-700" />
              </div>
              <p className="mt-1 text-2xl font-extrabold text-amber-900">
                {formatCRC(data.pnl.inventoryLossCrc)}
              </p>
              <p className="mt-1 text-[11px] text-amber-800">
                Diferencia en cierres:{" "}
                {data.pnl.cashDifferenceCrc >= 0 ? "+" : ""}
                {formatCRC(data.pnl.cashDifferenceCrc)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-emerald-900">
                  Utilidad Operativa Neta
                </p>
                <TrendingUp className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {formatCRC(data.pnl.netOperatingProfitCrc)}
              </p>
              <p className="mt-1 text-[11px] text-emerald-800">
                IVA neto por declarar: {formatCRC(data.pnl.netTaxTotalCrc)}
              </p>
            </div>
          </div>

          {/* Resumen IVA Crédito vs Débito D-104 */}
          <div className="grid gap-4 rounded-2xl border border-teal-200 bg-teal-50/50 p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                Débito Fiscal IVA (Ventas)
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                {formatCRC(data.pnl.netTaxTotalCrc)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                Crédito Fiscal IVA (Compras XML: {data.pnl.purchasesCount || 0})
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-emerald-700">
                -{formatCRC(data.pnl.purchaseTaxCreditCrc || 0)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">
                IVA Estimado a Pagar (D-104)
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-teal-950">
                {formatCRC(
                  data.pnl.estimatedIvaPayableCrc ?? data.pnl.netTaxTotalCrc
                )}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Estado de Ganancias y Pérdidas + IVA D-104 */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Receipt className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Resumen Fiscal IVA Costa Rica (D-104)
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th className="py-2">Tarifa</th>
                      <th className="py-2 text-right">Base Neta</th>
                      <th className="py-2 text-right">IVA Neto</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.ivaSummary.map((row) => (
                      <tr key={row.rate}>
                        <td className="py-2 font-semibold text-slate-800">{row.label}</td>
                        <td className="py-2 text-right">{formatCRC(row.netBase)}</td>
                        <td className="py-2 text-right font-semibold text-slate-900">
                          {formatCRC(row.taxAmount)}
                        </td>
                        <td className="py-2 text-right font-bold text-slate-900">
                          {formatCRC(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                      <td className="py-2.5 pl-1">Total Período</td>
                      <td className="py-2.5 text-right">
                        {formatCRC(data.pnl.netRevenueExclTaxCrc)}
                      </td>
                      <td className="py-2.5 text-right text-emerald-700">
                        {formatCRC(data.pnl.netTaxTotalCrc)}
                      </td>
                      <td className="py-2.5 text-right">
                        {formatCRC(data.pnl.netRevenueWithTaxCrc)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Desempeño y Devoluciones por Usuario */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Users className="h-4 w-4 text-sky-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Desempeño, Devoluciones y Mermas por Usuario
                </h2>
              </div>

              {data.userPerformance.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Sin movimientos registrados en este período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                        <th className="py-2">Usuario</th>
                        <th className="py-2 text-right">Ventas</th>
                        <th className="py-2 text-right">Devol. (NC)</th>
                        <th className="py-2 text-right">Mermas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.userPerformance.map((u) => (
                        <tr key={u.userId}>
                          <td className="py-2.5 font-semibold text-slate-900">{u.name}</td>
                          <td className="py-2.5 text-right">
                            <span className="font-bold text-slate-900">
                              {formatCRC(u.salesTotalCrc)}
                            </span>
                            <span className="block text-[10px] text-slate-500">
                              {u.salesCount} tiquetes
                            </span>
                          </td>
                          <td className="py-2.5 text-right text-red-700">
                            {u.creditNotesCount > 0
                              ? `${u.creditNotesCount} (${formatCRC(u.creditNotesTotalCrc)})`
                              : "0"}
                          </td>
                          <td className="py-2.5 text-right text-amber-800">
                            {u.lossesCount > 0
                              ? `${u.lossesCount} (${formatCRC(u.lossesCrc)})`
                              : "0"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Salidas parciales y mermas de inventario */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <PackageMinus className="h-4 w-4 text-amber-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Salidas Parciales y Mermas de Inventario
                </h2>
              </div>
              <span className="text-xs font-bold text-amber-800">
                Total pérdida al costo: {formatCRC(data.pnl.inventoryLossCrc)}
              </span>
            </div>

            {data.inventoryLosses.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No se registran salidas por merma, consumo interno ni ajustes negativos en este período.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th className="py-2">Fecha</th>
                      <th className="py-2">Producto</th>
                      <th className="py-2">Tipo</th>
                      <th className="py-2 text-right">Cantidad</th>
                      <th className="py-2 text-right">Pérdida al Costo</th>
                      <th className="py-2">Responsable y Motivo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.inventoryLosses.map((loss) => (
                      <tr key={loss.id}>
                        <td className="py-2 text-slate-500">{formatDateCR(loss.date)}</td>
                        <td className="py-2 font-semibold text-slate-900">
                          {loss.productName}
                        </td>
                        <td className="py-2">
                          <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            {loss.type === "LOSS"
                              ? "Merma"
                              : loss.type === "INTERNAL_USE"
                              ? "Consumo interno"
                              : "Ajuste negativo"}
                          </span>
                        </td>
                        <td className="py-2 text-right font-semibold">
                          -{loss.quantity} {loss.unitOfMeasure}
                        </td>
                        <td className="py-2 text-right font-bold text-red-700">
                          {formatCRC(loss.totalCostCrc)}
                        </td>
                        <td className="py-2 text-slate-600">
                          <strong>{loss.userName}</strong> · {loss.note}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

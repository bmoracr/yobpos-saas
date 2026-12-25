"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ClipboardCheck,
  Download,
  Eye,
  Landmark,
  Loader2,
  Lock,
  X,
  ArrowUpCircle,
  ArrowDownCircle,
} from "lucide-react";
import { formatCRC, formatDateCR, round2 } from "@/lib/format";

interface CutMetrics {
  cashSales: number;
  sinpeSales: number;
  cardSales: number;
  transferSales: number;
  otherSales: number;
  creditPaymentsTotal: number;
  creditPaymentsCash: number;
  creditPaymentsCount: number;
  creditSettlementsTotal: number;
  creditSettlementsCash: number;
  creditSettlementsCount: number;
  creditTotal: number;
  creditCashTotal: number;
  manualCashIn: number;
  manualCashOut: number;
  totalInflowsAllMethods: number;
  expectedCash: number;
  completedSalesCount: number;
  totalGrossSales: number;
}

interface CutRow {
  id: string;
  status: "OPEN" | "CLOSED";
  registerLabel: string;
  branchCode: string;
  openingAmount: number;
  openedAt: string;
  closedAt: string | null;
  countedCash: number | null;
  difference: number | null;
  notes: string;
  openedBy: { id: string; name: string };
  closedBy: { id: string; name: string } | null;
  metrics: CutMetrics;
}

interface CutDetail {
  cut: CutRow & {
    movements: Array<{
      id: string;
      type: string;
      category: string;
      amount: number;
      reason: string;
      createdAt: string;
      user: { name: string };
    }>;
    creditPayments: Array<{
      id: string;
      paymentKind: string;
      amount: number;
      methodLabel: string;
      reference: string;
      note: string;
      createdAt: string;
      user: { name: string };
      account: {
        type: string;
        customer: { name: string };
      };
    }>;
  };
  sales: Array<{
    id: string;
    consecutive: string;
    docType: string;
    customerName: string;
    total: number;
    status: string;
    createdAt: string;
    user: { name: string };
    payments: Array<{ methodLabel: string; amountCrc: number }>;
  }>;
  immutable: boolean;
}

export default function CortesPage() {
  const [cuts, setCuts] = useState<CutRow[]>([]);
  const [totals, setTotals] = useState({
    openCount: 0,
    closedCount: 0,
    totalSales: 0,
    totalCreditPayments: 0,
    totalCreditSettlements: 0,
    totalManualIn: 0,
    totalManualOut: 0,
    totalDifference: 0,
  });
  const [users, setUsers] = useState<Array<{ id: string; name: string; role: string }>>([]);
  const [registers, setRegisters] = useState<string[]>([]);
  const [branches, setBranches] = useState<string[]>([]);

  const [status, setStatus] = useState("ALL");
  const [userId, setUserId] = useState("");
  const [registerLabel, setRegisterLabel] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<CutDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (status && status !== "ALL") params.set("status", status);
    if (userId) params.set("userId", userId);
    if (registerLabel) params.set("registerLabel", registerLabel);
    if (branchCode) params.set("branchCode", branchCode);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return params.toString();
  }, [status, userId, registerLabel, branchCode, from, to]);

  const loadCuts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = buildQuery();
      const res = await fetch(`/api/cash-cuts${qs ? `?${qs}` : ""}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudieron cargar los cortes de caja.");
        return;
      }
      setCuts(data.cuts || []);
      if (data.totals) setTotals(data.totals);
      if (data.filters) {
        setUsers(data.filters.users || []);
        setRegisters(data.filters.registers || []);
        setBranches(data.filters.branches || []);
      }
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    void loadCuts();
  }, [loadCuts]);

  async function openDetail(cutId: string) {
    setLoadingDetail(true);
    setDetail(null);
    try {
      const res = await fetch(`/api/cash-cuts/${cutId}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo cargar el detalle del corte.");
        return;
      }
      setDetail(data);
    } finally {
      setLoadingDetail(false);
    }
  }

  function handleExportCsv() {
    const qs = buildQuery();
    window.open(`/api/cash-cuts?format=csv${qs ? `&${qs}` : ""}`, "_blank");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Cortes de Caja y Supervisión
          </h1>
          <p className="text-xs text-slate-500">
            Módulo administrativo exclusivo para supervisores y administradores. Los cortes cerrados son de solo lectura.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/caja"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Landmark className="h-4 w-4 text-emerald-600" />
            <span>Caja Operativa</span>
          </Link>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-[11px] font-semibold text-emerald-800">Cajas Abiertas</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900">{totals.openCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold text-slate-500">Cortes Cerrados</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{totals.closedCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold text-slate-500">Ingresos por Ventas</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {formatCRC(totals.totalSales)}
          </p>
        </div>
        <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
          <p className="text-[11px] font-semibold text-teal-800">Abonos y Cancelaciones</p>
          <p className="mt-1 text-xl font-extrabold text-teal-900">
            {formatCRC(round2(totals.totalCreditPayments + totals.totalCreditSettlements))}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold text-slate-500">Diferencia Acumulada</p>
          <p
            className={`mt-1 text-xl font-extrabold ${
              totals.totalDifference < 0
                ? "text-red-700"
                : totals.totalDifference > 0
                  ? "text-sky-700"
                  : "text-emerald-700"
            }`}
          >
            {formatCRC(totals.totalDifference)}
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="grid gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
        >
          <option value="ALL">Todas las cajas</option>
          <option value="OPEN">Solo abiertas</option>
          <option value="CLOSED">Solo cerradas</option>
        </select>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="">Todos los usuarios</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select
          value={registerLabel}
          onChange={(e) => setRegisterLabel(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="">Todas las cajas / terminales</option>
          {registers.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={branchCode}
          onChange={(e) => setBranchCode(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        >
          <option value="">Todas las sucursales</option>
          {branches.map((b) => (
            <option key={b} value={b}>
              Sucursal {b}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          aria-label="Desde"
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          aria-label="Hasta"
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Caja / Sucursal</th>
                <th className="px-4 py-3">Apertura</th>
                <th className="px-4 py-3">Cierre</th>
                <th className="px-4 py-3 text-right">Ventas</th>
                <th className="px-4 py-3 text-right">Abonos / Canc.</th>
                <th className="px-4 py-3 text-right">Esperado</th>
                <th className="px-4 py-3 text-right">Declarado</th>
                <th className="px-4 py-3 text-right">Diferencia</th>
                <th className="px-4 py-3 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-500">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-emerald-600" />
                  </td>
                </tr>
              ) : cuts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-400">
                    <ClipboardCheck className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    No se encontraron cortes para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                cuts.map((c) => {
                  const diff = c.difference ?? 0;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            c.status === "OPEN"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {c.status === "OPEN" ? "ABIERTA" : "CERRADA"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{c.registerLabel}</p>
                        <p className="text-[11px] text-slate-500">Suc. {c.branchCode}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{c.openedBy.name}</p>
                        <p className="text-[11px] text-slate-400">{formatDateCR(c.openedAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        {c.status === "CLOSED" ? (
                          <>
                            <p className="font-medium text-slate-800">
                              {c.closedBy?.name || c.openedBy.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {c.closedAt ? formatDateCR(c.closedAt) : "—"}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400">En curso</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatCRC(c.metrics.totalGrossSales)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-teal-800">
                        {formatCRC(c.metrics.creditTotal)}
                      </td>
                      <td className="px-4 py-3 text-right">{formatCRC(c.metrics.expectedCash)}</td>
                      <td className="px-4 py-3 text-right font-bold">
                        {c.countedCash !== null ? formatCRC(c.countedCash) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {c.status === "CLOSED" ? (
                          <span
                            className={`rounded-full px-2 py-0.5 font-bold ${
                              diff === 0
                                ? "bg-emerald-100 text-emerald-700"
                                : diff < 0
                                  ? "bg-red-100 text-red-700"
                                  : "bg-sky-100 text-sky-700"
                            }`}
                          >
                            {formatCRC(diff)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void openDetail(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Ver</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal detalle solo lectura */}
      {(loadingDetail || detail) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
          onClick={() => setDetail(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingDetail || !detail ? (
              <div className="flex h-40 items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                <span>Cargando detalle del corte...</span>
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">
                        {detail.cut.registerLabel} · Sucursal {detail.cut.branchCode}
                      </h2>
                      {detail.immutable && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                          <Lock className="h-3 w-3" />
                          Solo lectura — Corte cerrado inmutable
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Abrió: <strong>{detail.cut.openedBy.name}</strong> ({formatDateCR(detail.cut.openedAt)})
                      {detail.cut.status === "CLOSED" && (
                        <>
                          {" "}
                          · Cerró:{" "}
                          <strong>{detail.cut.closedBy?.name || detail.cut.openedBy.name}</strong>{" "}
                          ({detail.cut.closedAt ? formatDateCR(detail.cut.closedAt) : "—"})
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetail(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Desglose */}
                <div className="grid gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-slate-500">Fondo Inicial</p>
                    <p className="mt-1 text-sm font-extrabold">{formatCRC(detail.cut.openingAmount)}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3">
                    <p className="text-emerald-800">Efectivo Esperado</p>
                    <p className="mt-1 text-sm font-extrabold text-emerald-700">
                      {formatCRC(detail.cut.metrics.expectedCash)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-100 p-3">
                    <p className="text-slate-600">Efectivo Declarado</p>
                    <p className="mt-1 text-sm font-extrabold">
                      {detail.cut.countedCash !== null ? formatCRC(detail.cut.countedCash) : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-900 p-3 text-white">
                    <p className="text-slate-300">Diferencia</p>
                    <p className="mt-1 text-sm font-extrabold">
                      {detail.cut.difference !== null ? formatCRC(detail.cut.difference) : "—"}
                    </p>
                  </div>
                </div>

                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span>Ventas en Efectivo</span>
                    <strong>{formatCRC(detail.cut.metrics.cashSales)}</strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-sky-50 px-3 py-2">
                    <span>Ventas SINPE Móvil</span>
                    <strong>{formatCRC(detail.cut.metrics.sinpeSales)}</strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-indigo-50 px-3 py-2">
                    <span>Ventas con Tarjeta</span>
                    <strong>{formatCRC(detail.cut.metrics.cardSales)}</strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                    <span>Ventas Transferencia / Otros</span>
                    <strong>
                      {formatCRC(
                        round2(
                          detail.cut.metrics.transferSales + detail.cut.metrics.otherSales
                        )
                      )}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-teal-50 px-3 py-2">
                    <span>
                      Abonos de clientes ({detail.cut.metrics.creditPaymentsCount})
                    </span>
                    <strong>+{formatCRC(detail.cut.metrics.creditPaymentsTotal)}</strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-cyan-50 px-3 py-2">
                    <span>
                      Cancelaciones de fiado ({detail.cut.metrics.creditSettlementsCount})
                    </span>
                    <strong>+{formatCRC(detail.cut.metrics.creditSettlementsTotal)}</strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2">
                    <span>Otros ingresos autorizados (+)</span>
                    <strong>+{formatCRC(detail.cut.metrics.manualCashIn)}</strong>
                  </div>
                  <div className="flex justify-between rounded-lg bg-red-50 px-3 py-2">
                    <span>Salidas / Gastos (-)</span>
                    <strong>-{formatCRC(detail.cut.metrics.manualCashOut)}</strong>
                  </div>
                </div>

                {detail.cut.notes && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                    <strong>Notas del turno:</strong> {detail.cut.notes}
                  </div>
                )}

                {/* Abonos y cancelaciones */}
                {detail.cut.creditPayments.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase text-slate-500">
                      Abonos y Cancelaciones de Clientes en este Turno
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Cliente</th>
                            <th className="px-3 py-2">Operación</th>
                            <th className="px-3 py-2">Método</th>
                            <th className="px-3 py-2">Registró</th>
                            <th className="px-3 py-2 text-right">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.cut.creditPayments.map((cp) => (
                            <tr key={cp.id}>
                              <td className="px-3 py-2 font-semibold">{cp.account.customer.name}</td>
                              <td className="px-3 py-2">
                                {cp.paymentKind === "SETTLEMENT" ? "Cancelación" : "Abono"} (
                                {cp.account.type})
                              </td>
                              <td className="px-3 py-2">{cp.methodLabel}</td>
                              <td className="px-3 py-2">{cp.user.name}</td>
                              <td className="px-3 py-2 text-right font-bold text-teal-800">
                                {formatCRC(cp.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Movimientos */}
                {detail.cut.movements.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase text-slate-500">
                      Movimientos de Caja
                    </h3>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
                      {detail.cut.movements.map((m) => (
                        <div key={m.id} className="flex items-center justify-between py-2 text-xs">
                          <div className="flex items-center gap-2">
                            {m.type === "IN" ? (
                              <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <ArrowDownCircle className="h-4 w-4 text-red-600" />
                            )}
                            <div>
                              <p className="font-semibold text-slate-800">{m.reason}</p>
                              <p className="text-[11px] text-slate-400">
                                {formatDateCR(m.createdAt)} · {m.user.name} · {m.category}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`font-bold ${
                              m.type === "IN" ? "text-emerald-700" : "text-red-700"
                            }`}
                          >
                            {m.type === "IN" ? "+" : "-"}
                            {formatCRC(m.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

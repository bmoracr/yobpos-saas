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
  Unlock,
  X,
  ArrowUpCircle,
  ArrowDownCircle,
  Users,
  CheckCircle2,
} from "lucide-react";
import { formatCRC, formatDateCR, round2 } from "@/lib/format";
import { getRoleMeta } from "@/lib/rbac";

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
  responsibleUser: { id: string; name: string; role?: string };
  openedBy: { id: string; name: string };
  closedBy: { id: string; name: string } | null;
  metrics: CutMetrics;
}

interface OperatorRosterItem {
  id: string;
  name: string;
  email: string | null;
  role: string;
  hasOpenShift: boolean;
  openShift: {
    id: string;
    registerLabel: string;
    branchCode: string;
    openingAmount: number;
    openedAt: string;
    openedBy: { id: string; name: string };
    metrics: CutMetrics;
  } | null;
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
  const [operatorRoster, setOperatorRoster] = useState<OperatorRosterItem[]>([]);
  const [totals, setTotals] = useState({
    openCount: 0,
    closedCount: 0,
    rosterOpenCount: 0,
    rosterPendingCount: 0,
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
  const [notice, setNotice] = useState("");
  const [detail, setDetail] = useState<CutDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Modal abrir caja para un usuario específico
  const [openTarget, setOpenTarget] = useState<OperatorRosterItem | null>(null);
  const [openFloat, setOpenFloat] = useState("50000");
  const [openLabel, setOpenLabel] = useState("");
  const [openNotes, setOpenNotes] = useState("");

  // Modal cerrar caja de un usuario específico
  const [closeTarget, setCloseTarget] = useState<OperatorRosterItem | null>(null);
  const [closeCounted, setCloseCounted] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [busy, setBusy] = useState(false);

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
        setError(data.error || "No se pudieron cargar las cajas y cortes.");
        return;
      }
      setCuts(data.cuts || []);
      setOperatorRoster(data.operatorRoster || []);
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

  function startOpenFor(op: OperatorRosterItem) {
    const first = op.name.split(" ")[0] || op.name;
    setOpenTarget(op);
    setOpenFloat("50000");
    setOpenLabel(`Caja de ${first}`);
    setOpenNotes("");
    setError("");
    setNotice("");
  }

  async function handleConfirmOpen(e: React.FormEvent) {
    e.preventDefault();
    if (!openTarget) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/cash-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: openTarget.id,
          openingAmount: parseFloat(openFloat) || 0,
          registerLabel: openLabel.trim() || `Caja de ${openTarget.name.split(" ")[0]}`,
          notes: openNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo abrir la caja.");
        return;
      }
      setNotice(
        `Caja independiente abierta y asignada a ${openTarget.name} (${openLabel.trim()}).`
      );
      setOpenTarget(null);
      await loadCuts();
    } finally {
      setBusy(false);
    }
  }

  function startCloseFor(op: OperatorRosterItem) {
    if (!op.openShift) return;
    setCloseTarget(op);
    setCloseCounted(String(op.openShift.metrics.expectedCash));
    setCloseNotes("");
    setError("");
    setNotice("");
  }

  async function handleConfirmClose(e: React.FormEvent) {
    e.preventDefault();
    if (!closeTarget?.openShift) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/cash-register/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: closeTarget.openShift.id,
          countedCash: parseFloat(closeCounted) || 0,
          notes: closeNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo cerrar la caja.");
        return;
      }
      setNotice(
        `Corte individual cerrado para ${closeTarget.name} (${closeTarget.openShift.registerLabel}). Las demás cajas siguen operando normalmente.`
      );
      setCloseTarget(null);
      await loadCuts();
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    const qs = buildQuery();
    window.open(`/api/cash-cuts?format=csv${qs ? `&${qs}` : ""}`, "_blank");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Administración de Cajas y Cortes
          </h1>
          <p className="text-xs text-slate-500">
            Supervisión centralizada con operación independiente por usuario: abre, supervisa y cierra cada caja sin mezclar saldos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/app/caja"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Landmark className="h-4 w-4 text-emerald-600" />
            <span>Mi Caja</span>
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

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-[11px] font-semibold text-emerald-800">Cajas Abiertas</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900">
            {totals.rosterOpenCount}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
          <p className="text-[11px] font-semibold text-amber-800">Sin Jornada</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-900">
            {totals.rosterPendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-semibold text-slate-500">Ventas (cortes filtrados)</p>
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

      {/* Control de Cajas por Usuario (En Vivo) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Control de Cajas Independientes por Usuario (En Vivo)
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {operatorRoster.map((op) => {
            const roleMeta = getRoleMeta(op.role);
            return (
              <div
                key={op.id}
                className={`flex flex-col justify-between rounded-2xl border p-4 shadow-xs space-y-3 ${
                  op.hasOpenShift
                    ? "border-emerald-200 bg-white"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{op.name}</p>
                      <span
                        className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
                      >
                        {roleMeta.shortLabel}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        op.hasOpenShift
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {op.hasOpenShift ? "CAJA ABIERTA" : "SIN JORNADA"}
                    </span>
                  </div>

                  {op.openShift ? (
                    <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                      <p className="font-bold text-slate-800">
                        {op.openShift.registerLabel} · Suc. {op.openShift.branchCode}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Autorizó apertura: <strong>{op.openShift.openedBy.name}</strong> ·{" "}
                        {formatDateCR(op.openShift.openedAt)}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                        <span>Fondo: <strong>{formatCRC(op.openShift.openingAmount)}</strong></span>
                        <span>Ventas: <strong>{formatCRC(op.openShift.metrics.totalGrossSales)}</strong></span>
                        <span>Abonos: <strong className="text-teal-800">{formatCRC(op.openShift.metrics.creditTotal)}</strong></span>
                        <span>Esperado: <strong className="text-emerald-700">{formatCRC(op.openShift.metrics.expectedCash)}</strong></span>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-white px-3 py-3 text-[11px] text-slate-500">
                      Este usuario aún no tiene una caja abierta asignada.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {op.openShift ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void openDetail(op.openShift!.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Ver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCloseFor(op)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>Cerrar Caja</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startOpenFor(op)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      <span>Abrir Caja para {op.name.split(" ")[0]}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Historial y filtros */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 text-slate-700" />
          <h2 className="text-sm font-bold text-slate-900">
            Historial de Cortes y Reportes
          </h2>
        </div>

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
            <option value="">Todas las cajas</option>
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

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Caja / Sucursal</th>
                  <th className="px-4 py-3">Responsable</th>
                  <th className="px-4 py-3">Autorizó Apertura</th>
                  <th className="px-4 py-3">Cerró</th>
                  <th className="px-4 py-3 text-right">Ventas</th>
                  <th className="px-4 py-3 text-right">Abonos / Canc.</th>
                  <th className="px-4 py-3 text-right">Esperado</th>
                  <th className="px-4 py-3 text-right">Declarado</th>
                  <th className="px-4 py-3 text-right">Diferencia</th>
                  <th className="px-4 py-3 text-right">Ver</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-500">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin text-emerald-600" />
                    </td>
                  </tr>
                ) : cuts.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-400">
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
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {c.responsibleUser.name}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-700">{c.openedBy.name}</p>
                          <p className="text-[10px] text-slate-400">{formatDateCR(c.openedAt)}</p>
                        </td>
                        <td className="px-4 py-3">
                          {c.status === "CLOSED" ? (
                            <>
                              <p className="text-slate-700">
                                {c.closedBy?.name || c.responsibleUser.name}
                              </p>
                              <p className="text-[10px] text-slate-400">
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
      </div>

      {/* Modal Abrir Caja para Usuario */}
      {openTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setOpenTarget(null)}
        >
          <form
            onSubmit={handleConfirmOpen}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Abrir Caja para {openTarget.name}
                </h3>
                <p className="text-xs text-slate-500">
                  La caja quedará asignada exclusivamente a <strong>{openTarget.name}</strong> y tú quedarás registrado como autorizador.
                </p>
              </div>
              <button type="button" onClick={() => setOpenTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nombre de la caja
                </label>
                <input
                  type="text"
                  required
                  value={openLabel}
                  onChange={(e) => setOpenLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Fondo inicial (₡)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  required
                  value={openFloat}
                  onChange={(e) => setOpenFloat(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
            </div>

            <input
              type="text"
              value={openNotes}
              onChange={(e) => setOpenNotes(e.target.value)}
              placeholder="Notas de apertura (opcional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Abriendo..." : `Confirmar Apertura (${openTarget.name.split(" ")[0]})`}
            </button>
          </form>
        </div>
      )}

      {/* Modal Cerrar Caja Individual */}
      {closeTarget && closeTarget.openShift && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setCloseTarget(null)}
        >
          <form
            onSubmit={handleConfirmClose}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Cerrar {closeTarget.openShift.registerLabel}
                </h3>
                <p className="text-xs text-slate-500">
                  Responsable: <strong>{closeTarget.name}</strong>. Las demás cajas abiertas no se verán afectadas.
                </p>
              </div>
              <button type="button" onClick={() => setCloseTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
              <span>Efectivo esperado en gaveta:</span>
              <strong>{formatCRC(closeTarget.openShift.metrics.expectedCash)}</strong>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Efectivo declarado / contado (₡) *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={closeCounted}
                onChange={(e) => setCloseCounted(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-lg font-extrabold"
              />
            </div>

            {(() => {
              const diff = round2(
                (parseFloat(closeCounted) || 0) - closeTarget.openShift!.metrics.expectedCash
              );
              return (
                <div
                  className={`flex justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold ${
                    diff === 0
                      ? "bg-emerald-50 text-emerald-800"
                      : diff > 0
                        ? "bg-sky-50 text-sky-800"
                        : "bg-red-50 text-red-800"
                  }`}
                >
                  <span>
                    {diff === 0 ? "Cuadrada exacta" : diff > 0 ? "Sobrante" : "Faltante"}
                  </span>
                  <span>{formatCRC(diff)}</span>
                </div>
              );
            })()}

            <textarea
              rows={2}
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              placeholder="Notas de cierre (opcional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Cerrando..." : "Confirmar Cierre Individual"}
            </button>
          </form>
        </div>
      )}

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
                      Responsable: <strong>{detail.cut.responsibleUser.name}</strong> · Autorizó apertura:{" "}
                      <strong>{detail.cut.openedBy.name}</strong> ({formatDateCR(detail.cut.openedAt)})
                      {detail.cut.status === "CLOSED" && (
                        <>
                          {" "}
                          · Cerró:{" "}
                          <strong>{detail.cut.closedBy?.name || detail.cut.responsibleUser.name}</strong>{" "}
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

                {detail.cut.creditPayments.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase text-slate-500">
                      Abonos y Cancelaciones de Clientes en esta Caja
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

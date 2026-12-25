"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Landmark,
  ArrowDownCircle,
  ArrowUpCircle,
  Lock,
  Unlock,
  Loader2,
} from "lucide-react";
import { formatCRC, formatDateCR, round2 } from "@/lib/format";

interface CashMovementItem {
  id: string;
  type: string;
  amount: number;
  reason: string;
  createdAt: string;
  user: { name: string };
}

interface ActiveShift {
  id: string;
  status: string;
  openingAmount: number;
  openedAt: string;
  notes: string;
  user: { name: string };
  movements: CashMovementItem[];
  metrics: {
    cashSales: number;
    sinpeSales: number;
    cardSales: number;
    transferSales: number;
    otherSales: number;
    cashIn: number;
    cashOut: number;
    expectedCash: number;
    completedSalesCount: number;
    refundedSalesCount: number;
    totalGrossSales: number;
  };
}

interface ClosedShiftRow {
  id: string;
  openingAmount: number;
  expectedCash: number | null;
  countedCash: number | null;
  difference: number | null;
  notes: string;
  openedAt: string;
  closedAt: string | null;
  user: { name: string };
  _count: { sales: number };
}

export default function CajaPage() {
  const [activeShift, setActiveShift] = useState<ActiveShift | null>(null);
  const [history, setHistory] = useState<ClosedShiftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Abrir caja
  const [openingAmount, setOpeningAmount] = useState("50000");
  const [openNotes, setOpenNotes] = useState("");

  // Movimiento efectivo
  const [movType, setMovType] = useState<"IN" | "OUT">("OUT");
  const [movAmount, setMovAmount] = useState("");
  const [movReason, setMovReason] = useState("");

  // Cierre
  const [countedCash, setCountedCash] = useState("");
  const [closeNotes, setCloseNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadCaja = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cash-register");
      const data = await res.json();
      setActiveShift(data.activeShift || null);
      setHistory(data.history || []);
      if (data.activeShift && !countedCash) {
        setCountedCash(String(data.activeShift.metrics.expectedCash));
      }
    } finally {
      setLoading(false);
    }
  }, [countedCash]);

  useEffect(() => {
    loadCaja();
  }, [loadCaja]);

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/cash-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          openingAmount: parseFloat(openingAmount) || 0,
          notes: openNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo abrir la caja.");
      } else {
        setActiveShift(data.activeShift);
        setCountedCash(String(data.activeShift.metrics.expectedCash));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddMovement(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/cash-register/movement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: movType,
          amount: parseFloat(movAmount) || 0,
          reason: movReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo registrar el movimiento.");
      } else {
        setMovAmount("");
        setMovReason("");
        setActiveShift(data.activeShift);
        setCountedCash(String(data.activeShift.metrics.expectedCash));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    if (!confirm("¿Confirmar el cierre de caja del turno actual?")) return;
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/cash-register/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countedCash: parseFloat(countedCash) || 0,
          notes: closeNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo cerrar la caja.");
      } else {
        setCloseNotes("");
        setCountedCash("");
        await loadCaja();
      }
    } finally {
      setSubmitting(false);
    }
  }

  const previewDifference = activeShift
    ? round2((parseFloat(countedCash) || 0) - activeShift.metrics.expectedCash)
    : 0;

  if (loading && !activeShift && history.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando estado de caja...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Apertura y Corte de Caja</h1>
        <p className="text-xs text-slate-500">
          Controla el efectivo físico en gaveta, salidas a proveedores y totales por SINPE Móvil o tarjeta.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {!activeShift ? (
        <form
          onSubmit={handleOpenShift}
          className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
              <Unlock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Abrir Turno de Caja</h2>
              <p className="text-xs text-slate-500">
                No hay un turno abierto. Ingresa el fondo inicial para comenzar a cobrar.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Fondo inicial en efectivo (₡)
            </label>
            <input
              type="number"
              min="0"
              step="100"
              required
              value={openingAmount}
              onChange={(e) => setOpeningAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-lg font-bold"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Observaciones de apertura (opcional)
            </label>
            <input
              type="text"
              value={openNotes}
              onChange={(e) => setOpenNotes(e.target.value)}
              placeholder="Ej: Turno mañana, billetes sencillos..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Abrir Caja</span>
          </button>
        </form>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Métricas en vivo */}
          <div className="space-y-5 lg:col-span-7">
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Landmark className="h-5 w-5 text-emerald-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Turno Activo</h2>
                    <p className="text-xs text-slate-500">
                      Abierto el {formatDateCR(activeShift.openedAt)} por {activeShift.user.name}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  {activeShift.metrics.completedSalesCount} ventas realizadas
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-500">Fondo Inicial</p>
                  <p className="mt-1 text-lg font-extrabold text-slate-900">
                    {formatCRC(activeShift.openingAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3.5">
                  <p className="text-xs text-emerald-800">Efectivo Esperado en Gaveta</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-700">
                    {formatCRC(activeShift.metrics.expectedCash)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-900 p-3.5 text-white">
                  <p className="text-xs text-slate-300">Venta Total del Turno</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {formatCRC(activeShift.metrics.totalGrossSales)}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-2.5 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2">
                <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-600">Ventas en Efectivo</span>
                  <strong className="text-slate-900">
                    {formatCRC(activeShift.metrics.cashSales)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-sky-50 px-3 py-2">
                  <span className="text-sky-800">Ventas SINPE Móvil</span>
                  <strong className="text-sky-900">
                    {formatCRC(activeShift.metrics.sinpeSales)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-indigo-50 px-3 py-2">
                  <span className="text-indigo-800">Ventas con Tarjeta</span>
                  <strong className="text-indigo-900">
                    {formatCRC(activeShift.metrics.cardSales)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-slate-600">Transferencias / Otros</span>
                  <strong className="text-slate-900">
                    {formatCRC(
                      activeShift.metrics.transferSales + activeShift.metrics.otherSales
                    )}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-emerald-50/70 px-3 py-2">
                  <span className="text-emerald-800">Entradas extra (+)</span>
                  <strong className="text-emerald-700">
                    +{formatCRC(activeShift.metrics.cashIn)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-red-50/70 px-3 py-2">
                  <span className="text-red-800">Salidas / Gastos (-)</span>
                  <strong className="text-red-700">
                    -{formatCRC(activeShift.metrics.cashOut)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Movimientos de efectivo */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900">
                Registrar Entrada o Salida de Efectivo
              </h3>
              <form onSubmit={handleAddMovement} className="grid gap-3 sm:grid-cols-4">
                <select
                  value={movType}
                  onChange={(e) => setMovType(e.target.value as "IN" | "OUT")}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                >
                  <option value="OUT">Salida (-)</option>
                  <option value="IN">Entrada (+)</option>
                </select>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={movAmount}
                  onChange={(e) => setMovAmount(e.target.value)}
                  placeholder="Monto ₡"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
                <input
                  type="text"
                  required
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  placeholder="Motivo (ej: Pago proveedor hielo)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 sm:col-span-4 cursor-pointer"
                >
                  Registrar Movimiento en Gaveta
                </button>
              </form>

              {activeShift.movements.length > 0 && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                  {activeShift.movements.map((mov) => (
                    <div key={mov.id} className="flex items-center justify-between py-2 text-xs">
                      <div className="flex items-center gap-2">
                        {mov.type === "IN" ? (
                          <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <ArrowDownCircle className="h-4 w-4 text-red-600" />
                        )}
                        <div>
                          <p className="font-semibold text-slate-800">{mov.reason}</p>
                          <p className="text-[11px] text-slate-400">
                            {formatDateCR(mov.createdAt)} · {mov.user.name}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-bold ${
                          mov.type === "IN" ? "text-emerald-700" : "text-red-700"
                        }`}
                      >
                        {mov.type === "IN" ? "+" : "-"}
                        {formatCRC(mov.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Formulario de Cierre / Arqueo */}
          <div className="lg:col-span-5">
            <form
              onSubmit={handleCloseShift}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Lock className="h-5 w-5 text-slate-700" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">Cerrar Turno y Arquear</h3>
                  <p className="text-xs text-slate-500">
                    Cuenta los billetes y monedas en gaveta para calcular la diferencia.
                  </p>
                </div>
              </div>

              <div className="flex justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-600">Efectivo esperado según sistema:</span>
                <strong className="text-slate-900">
                  {formatCRC(activeShift.metrics.expectedCash)}
                </strong>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Efectivo contado en físico (₡) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-lg font-extrabold text-slate-900"
                />
              </div>

              <div
                className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-bold ${
                  previewDifference === 0
                    ? "bg-emerald-50 text-emerald-800"
                    : previewDifference > 0
                      ? "bg-sky-50 text-sky-800"
                      : "bg-red-50 text-red-800"
                }`}
              >
                <span>
                  {previewDifference === 0
                    ? "Caja cuadrada exacta"
                    : previewDifference > 0
                      ? "Sobrante en caja"
                      : "Faltante en caja"}
                </span>
                <span>{formatCRC(previewDifference)}</span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Notas de cierre (opcional)
                </label>
                <textarea
                  rows={2}
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Observaciones del arqueo..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Confirmar Cierre de Caja</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Historial de cierres */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">Historial de Cortes Cerrados</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Cierre</th>
                <th className="px-4 py-3">Responsable</th>
                <th className="px-4 py-3">Fondo</th>
                <th className="px-4 py-3">Esperado</th>
                <th className="px-4 py-3">Contado</th>
                <th className="px-4 py-3">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-slate-400">
                    Aún no hay cierres de caja registrados.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-3">
                      {h.closedAt ? formatDateCR(h.closedAt) : "-"}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{h.user.name}</td>
                    <td className="px-4 py-3">{formatCRC(h.openingAmount)}</td>
                    <td className="px-4 py-3">{formatCRC(h.expectedCash || 0)}</td>
                    <td className="px-4 py-3 font-bold">{formatCRC(h.countedCash || 0)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-bold ${
                          (h.difference || 0) === 0
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {formatCRC(h.difference || 0)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

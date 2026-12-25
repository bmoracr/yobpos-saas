"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Receipt,
  RotateCcw,
  FileCode2,
  X,
  Loader2,
  CheckCircle2,
  Download,
} from "lucide-react";
import { formatCRC, formatDateCR, round2 } from "@/lib/format";
import { getHaciendaStatusDisplay } from "@/lib/constants";
import { ReceiptModal } from "@/components/ReceiptModal";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { canRole } from "@/lib/rbac";
import type { CreditNoteDTO, SaleDTO, TenantDTO } from "@/types/pos";

export default function VentasPage() {
  const { userRole, hasFeature, requestUpgrade } = usePlanGate();
  const canCreditNotes = hasFeature("CREDIT_NOTES");
  const canExportCsv = hasFeature("REPORTS_EXPORT");
  const roleAllowsCreditNote = canRole(userRole, "CREDIT_NOTES_ISSUE");
  const roleAllowsCsv = canRole(userRole, "SALES_EXPORT_CSV");
  const [sales, setSales] = useState<SaleDTO[]>([]);
  const [tenant, setTenant] = useState<TenantDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [docType, setDocType] = useState("");
  const [methodCode, setMethodCode] = useState("");

  const [selectedSale, setSelectedSale] = useState<SaleDTO | null>(null);
  const [creditNoteSale, setCreditNoteSale] = useState<SaleDTO | null>(null);
  const [ncMode, setNcMode] = useState<"FULL" | "PARTIAL">("FULL");
  const [ncItemQtys, setNcItemQtys] = useState<Record<string, string>>({});
  const [ncReason, setNcReason] = useState("Devolución o cambio de mercadería en mostrador");
  const [ncSubmitting, setNcSubmitting] = useState(false);
  const [ncError, setNcError] = useState("");

  const [ncXmlModal, setNcXmlModal] = useState<CreditNoteDTO | null>(null);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (docType) params.set("docType", docType);
      if (methodCode) params.set("methodCode", methodCode);

      const [salesRes, setRes] = await Promise.all([
        fetch(`/api/sales?${params.toString()}`),
        fetch("/api/settings"),
      ]);
      const [salesData, setData] = await Promise.all([salesRes.json(), setRes.json()]);
      setSales(salesData.sales || []);
      setTenant(setData.tenant || null);
    } finally {
      setLoading(false);
    }
  }, [q, docType, methodCode]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  function openCreditNoteModal(sale: SaleDTO) {
    const initialMode =
      sale.status === "PARTIALLY_REFUNDED" ? "PARTIAL" : "FULL";
    const qtys: Record<string, string> = {};
    for (const item of sale.items) {
      const remaining = round2(item.quantity - (item.returnedQty || 0));
      qtys[item.id] = initialMode === "FULL" ? String(remaining) : "0";
    }
    setNcMode(initialMode);
    setNcItemQtys(qtys);
    setNcReason("Devolución o cambio de mercadería en mostrador");
    setNcError("");
    setCreditNoteSale(sale);
  }

  async function handleEmitCreditNote(e: React.FormEvent) {
    e.preventDefault();
    if (!creditNoteSale) return;
    setNcSubmitting(true);
    setNcError("");
    try {
      const payload: {
        reason: string;
        items?: Array<{ saleItemId: string; quantity: number }>;
      } = { reason: ncReason.trim() };

      if (ncMode === "PARTIAL") {
        const selectedItems = creditNoteSale.items
          .map((item) => ({
            saleItemId: item.id,
            quantity: round2(parseFloat(ncItemQtys[item.id] || "0") || 0),
          }))
          .filter((row) => row.quantity > 0);
        if (selectedItems.length === 0) {
          setNcError("Indique al menos 1 artículo/cantidad mayor a 0 para devolver.");
          setNcSubmitting(false);
          return;
        }
        payload.items = selectedItems;
      }

      const res = await fetch(`/api/sales/${creditNoteSale.id}/credit-note`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setNcError(data.error || "No se pudo emitir la Nota de Crédito.");
        setNcSubmitting(false);
        return;
      }
      setCreditNoteSale(null);
      setNcXmlModal(data.creditNote);
      await loadSales();
    } catch {
      setNcError("Error de conexión al emitir Nota de Crédito.");
    } finally {
      setNcSubmitting(false);
    }
  }

  function handleExportCsv() {
    if (!canExportCsv) {
      requestUpgrade("REPORTS_EXPORT", "ventas");
      return;
    }
    const params = new URLSearchParams();
    params.set("format", "csv");
    if (q.trim()) params.set("q", q.trim());
    if (docType) params.set("docType", docType);
    if (methodCode) params.set("methodCode", methodCode);
    window.location.href = `/api/sales?${params.toString()}`;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Ventas y Comprobantes Hacienda v4.4
          </h1>
          <p className="text-xs text-slate-500">
            {roleAllowsCreditNote
              ? "Consulta tiquetes, facturas electrónicas, XML v4.4 y emite Notas de Crédito con devolución automática de inventario."
              : "Consulta tiquetes, facturas electrónicas y reimpresión de comprobantes emitidos."}
          </p>
        </div>

        {roleAllowsCsv && (
          <button
            type="button"
            onClick={handleExportCsv}
            className={`inline-flex items-center gap-2 self-start rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              canExportCsv
                ? "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                : "border-indigo-200 bg-indigo-50/70 text-slate-800 hover:bg-indigo-50"
            }`}
          >
            <Download className="h-4 w-4 text-slate-600" />
            <span>Exportar CSV</span>
            {!canExportCsv && <LockChip plan="Empresarial" />}
          </button>
        )}
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por consecutivo, clave, cliente o referencia SINPE..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <select
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos los documentos</option>
          <option value="TE">Tiquete Electrónico (TE)</option>
          <option value="FE">Factura Electrónica (FE)</option>
        </select>
        <select
          value={methodCode}
          onChange={(e) => setMethodCode(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">Todos los métodos de pago</option>
          <option value="01">Efectivo</option>
          <option value="06">SINPE Móvil</option>
          <option value="02">Tarjeta</option>
          <option value="04">Transferencia</option>
        </select>
      </div>

      {/* Tabla */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Comprobante / Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Pagos</th>
                <th className="px-4 py-3">Total / IVA</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-slate-500">
                    Cargando comprobantes...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-slate-500">
                    No hay ventas registradas con estos filtros.
                  </td>
                </tr>
              ) : (
                sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            sale.docType === "FE"
                              ? "bg-indigo-100 text-indigo-800"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {sale.docType}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-800">
                          {sale.consecutive}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatDateCR(sale.createdAt)} · {sale.user?.name}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{sale.customerName}</p>
                      {sale.customerTaxId && (
                        <p className="font-mono text-xs text-slate-500">
                          Céd: {sale.customerTaxId}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {sale.payments.map((p) => (
                          <span
                            key={p.id}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                          >
                            {p.methodLabel}: {formatCRC(p.amountCrc)}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-extrabold text-slate-900">
                        {formatCRC(sale.total)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        IVA: {formatCRC(sale.taxTotal)}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      {sale.status === "REFUNDED" ? (
                        <div className="space-y-1">
                          <span className="inline-block rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                            Anulado (NC)
                          </span>
                          {sale.creditNotes && sale.creditNotes[0] && (
                            <button
                              type="button"
                              onClick={() => setNcXmlModal(sale.creditNotes![0])}
                              className="block text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                            >
                              Ver XML NC ({sale.creditNotes.length})
                            </button>
                          )}
                        </div>
                      ) : sale.status === "PARTIALLY_REFUNDED" ? (
                        <div className="space-y-1">
                          <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                            Devolución Parcial
                          </span>
                          {sale.creditNotes && sale.creditNotes[0] && (
                            <button
                              type="button"
                              onClick={() => setNcXmlModal(sale.creditNotes![0])}
                              className="block text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                            >
                              Ver XML NC ({sale.creditNotes.length})
                            </button>
                          )}
                        </div>
                      ) : (
                        (() => {
                          const statusDisplay = getHaciendaStatusDisplay(sale.haciendaStatus);
                          const toneClass =
                            statusDisplay.tone === "amber"
                              ? "bg-amber-50 text-amber-700"
                              : statusDisplay.tone === "red"
                                ? "bg-red-50 text-red-700"
                                : "bg-emerald-50 text-emerald-700";
                          return (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${toneClass}`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {statusDisplay.label}
                            </span>
                          );
                        })()
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedSale(sale)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>Ticket / XML</span>
                        </button>

                        {roleAllowsCreditNote && sale.status !== "REFUNDED" && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!canCreditNotes) {
                                requestUpgrade("CREDIT_NOTES", "ventas");
                                return;
                              }
                              openCreditNoteModal(sale);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                              canCreditNotes
                                ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                : "border-amber-200 bg-amber-50/80 text-slate-700 hover:bg-amber-50"
                            }`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Nota Crédito</span>
                            {!canCreditNotes && <LockChip plan="Pro" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Emitir Nota de Crédito */}
      {creditNoteSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleEmitCreditNote}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Emitir Nota de Crédito Electrónica v4.4
                </h3>
                <p className="text-xs text-slate-500">
                  Referencia: {creditNoteSale.consecutive} · Total original: {formatCRC(creditNoteSale.total)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreditNoteSale(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                disabled={creditNoteSale.status === "PARTIALLY_REFUNDED"}
                onClick={() => setNcMode("FULL")}
                className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 ${
                  ncMode === "FULL"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Devolución Total
              </button>
              <button
                type="button"
                onClick={() => setNcMode("PARTIAL")}
                className={`rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  ncMode === "PARTIAL"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Devolución Parcial
              </button>
            </div>

            {ncMode === "PARTIAL" && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Artículos a devolver al inventario
                </p>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {creditNoteSale.items.map((item) => {
                    const remaining = round2(item.quantity - (item.returnedQty || 0));
                    if (remaining <= 0) return null;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-slate-900">
                            {item.productName}
                            {item.variantLabel ? ` (${item.variantLabel})` : ""}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Disponible: {remaining} {item.unitOfMeasure} · {formatCRC(item.unitPrice)} c/u
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max={remaining}
                            step="any"
                            value={ncItemQtys[item.id] ?? "0"}
                            onChange={(e) =>
                              setNcItemQtys((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right font-bold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setNcItemQtys((prev) => ({
                                ...prev,
                                [item.id]: String(remaining),
                              }))
                            }
                            className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            Máx
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs font-bold text-slate-900">
                  <span>Monto estimado Nota Crédito:</span>
                  <span>
                    {formatCRC(
                      round2(
                        creditNoteSale.items.reduce((sum, item) => {
                          const qty = round2(parseFloat(ncItemQtys[item.id] || "0") || 0);
                          const ratio = item.quantity > 0 ? qty / item.quantity : 0;
                          return sum + round2(item.lineTotal * ratio);
                        }, 0)
                      )
                    )}
                  </span>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
              {ncMode === "PARTIAL"
                ? "Se generará una Nota de Crédito XML v4.4 solo por los artículos seleccionados y se reintegrarán únicamente esas unidades al inventario."
                : "Esta acción generará el comprobante XML de Nota de Crédito (código 03) y devolverá automáticamente los productos pendientes al inventario."}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Motivo de anulación / devolución *
              </label>
              <input
                type="text"
                required
                value={ncReason}
                onChange={(e) => setNcReason(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {ncError && (
              <div className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {ncError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreditNoteSale(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={ncSubmitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {ncSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirmar Nota de Crédito</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal XML de Nota de Crédito */}
      {ncXmlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <FileCode2 className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-bold text-slate-900">
                  Nota de Crédito #{ncXmlModal.consecutive}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNcXmlModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-auto p-4">
              <p className="mb-2 text-xs text-slate-600">
                Clave: <span className="font-mono font-semibold">{ncXmlModal.clave}</span>
              </p>
              <pre className="max-h-[55vh] overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] text-emerald-300">
                {ncXmlModal.xmlPayload}
              </pre>
            </div>
          </div>
        </div>
      )}

      {selectedSale && tenant && (
        <ReceiptModal
          sale={selectedSale}
          tenant={tenant}
          onClose={() => setSelectedSale(null)}
        />
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FileUp,
  CheckCircle2,
  XCircle,
  Loader2,
  PackageCheck,
  Receipt,
  Sparkles,
} from "lucide-react";
import { formatCRC, formatShortDateCR } from "@/lib/format";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { canRole } from "@/lib/rbac";

interface ParsedItem {
  lineNumber: number;
  cabysCode: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  suggestedProductId: string;
  productId: string;
}

interface ParsedInvoice {
  clave: string;
  invoiceNumber: string;
  issueDate: string;
  supplierName: string;
  supplierTaxId: string;
  currency: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  xmlFilename: string;
  xmlPayload: string;
  items: ParsedItem[];
}

interface PurchaseRow {
  id: string;
  supplierName: string;
  supplierTaxId: string;
  invoiceNumber: string;
  issueDate: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  acceptanceStatus: string;
  stockApplied: boolean;
  createdBy: string;
}

const SAMPLE_SUPPLIER_XML = `<?xml version="1.0" encoding="utf-8"?>
<FacturaElectronica>
  <Clave>50621122600310100123400100001010000000451199887766</Clave>
  <NumeroConsecutivo>00100001010000000451</NumeroConsecutivo>
  <FechaEmision>2026-12-21T09:15:00-06:00</FechaEmision>
  <Emisor>
    <Nombre>Cooperativa de Productores de Leche Dos Pinos R.L.</Nombre>
    <Identificacion><Tipo>02</Tipo><Numero>3004045032</Numero></Identificacion>
  </Emisor>
  <DetalleServicio>
    <LineaDetalle>
      <NumeroLinea>1</NumeroLinea>
      <CodigoCABYS>2211000000100</CodigoCABYS>
      <Cantidad>12</Cantidad>
      <UnidadMedida>Unid</UnidadMedida>
      <Detalle>Leche Dos Pinos Semidescremada 1L</Detalle>
      <PrecioUnitario>850</PrecioUnitario>
      <SubTotal>10200</SubTotal>
      <Impuesto><Codigo>01</Codigo><Tarifa>1</Tarifa><Monto>102</Monto></Impuesto>
      <MontoTotalLinea>10302</MontoTotalLinea>
    </LineaDetalle>
  </DetalleServicio>
  <ResumenFactura>
    <CodigoTipoMoneda><CodigoMoneda>CRC</CodigoMoneda></CodigoTipoMoneda>
    <TotalVentaNeta>10200</TotalVentaNeta>
    <TotalImpuesto>102</TotalImpuesto>
    <TotalComprobante>10302</TotalComprobante>
  </ResumenFactura>
</FacturaElectronica>`;

export default function ComprasPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const { userRole, hasFeature, requestUpgrade } = usePlanGate();
  const canImportXml = hasFeature("SUPPLIER_XML_IMPORT");
  const canManage = canRole(userRole, "PURCHASES_MANAGE");

  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [summary, setSummary] = useState({ count: 0, acceptedTotalCrc: 0, ivaCreditCrc: 0 });
  const [catalogProducts, setCatalogProducts] = useState<Array<{ id: string; name: string }>>([]);
  const [parsed, setParsed] = useState<ParsedInvoice | null>(null);
  const [acceptanceStatus, setAcceptanceStatus] = useState<"ACCEPTED" | "PARTIAL_ACCEPTED" | "REJECTED">("ACCEPTED");
  const [applyStock, setApplyStock] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/purchases");
      const json = await res.json();
      setPurchases(json.purchases || []);
      if (json.summary) setSummary(json.summary);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  async function processXmlText(xmlContent: string, fileName: string) {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch("/api/purchases/parse-xml", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ xmlContent, fileName }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo leer el XML.");
        return;
      }
      setCatalogProducts(json.catalogProducts || []);
      setParsed({
        ...json.invoice,
        xmlPayload: xmlContent,
        items: (json.invoice.items || []).map((it: ParsedItem) => ({
          ...it,
          productId: it.suggestedProductId || "",
        })),
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await processXmlText(text, file.name);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleConfirmPurchase() {
    if (!parsed) return;
    if (!canImportXml) {
      requestUpgrade("SUPPLIER_XML_IMPORT", "compras");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierName: parsed.supplierName,
          supplierTaxId: parsed.supplierTaxId,
          invoiceNumber: parsed.invoiceNumber,
          clave: parsed.clave,
          issueDate: parsed.issueDate,
          currency: parsed.currency === "USD" ? "USD" : "CRC",
          subtotal: parsed.subtotal,
          taxTotal: parsed.taxTotal,
          total: parsed.total,
          acceptanceStatus,
          xmlFilename: parsed.xmlFilename,
          xmlPayload: parsed.xmlPayload,
          applyStockToCatalog: applyStock,
          items: parsed.items,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo registrar la compra.");
        return;
      }
      setMessage(
        `Compra registrada (${acceptanceStatus}). ${json.stockUpdatedCount > 0 ? `Se actualizaron ${json.stockUpdatedCount} producto(s) en inventario.` : ""}`
      );
      setParsed(null);
      await loadPurchases();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">
              Recepción de Compras XML de Proveedores
            </h1>
            {!canImportXml && <LockChip plan="Pro" />}
          </div>
          <p className="text-xs text-slate-500">
            Acepta facturas electrónicas v4.3/v4.4 para crédito fiscal IVA (D-104) y actualiza stock y costos automáticamente.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => processXmlText(SAMPLE_SUPPLIER_XML, "ejemplo-dospinos.xml")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              <span>Probar con XML ejemplo</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xml,application/xml,text/xml"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <FileUp className="h-4 w-4" />
              <span>Subir XML de Proveedor</span>
            </button>
          </div>
        )}
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Facturas Recibidas</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{summary.count}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Compras Aceptadas</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatCRC(summary.acceptedTotalCrc)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-xs font-semibold text-emerald-900">
            IVA Crédito Fiscal (D-104)
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900">
            {formatCRC(summary.ivaCreditCrc)}
          </p>
        </div>
      </div>

      {/* Vista previa de XML cargado */}
      {parsed && (
        <div className="rounded-2xl border border-emerald-300 bg-white p-5 shadow-md space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                XML Leído Correctamente
              </span>
              <h2 className="mt-1 text-base font-bold text-slate-900">
                {parsed.supplierName}
              </h2>
              <p className="font-mono text-[11px] text-slate-500">
                Céd: {parsed.supplierTaxId || "N/A"} · Consecutivo: {parsed.invoiceNumber || "N/A"}
              </p>
            </div>
            <div className="text-right text-xs">
              <p>Subtotal: <strong>{formatCRC(parsed.subtotal)}</strong></p>
              <p>IVA Crédito: <strong className="text-emerald-700">{formatCRC(parsed.taxTotal)}</strong></p>
              <p className="text-base font-extrabold text-slate-900">
                Total: {formatCRC(parsed.total)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-2">Descripción XML</th>
                  <th className="py-2 text-right">Cant.</th>
                  <th className="py-2 text-right">Costo Unit.</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 pl-3">Vincular a producto de tu catálogo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsed.items.map((item, idx) => (
                  <tr key={item.lineNumber}>
                    <td className="py-2 pr-2 font-medium text-slate-900">
                      {item.description}
                      {item.cabysCode && (
                        <span className="block font-mono text-[10px] text-slate-400">
                          CABYS {item.cabysCode}
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right font-bold">{item.quantity}</td>
                    <td className="py-2 text-right">{formatCRC(item.unitPrice)}</td>
                    <td className="py-2 text-right font-bold">{formatCRC(item.lineTotal)}</td>
                    <td className="py-2 pl-3">
                      <select
                        value={item.productId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setParsed((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  items: prev.items.map((it, i) =>
                                    i === idx ? { ...it, productId: nextId } : it
                                  ),
                                }
                              : null
                          );
                        }}
                        className="w-full max-w-xs rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="">No sumar a inventario</option>
                        {catalogProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={acceptanceStatus}
                onChange={(e) =>
                  setAcceptanceStatus(
                    e.target.value as "ACCEPTED" | "PARTIAL_ACCEPTED" | "REJECTED"
                  )
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              >
                <option value="ACCEPTED">Aceptación Total (Código 05)</option>
                <option value="PARTIAL_ACCEPTED">Aceptación Parcial (Código 06)</option>
                <option value="REJECTED">Rechazo (Código 07)</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyStock}
                  onChange={(e) => setApplyStock(e.target.checked)}
                />
                <span>Sumar stock y actualizar costos</span>
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setParsed(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmPurchase}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <PackageCheck className="h-4 w-4" />
                <span>{canImportXml ? "Confirmar y Registrar" : "Activar en Plan Pro"}</span>
                {!canImportXml && <LockChip plan="Pro" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Historial */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Proveedor y Factura</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Respuesta Hacienda</th>
                <th className="px-4 py-3 text-right">IVA Crédito</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-emerald-600" />
                  </td>
                </tr>
              ) : purchases.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    <Receipt className="mx-auto mb-2 h-6 w-6 opacity-40" />
                    Aún no hay facturas XML de proveedores registradas.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{p.supplierName}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {p.invoiceNumber || "Sin consecutivo"}
                        {p.stockApplied ? " · Stock actualizado ✓" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatShortDateCR(p.issueDate)}
                    </td>
                    <td className="px-4 py-3">
                      {p.acceptanceStatus === "REJECTED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                          <XCircle className="h-3 w-3" />
                          Rechazada (07)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          {p.acceptanceStatus === "PARTIAL_ACCEPTED"
                            ? "Acept. Parcial (06)"
                            : "Aceptada (05)"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatCRC(p.taxTotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-slate-900">
                      {formatCRC(p.total)}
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

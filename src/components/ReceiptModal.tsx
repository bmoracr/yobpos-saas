"use client";

import { useState } from "react";
import {
  X,
  Printer,
  FileCode2,
  Receipt,
  Copy,
  Check,
  Download,
  MessageCircle,
  ExternalLink,
} from "lucide-react";
import { formatCRC, formatDateCR, formatQty } from "@/lib/format";
import { StoreBadge } from "@/components/StoreBadge";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import type { SaleDTO, TenantDTO } from "@/types/pos";

interface ReceiptModalProps {
  sale: SaleDTO;
  tenant: Pick<
    TenantDTO,
    | "name"
    | "legalName"
    | "taxId"
    | "phone"
    | "sinpePhone"
    | "address"
    | "brandColor"
    | "logoInitials"
    | "logoUrl"
    | "receiptFooter"
  >;
  onClose: () => void;
}

export function ReceiptModal({ sale, tenant, onClose }: ReceiptModalProps) {
  const { hasFeature, requestUpgrade } = usePlanGate();
  const canWhatsApp = hasFeature("CUSTOMER_EXPERIENCE");
  const [tab, setTab] = useState<"ticket" | "xml">("ticket");
  const [copied, setCopied] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState("");

  const activeXml = sale.xmlPayload;

  async function handleCopyXml(xml: string) {
    await navigator.clipboard.writeText(xml);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownloadXml(xml: string, filename: string) {
    const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleShareWhatsApp() {
    const receiptUrl = `${window.location.origin}/comprobante/${sale.id}`;
    const docLabel =
      sale.docType === "FE" ? "Factura Electrónica" : "Tiquete Electrónico";
    const text = [
      `Hola! Te compartimos tu ${docLabel} de *${tenant.name}*.`,
      `Comprobante: #${sale.consecutive}`,
      `Total: ${formatCRC(sale.total)}`,
      `Ver comprobante digital: ${receiptUrl}`,
    ].join("\n");

    const digits = whatsappPhone.replace(/\D/g, "");
    const targetPhone =
      digits.length === 8 ? `506${digits}` : digits.length >= 10 ? digits : "";
    const waUrl = targetPhone
      ? `https://wa.me/${targetPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;

    window.open(waUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
              {sale.docType === "FE" ? "Factura Electrónica v4.4" : "Tiquete Electrónico v4.4"}
            </span>
            <span className="font-mono text-xs text-slate-500">#{sale.consecutive}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab("ticket")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === "ticket"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Tiquete 80mm</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("xml")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === "xml"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              <span>XML Hacienda v4.4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Barra de envío digital al cliente */}
        <div className="flex flex-col gap-2 border-b border-slate-200 bg-emerald-50/60 px-5 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              placeholder="WhatsApp cliente (ej: 8888-0000)"
              className="w-52 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (!canWhatsApp) {
                  requestUpgrade("CUSTOMER_EXPERIENCE", "receipt_modal");
                  return;
                }
                handleShareWhatsApp();
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                canWhatsApp
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Enviar por WhatsApp</span>
              {!canWhatsApp && <LockChip plan="Pro" />}
            </button>
          </div>

          <a
            href={`/comprobante/${sale.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-emerald-700"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Abrir Comprobante Digital</span>
          </a>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-5">
          {tab === "ticket" ? (
            <div className="receipt-print-area mx-auto w-full max-w-[340px] overflow-hidden rounded-xl border border-slate-200 bg-white font-mono text-xs text-slate-900 shadow-sm">
              <div
                className="h-2 w-full print:hidden"
                style={{ backgroundColor: tenant.brandColor || "#059669" }}
              />
              <div className="p-5">
                <div className="border-b border-dashed border-slate-300 pb-3 text-center">
                  <div className="mb-2 flex justify-center print:hidden">
                    <StoreBadge
                      name={tenant.name}
                      brandColor={tenant.brandColor}
                      logoInitials={tenant.logoInitials}
                      logoUrl={tenant.logoUrl}
                      size="md"
                    />
                  </div>
                  <p className="text-sm font-bold uppercase">{tenant.name}</p>
                  <p className="text-[11px] text-slate-600">{tenant.legalName}</p>
                  <p className="text-[11px] text-slate-600">Cédula: {tenant.taxId}</p>
                  {tenant.phone && <p className="text-[11px] text-slate-600">Tel: {tenant.phone}</p>}
                  {tenant.address && <p className="text-[10px] text-slate-500">{tenant.address}</p>}
                </div>

                <div className="border-b border-dashed border-slate-300 py-2.5 text-[11px]">
                  <p className="font-bold">
                    {sale.docType === "FE" ? "FACTURA ELECTRÓNICA" : "TIQUETE ELECTRÓNICO"}
                  </p>
                  <p>Consec: {sale.consecutive}</p>
                  <p className="break-all text-[10px] text-slate-600">Clave: {sale.clave}</p>
                  <p>Fecha: {formatDateCR(sale.createdAt)}</p>
                  <p>Cajero: {sale.user?.name || "Caja"}</p>
                  <p>Cliente: {sale.customerName}</p>
                  {sale.customerTaxId && <p>Céd. Cliente: {sale.customerTaxId}</p>}
                  {sale.status === "REFUNDED" && (
                    <p className="mt-1 rounded bg-red-100 px-1.5 py-0.5 text-center font-bold text-red-700">
                      ANULADO CON NOTA DE CRÉDITO
                    </p>
                  )}
                </div>

                <div className="border-b border-dashed border-slate-300 py-2.5">
                  <div className="mb-1 flex justify-between font-bold text-[10px] uppercase text-slate-500">
                    <span>Artículo</span>
                    <span>Total</span>
                  </div>
                  <div className="space-y-2">
                    {sale.items.map((item) => (
                      <div key={item.id}>
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold">
                            {item.productName}
                            {item.variantLabel ? ` (${item.variantLabel})` : ""}
                          </span>
                          <span className="shrink-0 font-semibold">
                            {formatCRC(item.lineTotal)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-500">
                          <span>
                            {formatQty(item.quantity, item.unitOfMeasure)} x {formatCRC(item.unitPrice)}
                          </span>
                          <span>IVA {item.ivaRate}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-b border-dashed border-slate-300 py-2.5 space-y-1">
                  <div className="flex justify-between">
                    <span>Subtotal Neto</span>
                    <span>{formatCRC(sale.subtotal)}</span>
                  </div>
                  {sale.discountTotal > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Descuentos</span>
                      <span>-{formatCRC(sale.discountTotal)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>IVA Total</span>
                    <span>{formatCRC(sale.taxTotal)}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-sm font-bold">
                    <span>TOTAL CRC</span>
                    <span>{formatCRC(sale.total)}</span>
                  </div>
                </div>

                <div className="border-b border-dashed border-slate-300 py-2.5 space-y-1 text-[11px]">
                  <p className="font-bold uppercase text-[10px] text-slate-500">Formas de pago</p>
                  {sale.payments.map((p) => (
                    <div key={p.id} className="flex justify-between gap-2">
                      <span>
                        {p.methodLabel}
                        {p.receivedCurrency === "USD" ? ` ($${p.receivedAmount})` : ""}
                        {p.reference ? ` · ${p.reference}` : ""}
                      </span>
                      <span>{formatCRC(p.amountCrc)}</span>
                    </div>
                  ))}
                  {sale.changeGiven > 0 && (
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>Vuelto entregado</span>
                      <span>{formatCRC(sale.changeGiven)}</span>
                    </div>
                  )}
                </div>

                <div className="pt-3 text-center text-[10px] text-slate-600 space-y-1">
                  <p>Comprobante Electrónico v4.4 · Resolución DGT</p>
                  {tenant.receiptFooter && (
                    <p className="font-medium text-slate-800">{tenant.receiptFooter}</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600">
                  Esquema oficial Ministerio de Hacienda v4.4 con códigos CABYS y MedioPago.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyXml(activeXml)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copiado" : "Copiar XML"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadXml(activeXml, `${sale.docType}-${sale.consecutive}.xml`)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar .xml</span>
                  </button>
                </div>
              </div>
              <pre className="max-h-[55vh] overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-emerald-300">
                {activeXml}
              </pre>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-5 py-3.5 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("ticket");
              setTimeout(() => window.print(), 100);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir Ticket 80mm</span>
          </button>
        </div>
      </div>
    </div>
  );
}

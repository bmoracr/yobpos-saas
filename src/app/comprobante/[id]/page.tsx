import { notFound } from "next/navigation";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatCRC, formatDateCR, formatQty } from "@/lib/format";
import { getHaciendaStatusDisplay } from "@/lib/constants";
import { PLATFORM_BRAND } from "@/lib/brand";
import { StoreBadge } from "@/components/StoreBadge";
import { PrintReceiptButton } from "@/components/PrintReceiptButton";

export default async function PublicCustomerReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      tenant: {
        select: {
          name: true,
          legalName: true,
          taxId: true,
          phone: true,
          sinpePhone: true,
          address: true,
          brandColor: true,
          logoInitials: true,
          logoUrl: true,
          receiptFooter: true,
        },
      },
      items: {
        orderBy: { id: "asc" },
      },
      payments: {
        orderBy: { id: "asc" },
      },
    },
  });

  if (!sale) {
    notFound();
  }

  const haciendaDisplay = getHaciendaStatusDisplay(sale.haciendaStatus);

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8 sm:py-12">
      <div className="receipt-print-area mx-auto max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-lg">
        {/* Acento de marca del comercio */}
        <div
          className="h-3 w-full"
          style={{ backgroundColor: sale.tenant.brandColor || "#059669" }}
        />

        <div className="p-6 space-y-5">
          {/* Encabezado del comercio */}
          <div className="flex items-start gap-3.5 border-b border-dashed border-slate-200 pb-5">
            <StoreBadge
              name={sale.tenant.name}
              brandColor={sale.tenant.brandColor}
              logoInitials={sale.tenant.logoInitials}
              logoUrl={sale.tenant.logoUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-extrabold text-slate-900">
                {sale.tenant.name}
              </h1>
              <p className="text-xs text-slate-600">{sale.tenant.legalName}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Cédula: {sale.tenant.taxId}
                {sale.tenant.phone ? ` · Tel: ${sale.tenant.phone}` : ""}
              </p>
              {sale.tenant.address && (
                <p className="text-[11px] text-slate-400">{sale.tenant.address}</p>
              )}
            </div>
          </div>

          {/* Estado y tipo de comprobante */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {sale.docType === "FE"
                  ? "Factura Electrónica"
                  : "Tiquete Electrónico"}
              </p>
              <p className="font-mono text-xs font-bold text-slate-900">
                #{sale.consecutive}
              </p>
            </div>

            {sale.status === "REFUNDED" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                <AlertCircle className="h-3.5 w-3.5" />
                Anulado con Nota de Crédito
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {haciendaDisplay.label} · v4.4
              </span>
            )}
          </div>

          {/* Datos generales */}
          <div className="rounded-2xl bg-slate-50 p-3.5 text-xs text-slate-600 space-y-1">
            <div className="flex justify-between gap-2">
              <span>Fecha de emisión:</span>
              <strong className="text-slate-900">{formatDateCR(sale.createdAt)}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span>Cliente:</span>
              <strong className="text-slate-900">{sale.customerName}</strong>
            </div>
            {sale.customerTaxId && (
              <div className="flex justify-between gap-2">
                <span>Identificación:</span>
                <strong className="font-mono text-slate-900">
                  {sale.customerTaxId}
                </strong>
              </div>
            )}
            <div className="pt-1">
              <span className="block text-[10px] uppercase text-slate-400">
                Clave Numérica Hacienda
              </span>
              <span className="break-all font-mono text-[10px] text-slate-600">
                {sale.clave}
              </span>
            </div>
          </div>

          {/* Detalle de productos */}
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Detalle de Compra
            </p>
            <div className="divide-y divide-slate-100 border-y border-slate-200">
              {sale.items.map((item) => (
                <div key={item.id} className="py-2.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="font-semibold text-slate-900">
                      {item.productName}
                      {item.variantLabel ? ` (${item.variantLabel})` : ""}
                    </span>
                    <span className="shrink-0 font-bold text-slate-900">
                      {formatCRC(item.lineTotal)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex justify-between text-[11px] text-slate-500">
                    <span>
                      {formatQty(item.quantity, item.unitOfMeasure)} ×{" "}
                      {formatCRC(item.unitPrice)}
                    </span>
                    <span>
                      CABYS {item.cabysCode} · IVA {item.ivaRate}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Resumen de totales */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal Neto</span>
              <span>{formatCRC(sale.subtotal)}</span>
            </div>
            {sale.discountTotal > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Descuentos</span>
                <span>-{formatCRC(sale.discountTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>IVA Total</span>
              <span>{formatCRC(sale.taxTotal)}</span>
            </div>
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2">
              <span className="text-sm font-bold text-slate-900">TOTAL PAGADO</span>
              <span
                className="text-2xl font-extrabold"
                style={{ color: sale.tenant.brandColor || "#059669" }}
              >
                {formatCRC(sale.total)}
              </span>
            </div>
          </div>

          {/* Formas de pago */}
          <div className="rounded-2xl border border-slate-200 p-3.5 space-y-1.5 text-xs">
            <p className="text-[11px] font-bold uppercase text-slate-500">
              Medios de Pago
            </p>
            {sale.payments.map((p) => (
              <div key={p.id} className="flex justify-between gap-2 text-slate-700">
                <span>
                  {p.methodLabel}
                  {p.receivedCurrency === "USD" ? ` ($${p.receivedAmount})` : ""}
                  {p.reference ? ` · Ref: ${p.reference}` : ""}
                </span>
                <span className="font-semibold text-slate-900">
                  {formatCRC(p.amountCrc)}
                </span>
              </div>
            ))}
            {sale.changeGiven > 0 && (
              <div className="flex justify-between border-t border-slate-100 pt-1.5 font-bold text-emerald-700">
                <span>Vuelto entregado</span>
                <span>{formatCRC(sale.changeGiven)}</span>
              </div>
            )}
          </div>

          {/* Pie de tiquete y acción de impresión */}
          <div className="space-y-3 pt-1 text-center">
            {sale.tenant.receiptFooter && (
              <p className="text-xs font-medium text-slate-700">
                {sale.tenant.receiptFooter}
              </p>
            )}
            <PrintReceiptButton />
            <p className="text-[10px] text-slate-400">
              Comprobante digital emitido con {PLATFORM_BRAND.name}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

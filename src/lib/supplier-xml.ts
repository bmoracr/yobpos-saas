import { round2 } from "@/lib/format";

export interface ParsedSupplierLine {
  lineNumber: number;
  cabysCode: string;
  description: string;
  quantity: number;
  unitOfMeasure: string;
  unitPrice: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
}

export interface ParsedSupplierInvoice {
  clave: string;
  invoiceNumber: string;
  issueDate: string;
  supplierName: string;
  supplierTaxId: string;
  currency: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  items: ParsedSupplierLine[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .trim();
}

function extractTag(xml: string, tagName: string): string {
  const re = new RegExp(`<(?:\\w+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tagName}>`, "i");
  const match = xml.match(re);
  return match ? decodeXmlEntities(match[1]) : "";
}

function extractBlock(xml: string, tagName: string): string {
  const re = new RegExp(`<(?:\\w+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tagName}>`, "i");
  const match = xml.match(re);
  return match ? match[1] : "";
}

function extractAllBlocks(xml: string, tagName: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${tagName}>`, "gi");
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(xml)) !== null) {
    blocks.push(match[1]);
  }
  return blocks;
}

function toNum(val: string, fallback = 0): number {
  const parsed = parseFloat(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseSupplierInvoiceXml(xmlText: string): ParsedSupplierInvoice {
  const trimmed = xmlText.trim();
  if (!trimmed || !trimmed.includes("<")) {
    throw new Error("El archivo no contiene un XML válido de Factura Electrónica.");
  }

  const clave = extractTag(trimmed, "Clave");
  const invoiceNumber = extractTag(trimmed, "NumeroConsecutivo");
  const issueDate = extractTag(trimmed, "FechaEmision") || new Date().toISOString();

  const emisorBlock = extractBlock(trimmed, "Emisor");
  const supplierName =
    extractTag(emisorBlock, "Nombre") || extractTag(emisorBlock, "NombreComercial") || "Proveedor sin nombre";
  const identBlock = extractBlock(emisorBlock, "Identificacion");
  const supplierTaxId = extractTag(identBlock, "Numero").replace(/\D/g, "");

  const resumenBlock = extractBlock(trimmed, "ResumenFactura");
  const codigoMonedaBlock = extractBlock(resumenBlock, "CodigoTipoMoneda");
  const currency = extractTag(codigoMonedaBlock, "CodigoMoneda") || "CRC";

  const detalleBlocks = extractAllBlocks(trimmed, "LineaDetalle");
  const items: ParsedSupplierLine[] = detalleBlocks.map((block, idx) => {
    const lineNumber = Math.max(1, Math.round(toNum(extractTag(block, "NumeroLinea"), idx + 1)));
    const cabysCode =
      extractTag(block, "CodigoCABYS") || extractTag(block, "Codigo") || "";
    const description = extractTag(block, "Detalle") || `Línea ${lineNumber}`;
    const quantity = Math.max(0.001, toNum(extractTag(block, "Cantidad"), 1));
    const unitOfMeasure = extractTag(block, "UnidadMedida") || "Unid";
    const unitPrice = round2(toNum(extractTag(block, "PrecioUnitario"), 0));
    const subtotal = round2(
      toNum(extractTag(block, "SubTotal"), toNum(extractTag(block, "MontoTotal"), quantity * unitPrice))
    );
    const impuestoBlock = extractBlock(block, "Impuesto");
    const taxRate = toNum(extractTag(impuestoBlock, "Tarifa"), 0);
    const taxAmount = round2(toNum(extractTag(impuestoBlock, "Monto"), 0));
    const lineTotal = round2(
      toNum(extractTag(block, "MontoTotalLinea"), subtotal + taxAmount)
    );

    return {
      lineNumber,
      cabysCode: cabysCode.replace(/\D/g, "").slice(0, 13),
      description,
      quantity,
      unitOfMeasure,
      unitPrice,
      subtotal,
      taxRate,
      taxAmount,
      lineTotal,
    };
  });

  const sumSubtotal = round2(items.reduce((s, i) => s + i.subtotal, 0));
  const sumTax = round2(items.reduce((s, i) => s + i.taxAmount, 0));
  const sumTotal = round2(items.reduce((s, i) => s + i.lineTotal, 0));

  const subtotal = round2(toNum(extractTag(resumenBlock, "TotalVentaNeta"), sumSubtotal));
  const taxTotal = round2(toNum(extractTag(resumenBlock, "TotalImpuesto"), sumTax));
  const total = round2(toNum(extractTag(resumenBlock, "TotalComprobante"), sumTotal || subtotal + taxTotal));

  if (!supplierName && items.length === 0) {
    throw new Error("No se pudieron leer datos del emisor ni líneas de detalle en el XML.");
  }

  return {
    clave,
    invoiceNumber,
    issueDate,
    supplierName,
    supplierTaxId,
    currency,
    subtotal,
    taxTotal,
    total,
    items,
  };
}

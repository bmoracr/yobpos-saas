import { round2 } from "./format";
import { getTariffCodeForIvaRate } from "./constants";

export interface CalculatedLineAmounts {
  lineTotal: number;
  netAmount: number;
  taxAmount: number;
}

/**
 * Calcula montos de línea partiendo de precio unitario PVP (IVA incluido)
 * garantizando que netAmount + taxAmount === lineTotal sin desfase de redondeo.
 */
export function calculateLineAmounts(
  unitPricePvp: number,
  quantity: number,
  discountAmount: number,
  ivaRate: number
): CalculatedLineAmounts {
  const gross = round2(unitPricePvp * quantity);
  const safeDiscount = Math.max(0, Math.min(round2(discountAmount), gross));
  const lineTotal = round2(gross - safeDiscount);
  const divisor = 1 + ivaRate / 100;
  const netAmount = divisor > 0 ? round2(lineTotal / divisor) : lineTotal;
  const taxAmount = round2(lineTotal - netAmount);
  return { lineTotal, netAmount, taxAmount };
}

/**
 * Consecutivo oficial Hacienda CR de 20 dígitos:
 * 3 dígitos sucursal + 5 dígitos terminal + 2 dígitos tipo doc (01 FE, 03 NC, 04 TE) + 10 dígitos secuencia
 */
export function generateConsecutive(
  branchCode: string,
  terminalCode: string,
  docTypeCode: "01" | "03" | "04",
  sequenceNumber: number
): string {
  const branch = branchCode.replace(/\D/g, "").padStart(3, "0").slice(-3);
  const terminal = terminalCode.replace(/\D/g, "").padStart(5, "0").slice(-5);
  const seq = String(Math.max(1, Math.floor(sequenceNumber))).padStart(10, "0").slice(-10);
  return `${branch}${terminal}${docTypeCode}${seq}`;
}

/**
 * Clave numérica oficial Hacienda CR de 50 dígitos:
 * 506 (3) + DDMMYY (6) + Cédula 12 dígitos (12) + Consecutivo (20) + Situación "1" Normal (1) + Código seguridad (8)
 */
export function generateClaveCR(
  taxId: string,
  consecutive: string,
  date: Date = new Date()
): string {
  const crDateStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Costa_Rica",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(date); // DD/MM/YY
  const [dd, mm, yy] = crDateStr.split("/");
  const cleanTaxId = taxId.replace(/\D/g, "").padStart(12, "0").slice(-12);
  const cleanConsecutive = consecutive.replace(/\D/g, "").padStart(20, "0").slice(-20);
  const securityCode = String(Math.floor(10000000 + Math.random() * 89999999));
  return `506${dd}${mm}${yy}${cleanTaxId}${cleanConsecutive}1${securityCode}`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function formatIsoCostaRica(date: Date): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Costa_Rica",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
  return `${parts.replace(" ", "T")}-06:00`;
}

export interface HaciendaXmlLineInput {
  lineNumber: number;
  cabysCode: string;
  productName: string;
  unitOfMeasure: string;
  quantity: number;
  unitPricePvp: number;
  discount: number;
  ivaRate: number;
  ivaTariffCode?: string;
  netAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface HaciendaXmlPaymentInput {
  methodCode: string;
  amountCrc: number;
}

export interface BuildHaciendaXmlParams {
  docKind: "TE" | "FE" | "NC";
  clave: string;
  consecutive: string;
  issueDate?: Date;
  issuer: {
    legalName: string;
    commercialName: string;
    idType: string;
    taxId: string;
    economicActivity: string;
    email: string;
    phone?: string;
    province?: string;
    canton?: string;
    district?: string;
    address?: string;
  };
  receiver?: {
    name?: string;
    idType?: string;
    taxId?: string;
    email?: string;
    activityCode?: string;
  };
  items: HaciendaXmlLineInput[];
  payments: HaciendaXmlPaymentInput[];
  subtotalNet: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  referenceDoc?: {
    docTypeCode: string;
    clave: string;
    issueDate: Date;
    reason: string;
  };
}

export function buildHaciendaXmlV44(params: BuildHaciendaXmlParams): string {
  const issueDate = params.issueDate ?? new Date();
  const fechaEmision = formatIsoCostaRica(issueDate);

  const rootTag =
    params.docKind === "FE"
      ? "FacturaElectronica"
      : params.docKind === "NC"
        ? "NotaCreditoElectronica"
        : "TiqueteElectronico";

  const namespace =
    params.docKind === "FE"
      ? "https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica"
      : params.docKind === "NC"
        ? "https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/notaCreditoElectronica"
        : "https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/tiqueteElectronico";

  const cleanIssuerTaxId = params.issuer.taxId.replace(/\D/g, "") || "3101000000";

  const receptorXml =
    params.receiver && params.receiver.taxId
      ? `  <Receptor>
    <Nombre>${escapeXml(params.receiver.name || "Cliente")}</Nombre>
    <Identificacion>
      <Tipo>${escapeXml(params.receiver.idType || "01")}</Tipo>
      <Numero>${escapeXml(params.receiver.taxId.replace(/\D/g, ""))}</Numero>
    </Identificacion>
    ${params.receiver.activityCode ? `<ActividadEconomica>${escapeXml(params.receiver.activityCode)}</ActividadEconomica>` : ""}
    ${params.receiver.email ? `<CorreoElectronico>${escapeXml(params.receiver.email)}</CorreoElectronico>` : ""}
  </Receptor>\n`
      : "";

  const paymentNodes = params.payments
    .map(
      (p) => `  <MedioPago>
    <TipoMedioPago>${escapeXml(p.methodCode)}</TipoMedioPago>
    <TotalMedioPago>${round2(p.amountCrc).toFixed(2)}</TotalMedioPago>
  </MedioPago>`
    )
    .join("\n");

  const detailLines = params.items
    .map((item) => {
      const tariffCode = item.ivaTariffCode || getTariffCodeForIvaRate(item.ivaRate);
      const divisor = 1 + item.ivaRate / 100;
      const netUnitPrice = divisor > 0 ? round2(item.unitPricePvp / divisor) : item.unitPricePvp;
      const montoTotal = round2(netUnitPrice * item.quantity);
      const netDiscount = divisor > 0 ? round2(item.discount / divisor) : item.discount;
      return `    <LineaDetalle>
      <NumeroLinea>${item.lineNumber}</NumeroLinea>
      <CodigoCABYS>${escapeXml(item.cabysCode)}</CodigoCABYS>
      <Cantidad>${item.quantity}</Cantidad>
      <UnidadMedida>${escapeXml(item.unitOfMeasure)}</UnidadMedida>
      <Detalle>${escapeXml(item.productName)}</Detalle>
      <PrecioUnitario>${netUnitPrice.toFixed(2)}</PrecioUnitario>
      <MontoTotal>${montoTotal.toFixed(2)}</MontoTotal>
      ${
        netDiscount > 0
          ? `<Descuento>
        <MontoDescuento>${netDiscount.toFixed(2)}</MontoDescuento>
        <CodigoDescuento>07</CodigoDescuento>
        <NaturalezaDescuento>Descuento comercial en caja</NaturalezaDescuento>
      </Descuento>`
          : ""
      }
      <SubTotal>${round2(item.netAmount).toFixed(2)}</SubTotal>
      <Impuesto>
        <Codigo>01</Codigo>
        <CodigoTarifa>${escapeXml(tariffCode)}</CodigoTarifa>
        <Tarifa>${item.ivaRate.toFixed(2)}</Tarifa>
        <Monto>${round2(item.taxAmount).toFixed(2)}</Monto>
      </Impuesto>
      <ImpuestoNeto>${round2(item.taxAmount).toFixed(2)}</ImpuestoNeto>
      <MontoTotalLinea>${round2(item.lineTotal).toFixed(2)}</MontoTotalLinea>
    </LineaDetalle>`;
    })
    .join("\n");

  const referenceXml = params.referenceDoc
    ? `  <InformacionReferencia>
    <TipoDoc>${escapeXml(params.referenceDoc.docTypeCode)}</TipoDoc>
    <Numero>${escapeXml(params.referenceDoc.clave)}</Numero>
    <FechaEmision>${formatIsoCostaRica(params.referenceDoc.issueDate)}</FechaEmision>
    <Codigo>01</Codigo>
    <Razon>${escapeXml(params.referenceDoc.reason)}</Razon>
  </InformacionReferencia>\n`
    : "";

  const netDiscountTotal = round2(
    Math.max(0, params.items.reduce((acc, i) => acc + i.netAmount, 0) - params.subtotalNet)
  );

  return `<?xml version="1.0" encoding="utf-8"?>
<${rootTag} xmlns="${namespace}">
  <Clave>${escapeXml(params.clave)}</Clave>
  <ProveedorSistemas>3101999999</ProveedorSistemas>
  <CodigoActividadEmisor>${escapeXml(params.issuer.economicActivity || "471101")}</CodigoActividadEmisor>
  <NumeroConsecutivo>${escapeXml(params.consecutive)}</NumeroConsecutivo>
  <FechaEmision>${fechaEmision}</FechaEmision>
  <Emisor>
    <Nombre>${escapeXml(params.issuer.legalName)}</Nombre>
    <Identificacion>
      <Tipo>${escapeXml(params.issuer.idType || "02")}</Tipo>
      <Numero>${escapeXml(cleanIssuerTaxId)}</Numero>
    </Identificacion>
    <NombreComercial>${escapeXml(params.issuer.commercialName)}</NombreComercial>
    <Ubicacion>
      <Provincia>1</Provincia>
      <Canton>01</Canton>
      <Distrito>01</Distrito>
      <OtrasSenas>${escapeXml(params.issuer.address || "Costa Rica")}</OtrasSenas>
    </Ubicacion>
    <CorreoElectronico>${escapeXml(params.issuer.email)}</CorreoElectronico>
  </Emisor>
${receptorXml}  <CondicionVenta>01</CondicionVenta>
${paymentNodes}
  <DetalleServicio>
${detailLines}
  </DetalleServicio>
  <ResumenFactura>
    <CodigoTipoMoneda>
      <CodigoMoneda>CRC</CodigoMoneda>
      <TipoCambio>1.00000</TipoCambio>
    </CodigoTipoMoneda>
    <TotalMercanciasGravadas>${round2(params.subtotalNet).toFixed(2)}</TotalMercanciasGravadas>
    <TotalVenta>${round2(params.subtotalNet).toFixed(2)}</TotalVenta>
    <TotalDescuentos>${netDiscountTotal.toFixed(2)}</TotalDescuentos>
    <TotalVentaNeta>${round2(params.subtotalNet).toFixed(2)}</TotalVentaNeta>
    <TotalImpuesto>${round2(params.taxTotal).toFixed(2)}</TotalImpuesto>
    <TotalComprobante>${round2(params.total).toFixed(2)}</TotalComprobante>
  </ResumenFactura>
${referenceXml}</${rootTag}>`;
}

export interface IvaRateOption {
  rate: 0 | 1 | 2 | 4 | 8 | 13;
  tariffCode: "01" | "02" | "03" | "04" | "07" | "08";
  label: string;
  shortLabel: string;
}

export const IVA_RATES_CR: IvaRateOption[] = [
  { rate: 1, tariffCode: "02", label: "1% Canasta Básica Tributaria", shortLabel: "1% Canasta" },
  { rate: 13, tariffCode: "08", label: "13% Tarifa General IVA", shortLabel: "13% IVA" },
  { rate: 0, tariffCode: "01", label: "0% Exento / Tarifa Cero", shortLabel: "0% Exento" },
  { rate: 2, tariffCode: "03", label: "2% Tarifa Reducida (Medicamentos)", shortLabel: "2% Reduc." },
  { rate: 4, tariffCode: "04", label: "4% Servicios de Salud / Boletos", shortLabel: "4% Salud" },
  { rate: 8, tariffCode: "07", label: "8% Tarifa Reducida", shortLabel: "8% Reduc." },
];

export function getTariffCodeForIvaRate(rate: number): string {
  const match = IVA_RATES_CR.find((item) => item.rate === rate);
  return match ? match.tariffCode : "08";
}

export interface PaymentMethodOption {
  code: "01" | "02" | "04" | "06" | "99";
  label: string;
  description: string;
}

export const PAYMENT_METHODS_CR: PaymentMethodOption[] = [
  { code: "01", label: "Efectivo", description: "Colones o dólares con vuelto en ₡" },
  { code: "06", label: "SINPE Móvil", description: "Código oficial Hacienda v4.4" },
  { code: "02", label: "Tarjeta", description: "Datáfono débito o crédito" },
  { code: "04", label: "Transferencia", description: "Depósito o transferencia bancaria" },
  { code: "99", label: "Otros", description: "Otro medio de pago autorizado" },
];

export function getPaymentMethodLabel(code: string): string {
  return PAYMENT_METHODS_CR.find((m) => m.code === code)?.label ?? "Otros";
}

export const ID_TYPES_CR = [
  { code: "01", label: "01 - Cédula Física" },
  { code: "02", label: "02 - Cédula Jurídica" },
  { code: "03", label: "03 - DIMEX" },
  { code: "04", label: "04 - NITE" },
] as const;

export const BUSINESS_TYPES_CR = [
  { code: "PULPERIA", label: "Pulpería / Minisúper" },
  { code: "ABARROTES", label: "Tienda de Abarrotes" },
  { code: "ROPA", label: "Tienda de Ropa / Boutique" },
  { code: "GENERAL", label: "Comercio Minorista General" },
] as const;

export const UNITS_OF_MEASURE_CR = [
  { code: "Unid", label: "Unidad (Unid)", allowDecimalDefault: false },
  { code: "kg", label: "Kilogramo (kg)", allowDecimalDefault: true },
  { code: "g", label: "Gramo (g)", allowDecimalDefault: true },
  { code: "L", label: "Litro (L)", allowDecimalDefault: true },
] as const;

export interface SaasPlanConfig {
  code: "EMPRENDEDOR" | "PROFESIONAL" | "EMPRESARIAL";
  name: string;
  tagline: string;
  monthlyPriceCrc: number;
  annualPriceCrc: number; // 2 meses gratis (10 meses)
  maxUsers: number;
  maxProducts: number;
  maxRegisters: string;
  highlight?: boolean;
  features: string[];
}

export const SAAS_PLANS: SaasPlanConfig[] = [
  {
    code: "EMPRENDEDOR",
    name: "Plan Emprendedor",
    tagline: "Ideal para pulperías y tiendas pequeñas que inician",
    monthlyPriceCrc: 12000,
    annualPriceCrc: 120000,
    maxUsers: 2,
    maxProducts: 500,
    maxRegisters: "1 caja activa",
    features: [
      "Hasta 2 usuarios + 1 acceso Contador gratis",
      "Comprobantes ilimitados · ₡0 instalación",
      "Tiquete y Factura Electrónica Hacienda v4.4",
      "Pagos en Efectivo, Tarjeta y SINPE Móvil mensual",
      "Corte de caja diario y modo sin internet en caja",
    ],
  },
  {
    code: "PROFESIONAL",
    name: "Plan Profesional",
    tagline: "Para abarrotes de alto flujo y boutiques con variantes",
    monthlyPriceCrc: 22000,
    annualPriceCrc: 220000,
    maxUsers: 6,
    maxProducts: 5000,
    maxRegisters: "Múltiples cajas",
    highlight: true,
    features: [
      "Hasta 6 usuarios + Contador gratis + Fiado y Apartados",
      "Recepción XML de proveedores y crédito fiscal D-104",
      "Pago mixto (₡/$), Notas de Crédito parciales y Reportes P&L",
      "Variantes, granel (kg/g) y etiquetas de código de barras",
      "Vista Cliente, WhatsApp y pasarelas Tilopay/OnvoPay",
    ],
  },
  {
    code: "EMPRESARIAL",
    name: "Plan Empresarial",
    tagline: "Para comercios consolidados y multi-sucursal",
    monthlyPriceCrc: 38000,
    annualPriceCrc: 380000,
    maxUsers: 20,
    maxProducts: 100000,
    maxRegisters: "Cajas ilimitadas",
    features: [
      "Hasta 20 usuarios y múltiples sucursales/terminales",
      "Auditoría antifraude por usuario con alertas de anomalías",
      "Exportación ejecutiva en CSV de ventas, finanzas e IVA",
      "Hasta 100,000 productos y múltiples cajas simultáneas",
      "Soporte prioritario para configuración ATV Hacienda",
    ],
  },
];

export function getSaasPlan(code: string): SaasPlanConfig {
  return SAAS_PLANS.find((p) => p.code === code) ?? SAAS_PLANS[0];
}

export const PAYMENT_PROVIDERS_SAAS = [
  {
    code: "TILOPAY" as const,
    name: "Tilopay (Tarjeta Recurrente CR)",
    description: "Débito automático mensual o anual en colones o dólares con tarjetas Visa, Mastercard y AMEX emitidas en Costa Rica.",
  },
  {
    code: "ONVOPAY" as const,
    name: "OnvoPay (Tarjeta y Credix)",
    description: "Pasarela moderna para SaaS en Centroamérica con tokenización de tarjetas, webhooks y soporte local.",
  },
  {
    code: "SINPE_MANUAL" as const,
    name: "SINPE Móvil (Mensual o Anual CR)",
    description: "Paga mes a mes sin tarjeta o anual con 2 meses gratis enviando tu comprobante SINPE directo.",
  },
];

export function getHaciendaModeLabel(mode: string): string {
  if (mode === "PRODUCTION") return "Hacienda Activa v4.4";
  if (mode === "SANDBOX") return "Pruebas ATV";
  return "Facturación Interna";
}

export function getHaciendaStatusDisplay(status: string): {
  label: string;
  tone: "emerald" | "amber" | "red";
} {
  if (status === "ACCEPTED") {
    return { label: "Aceptado Hacienda", tone: "emerald" };
  }
  if (status === "PENDING") {
    return { label: "En validación", tone: "amber" };
  }
  if (status === "REJECTED") {
    return { label: "Rechazado", tone: "red" };
  }
  return { label: "Emitido", tone: "emerald" };
}

export type PlanCode = "EMPRENDEDOR" | "PROFESIONAL" | "EMPRESARIAL";

export const PLAN_RANK: Record<PlanCode, number> = {
  EMPRENDEDOR: 1,
  PROFESIONAL: 2,
  EMPRESARIAL: 3,
};

export type FeatureKey =
  | "MIXED_MULTI_CURRENCY"
  | "CUSTOMER_EXPERIENCE"
  | "CREDIT_NOTES"
  | "CREDIT_LAYAWAY"
  | "SUPPLIER_XML_IMPORT"
  | "PRODUCT_VARIANTS_BULK"
  | "PAYMENT_GATEWAYS"
  | "FINANCIAL_REPORTS"
  | "FRAUD_AUDIT"
  | "MULTI_BRANCH"
  | "REPORTS_EXPORT";

export interface PlanFeatureConfig {
  key: FeatureKey;
  label: string;
  requiredPlan: PlanCode;
  requiredPlanName: string;
  shortBadge: "Pro" | "Empresarial";
  priceText: string;
  title: string;
  description: string;
  benefits: string[];
}

export const PLAN_FEATURES: Record<FeatureKey, PlanFeatureConfig> = {
  MIXED_MULTI_CURRENCY: {
    key: "MIXED_MULTI_CURRENCY",
    label: "Pago Mixto y Multi-Moneda (₡ / $)",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Cobra en Colones, Dólares y Pago Mixto",
    description:
      "Acepta múltiples métodos en un mismo tiquete (por ejemplo, parte en SINPE y parte en efectivo o dólares con cálculo automático de vuelto).",
    benefits: [
      "Pagos combinados (Efectivo + SINPE + Tarjeta) sin dividir ventas",
      "Cobro directo en Dólares ($) con tipo de cambio y vuelto en Colones",
      "Desglose exacto por método en tu cierre de caja diario",
    ],
  },
  CUSTOMER_EXPERIENCE: {
    key: "CUSTOMER_EXPERIENCE",
    label: "Vista Cliente y Envío por WhatsApp",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Eleva la Experiencia en Mostrador",
    description:
      "Muestra el detalle de cobro y vuelto en tiempo real a tu cliente y envía el tiquete digital directo a su WhatsApp en un clic.",
    benefits: [
      "Pantalla dedicada Vista Cliente para segunda pantalla o tablet",
      "Envío instantáneo de comprobantes digitales por WhatsApp",
      "Menor gasto en papel térmico y mejor imagen comercial",
    ],
  },
  CREDIT_NOTES: {
    key: "CREDIT_NOTES",
    label: "Notas de Crédito Totales y Parciales v4.4",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Devoluciones Totales o Parciales Ante Hacienda",
    description:
      "Emite Notas de Crédito electrónicas v4.4 por tiquete completo o solo por artículos específicos, reintegrando al instante el stock devuelto.",
    benefits: [
      "Devolución parcial por artículo y cantidad exacta o anulación total",
      "Reintegro automático del stock devuelto a producto o variante",
      "Registro detallado en reportes de ventas y bitácora de control",
    ],
  },
  PRODUCT_VARIANTS_BULK: {
    key: "PRODUCT_VARIANTS_BULK",
    label: "Variantes (Talla/Color) y Venta a Granel",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Controla Tallas, Colores y Productos por Peso",
    description:
      "Ideal para boutiques que manejan tallas/colores por SKU y abarrotes que venden frutas, carnes o granos por kilogramo o gramo.",
    benefits: [
      "Variantes por talla y color con SKU y stock independiente",
      "Cantidades decimales exactas para venta a granel (kg, g, l)",
      "Hasta 5,000 productos activos en tu catálogo",
    ],
  },
  PAYMENT_GATEWAYS: {
    key: "PAYMENT_GATEWAYS",
    label: "Pasarelas Tilopay y OnvoPay",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Conecta Pasarelas de Cobro en Línea",
    description:
      "Integra tus credenciales propias de Tilopay u OnvoPay para procesar tarjetas, datáfonos virtuales y enlaces de pago desde YOB.POS.",
    benefits: [
      "Configuración autogestionada sin intervención técnica",
      "Soporte nativo para comercios y bancos de Costa Rica",
      "SINPE Móvil siempre incluido en todos los planes",
    ],
  },
  FINANCIAL_REPORTS: {
    key: "FINANCIAL_REPORTS",
    label: "Reportes Financieros (Ganancias/Pérdidas e IVA D-104)",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Balance de Ganancias, Pérdidas e IVA Mensual",
    description:
      "Visualiza la utilidad real de tu comercio (ventas netas menos costo, devoluciones y mermas) junto con el resumen mensual de IVA listo para D-104.",
    benefits: [
      "Estado de Ganancias y Pérdidas (P&L) con margen bruto real",
      "Desglose mensual de IVA Costa Rica (0% a 13%) para tu contador",
      "Rendimiento por empleado y detalle de mermas con versión imprimible",
    ],
  },
  FRAUD_AUDIT: {
    key: "FRAUD_AUDIT",
    label: "Auditoría Antifraude y Alertas por Usuario",
    requiredPlan: "EMPRESARIAL",
    requiredPlanName: "Plan Empresarial",
    shortBadge: "Empresarial",
    priceText: "₡38,000/mes",
    title: "Protege Tu Negocio con Auditoría Minuciosa Antifraude",
    description:
      "Rastrea en bitácora cada cambio de precio, ajuste o merma de stock, devolución, descuento, retiro de efectivo y faltante de caja por usuario.",
    benefits: [
      "Registro antes/después por empleado, fecha exacta y severidad",
      "Detección automática de anomalías y faltantes acumulados",
      "Descarga ejecutiva en CSV para auditorías externas o contables",
    ],
  },
  CREDIT_LAYAWAY: {
    key: "CREDIT_LAYAWAY",
    label: "Fiado, Cuentas por Cobrar y Apartados",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Deja Atrás el Cuaderno de Fiado y Gestiona Apartados",
    description:
      "Controla cuentas por cobrar por cliente con límite de crédito, apartados con abonos parciales y recordatorios de pago listos por WhatsApp.",
    benefits: [
      "Fiado con límite de crédito por cliente (ideal para pulperías)",
      "Apartados con abonos y fecha de vencimiento (ideal para boutiques)",
      "Recordatorios de cobro en 1 clic por WhatsApp con tu SINPE Móvil",
    ],
  },
  SUPPLIER_XML_IMPORT: {
    key: "SUPPLIER_XML_IMPORT",
    label: "Recepción de Compras XML de Proveedores",
    requiredPlan: "PROFESIONAL",
    requiredPlanName: "Plan Profesional",
    shortBadge: "Pro",
    priceText: "₡22,000/mes",
    title: "Acepta Facturas XML y Actualiza Inventario Automáticamente",
    description:
      "Sube los XML de tus distribuidores (v4.3/v4.4), registra la aceptación para Hacienda y suma existencias, costos e IVA crédito fiscal al instante.",
    benefits: [
      "Lectura automática de proveedor, clave, líneas CABYS e IVA",
      "Actualización de stock y costos en 1 clic al aceptar la compra",
      "Crédito fiscal IVA reflejado automáticamente en tu reporte D-104",
    ],
  },
  MULTI_BRANCH: {
    key: "MULTI_BRANCH",
    label: "Multi-Sucursal y Múltiples Cajas",
    requiredPlan: "EMPRESARIAL",
    requiredPlanName: "Plan Empresarial",
    shortBadge: "Empresarial",
    priceText: "₡38,000/mes",
    title: "Escala a Varias Sucursales y Cajas Simultáneas",
    description:
      "Personaliza códigos de sucursal y punto de venta (terminal) independientes para emitir consecutivos oficiales separados por local.",
    benefits: [
      "Códigos de sucursal y terminal personalizados para Hacienda v4.4",
      "Hasta 20 usuarios con permisos granulares por caja",
      "Soporte prioritario para configuración ATV y múltiples locales",
    ],
  },
  REPORTS_EXPORT: {
    key: "REPORTS_EXPORT",
    label: "Exportación de Ventas y Reportes CSV",
    requiredPlan: "EMPRESARIAL",
    requiredPlanName: "Plan Empresarial",
    shortBadge: "Empresarial",
    priceText: "₡38,000/mes",
    title: "Descarga Tus Ventas Listas para Contabilidad",
    description:
      "Exporta todo el historial de comprobantes, desglose de IVA e ingresos en formato CSV compatible con Excel y declaraciones fiscales.",
    benefits: [
      "Descarga directa en CSV compatible con Excel y contadores",
      "Incluye consecutivo, estado Hacienda, subtotal, IVA y método de pago",
      "Auditoría rápida para cierres mensuales y D-104",
    ],
  },
};

export function normalizePlanCode(planCode?: string | null): PlanCode {
  if (planCode === "PROFESIONAL" || planCode === "EMPRESARIAL") {
    return planCode;
  }
  return "EMPRENDEDOR";
}

export function hasPlanFeature(
  planCode: string | null | undefined,
  feature: FeatureKey,
  userRole?: string | null
): boolean {
  if (userRole === "SUPER_ADMIN") {
    return true;
  }
  const currentRank = PLAN_RANK[normalizePlanCode(planCode)];
  const requiredRank = PLAN_RANK[PLAN_FEATURES[feature].requiredPlan];
  return currentRank >= requiredRank;
}

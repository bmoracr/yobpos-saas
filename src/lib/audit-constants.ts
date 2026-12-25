export type AuditAction =
  | "PRICE_CHANGE"
  | "PRODUCT_DELETED"
  | "STOCK_ADJUST"
  | "STOCK_LOSS"
  | "CREDIT_NOTE_FULL"
  | "CREDIT_NOTE_PARTIAL"
  | "CASH_MOVEMENT"
  | "CASH_CLOSE"
  | "SALE_DISCOUNT"
  | "USER_CREATED"
  | "USER_UPDATED"
  | "SETTINGS_UPDATED"
  | "CREDIT_ACCOUNT_CREATED"
  | "CREDIT_PAYMENT"
  | "PURCHASE_RECORDED"
  | "PIN_SWITCH";

export type AuditSeverity = "INFO" | "WARN" | "ALERT";

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  PRICE_CHANGE: "Cambio de precio / costo",
  PRODUCT_DELETED: "Eliminación de producto",
  STOCK_ADJUST: "Ajuste / ingreso de inventario",
  STOCK_LOSS: "Salida por merma / daño",
  CREDIT_NOTE_FULL: "Nota de Crédito total",
  CREDIT_NOTE_PARTIAL: "Devolución parcial (NC)",
  CASH_MOVEMENT: "Movimiento manual de caja",
  CASH_CLOSE: "Cierre de turno / corte",
  SALE_DISCOUNT: "Descuento aplicado en caja",
  USER_CREATED: "Creación de usuario",
  USER_UPDATED: "Cambio de rol o estado",
  SETTINGS_UPDATED: "Cambio en configuración",
  CREDIT_ACCOUNT_CREATED: "Nuevo fiado / apartado",
  CREDIT_PAYMENT: "Abono a fiado / apartado",
  PURCHASE_RECORDED: "Compra XML registrada",
  PIN_SWITCH: "Cambio rápido por PIN",
};

export type AppRole =
  | "SUPER_ADMIN"
  | "OWNER"
  | "MANAGER"
  | "INVENTORY"
  | "CASHIER"
  | "ACCOUNTANT";

export type AssignableRole = "MANAGER" | "INVENTORY" | "CASHIER" | "ACCOUNTANT";

export type Permission =
  | "POS_OPERATE"
  | "CASH_REGISTER_OPERATE"
  | "CASH_REGISTER_OPEN"
  | "CASH_REGISTER_CLOSE"
  | "CASH_CUTS_VIEW"
  | "SALES_VIEW"
  | "CREDIT_NOTES_ISSUE"
  | "SALES_EXPORT_CSV"
  | "CUSTOMERS_OPERATE"
  | "CREDIT_ADMIN"
  | "PURCHASES_VIEW"
  | "PURCHASES_MANAGE"
  | "DASHBOARD_VIEW"
  | "REPORTS_VIEW"
  | "AUDIT_VIEW"
  | "PRODUCTS_MANAGE"
  | "STOCK_REPLENISH"
  | "USERS_MANAGE"
  | "SETTINGS_MANAGE"
  | "INTEGRATIONS_MANAGE"
  | "SUBSCRIPTION_MANAGE"
  | "SUBSCRIPTION_VIEW"
  | "SUBSCRIPTION_CHANGE_PLAN"
  | "BILLING_VIEW"
  | "BILLING_METHODS_MANAGE"
  | "BILLING_REQUEST_PAYMENT";

export interface RoleMeta {
  role: AppRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  defaultPath: string;
}

export const ROLE_META: Record<AppRole, RoleMeta> = {
  SUPER_ADMIN: {
    role: "SUPER_ADMIN",
    label: "Super Admin",
    shortLabel: "Super Admin",
    description: "Control total de plataforma SaaS y analítica comercial.",
    badgeClass: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30",
    defaultPath: "/admin",
  },
  OWNER: {
    role: "OWNER",
    label: "Dueño del Negocio",
    shortLabel: "Dueño",
    description:
      "Acceso completo: caja, métricas, inventario, equipo, integraciones Hacienda, pasarelas y suscripción.",
    badgeClass: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30",
    defaultPath: "/app/pos",
  },
  MANAGER: {
    role: "MANAGER",
    label: "Supervisor",
    shortLabel: "Supervisor",
    description:
      "Supervisión operativa: apertura y cierre de cajas, cortes históricos, auditoría, crédito de clientes, devoluciones, productos y equipo.",
    badgeClass: "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30",
    defaultPath: "/app/dashboard",
  },
  INVENTORY: {
    role: "INVENTORY",
    label: "Encargado de Inventario",
    shortLabel: "Inventario",
    description:
      "Mantenimiento de catálogo, categorías, costos, alertas y reabastecimiento de stock (sin acceso a caja).",
    badgeClass: "bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/30",
    defaultPath: "/app/productos",
  },
  CASHIER: {
    role: "CASHIER",
    label: "Cajero",
    shortLabel: "Cajero",
    description:
      "Operación de mostrador: Caja POS, movimientos operativos, cierre de su turno, cobro de abonos a clientes y consulta de ventas (sin apertura de caja ni historial de cortes).",
    badgeClass: "bg-slate-700 text-slate-200 ring-1 ring-slate-600",
    defaultPath: "/app/pos",
  },
  ACCOUNTANT: {
    role: "ACCOUNTANT",
    label: "Contador",
    shortLabel: "Contador",
    description:
      "Acceso gratuito de solo lectura fiscal: Reportes P&L e IVA (D-104), comprobantes XML de ventas y compras.",
    badgeClass: "bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/30",
    defaultPath: "/app/reportes",
  },
};

export const ROLE_PERMISSIONS: Record<AppRole, Permission[]> = {
  SUPER_ADMIN: [
    "POS_OPERATE",
    "CASH_REGISTER_OPERATE",
    "CASH_REGISTER_OPEN",
    "CASH_REGISTER_CLOSE",
    "CASH_CUTS_VIEW",
    "SALES_VIEW",
    "CREDIT_NOTES_ISSUE",
    "SALES_EXPORT_CSV",
    "CUSTOMERS_OPERATE",
    "CREDIT_ADMIN",
    "PURCHASES_VIEW",
    "PURCHASES_MANAGE",
    "DASHBOARD_VIEW",
    "REPORTS_VIEW",
    "AUDIT_VIEW",
    "PRODUCTS_MANAGE",
    "STOCK_REPLENISH",
    "USERS_MANAGE",
    "SETTINGS_MANAGE",
    "INTEGRATIONS_MANAGE",
    "SUBSCRIPTION_MANAGE",
    "SUBSCRIPTION_VIEW",
    "SUBSCRIPTION_CHANGE_PLAN",
    "BILLING_VIEW",
    "BILLING_METHODS_MANAGE",
    "BILLING_REQUEST_PAYMENT",
  ],
  OWNER: [
    "POS_OPERATE",
    "CASH_REGISTER_OPERATE",
    "CASH_REGISTER_OPEN",
    "CASH_REGISTER_CLOSE",
    "CASH_CUTS_VIEW",
    "SALES_VIEW",
    "CREDIT_NOTES_ISSUE",
    "SALES_EXPORT_CSV",
    "CUSTOMERS_OPERATE",
    "CREDIT_ADMIN",
    "PURCHASES_VIEW",
    "PURCHASES_MANAGE",
    "DASHBOARD_VIEW",
    "REPORTS_VIEW",
    "AUDIT_VIEW",
    "PRODUCTS_MANAGE",
    "STOCK_REPLENISH",
    "USERS_MANAGE",
    "SETTINGS_MANAGE",
    "INTEGRATIONS_MANAGE",
    "SUBSCRIPTION_MANAGE",
    "SUBSCRIPTION_VIEW",
    "SUBSCRIPTION_CHANGE_PLAN",
    "BILLING_VIEW",
    "BILLING_METHODS_MANAGE",
    "BILLING_REQUEST_PAYMENT",
  ],
  MANAGER: [
    "POS_OPERATE",
    "CASH_REGISTER_OPERATE",
    "CASH_REGISTER_OPEN",
    "CASH_REGISTER_CLOSE",
    "CASH_CUTS_VIEW",
    "SALES_VIEW",
    "CREDIT_NOTES_ISSUE",
    "SALES_EXPORT_CSV",
    "CUSTOMERS_OPERATE",
    "CREDIT_ADMIN",
    "PURCHASES_VIEW",
    "PURCHASES_MANAGE",
    "DASHBOARD_VIEW",
    "REPORTS_VIEW",
    "AUDIT_VIEW",
    "PRODUCTS_MANAGE",
    "STOCK_REPLENISH",
    "USERS_MANAGE",
  ],
  INVENTORY: ["PRODUCTS_MANAGE", "STOCK_REPLENISH", "PURCHASES_VIEW", "PURCHASES_MANAGE"],
  CASHIER: [
    "POS_OPERATE",
    "CASH_REGISTER_OPERATE",
    "CASH_REGISTER_CLOSE",
    "SALES_VIEW",
    "CUSTOMERS_OPERATE",
  ],
  ACCOUNTANT: [
    "SALES_VIEW",
    "SALES_EXPORT_CSV",
    "REPORTS_VIEW",
    "PURCHASES_VIEW",
    "SUBSCRIPTION_VIEW",
    "BILLING_VIEW",
  ],
};

export function normalizeRole(role?: string | null): AppRole {
  if (
    role === "SUPER_ADMIN" ||
    role === "OWNER" ||
    role === "MANAGER" ||
    role === "INVENTORY" ||
    role === "CASHIER" ||
    role === "ACCOUNTANT"
  ) {
    return role;
  }
  return "CASHIER";
}

export function canRole(
  role: string | null | undefined,
  permission: Permission
): boolean {
  const normalized = normalizeRole(role);
  return ROLE_PERMISSIONS[normalized].includes(permission);
}

export function getRoleMeta(role: string | null | undefined): RoleMeta {
  return ROLE_META[normalizeRole(role)];
}

export function getRoleLabel(role: string | null | undefined): string {
  return getRoleMeta(role).label;
}

export function getDefaultRouteForRole(role: string | null | undefined): string {
  return getRoleMeta(role).defaultPath;
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function canAccessRoute(
  role: string | null | undefined,
  pathname: string
): boolean {
  const normalized = normalizeRole(role);

  if (matchesPrefix(pathname, "/admin")) {
    return normalized === "SUPER_ADMIN";
  }
  if (matchesPrefix(pathname, "/app/pos")) {
    return canRole(normalized, "POS_OPERATE");
  }
  if (matchesPrefix(pathname, "/app/caja")) {
    return canRole(normalized, "CASH_REGISTER_OPERATE");
  }
  if (matchesPrefix(pathname, "/app/cortes")) {
    return canRole(normalized, "CASH_CUTS_VIEW");
  }
  if (matchesPrefix(pathname, "/app/ventas")) {
    return canRole(normalized, "SALES_VIEW");
  }
  if (matchesPrefix(pathname, "/app/clientes")) {
    return canRole(normalized, "CUSTOMERS_OPERATE");
  }
  if (matchesPrefix(pathname, "/app/compras")) {
    return canRole(normalized, "PURCHASES_VIEW");
  }
  if (matchesPrefix(pathname, "/app/dashboard")) {
    return canRole(normalized, "DASHBOARD_VIEW");
  }
  if (matchesPrefix(pathname, "/app/reportes")) {
    return canRole(normalized, "REPORTS_VIEW");
  }
  if (matchesPrefix(pathname, "/app/auditoria")) {
    return canRole(normalized, "AUDIT_VIEW");
  }
  if (matchesPrefix(pathname, "/app/productos")) {
    return canRole(normalized, "PRODUCTS_MANAGE");
  }
  if (matchesPrefix(pathname, "/app/integraciones")) {
    return canRole(normalized, "INTEGRATIONS_MANAGE");
  }
  if (matchesPrefix(pathname, "/app/suscripcion")) {
    return (
      canRole(normalized, "SUBSCRIPTION_VIEW") ||
      canRole(normalized, "SUBSCRIPTION_MANAGE")
    );
  }
  if (matchesPrefix(pathname, "/app/pagos")) {
    return (
      canRole(normalized, "BILLING_VIEW") ||
      canRole(normalized, "SUBSCRIPTION_MANAGE")
    );
  }
  if (matchesPrefix(pathname, "/app/configuracion")) {
    return (
      canRole(normalized, "SETTINGS_MANAGE") ||
      canRole(normalized, "USERS_MANAGE")
    );
  }
  return true;
}

export function getRouteRequiredRoleHint(pathname: string): string {
  if (matchesPrefix(pathname, "/app/integraciones")) {
    return "Integraciones de Hacienda v4.4 y pasarelas está reservado exclusivamente para el Dueño del Negocio.";
  }
  if (matchesPrefix(pathname, "/app/suscripcion")) {
    return "La administración del plan y suscripción de YOB.POS está reservada para el Dueño del Negocio (solo lectura para Contador).";
  }
  if (matchesPrefix(pathname, "/app/pagos")) {
    return "El módulo de Pagos y Facturación está reservado para el Dueño del Negocio (consulta para Contador).";
  }
  if (matchesPrefix(pathname, "/app/configuracion")) {
    return "Esta sección está disponible solo para el Dueño del Negocio o el Supervisor (gestión de equipo).";
  }
  if (matchesPrefix(pathname, "/app/dashboard")) {
    return "El Dashboard de métricas y rendimiento está habilitado para Dueño del Negocio y Supervisor.";
  }
  if (matchesPrefix(pathname, "/app/reportes")) {
    return "Los Reportes Financieros (P&L e IVA D-104) están disponibles para el Dueño del Negocio y Supervisor.";
  }
  if (matchesPrefix(pathname, "/app/auditoria")) {
    return "La Auditoría Antifraude y revisión de movimientos está reservada para el Dueño del Negocio y Supervisor.";
  }
  if (matchesPrefix(pathname, "/app/cortes")) {
    return "El módulo administrativo de Cortes de Caja e historial cerrado es exclusivo de Supervisor y Dueño del Negocio.";
  }
  if (matchesPrefix(pathname, "/app/productos")) {
    return "El mantenimiento de productos y reabastecimiento está habilitado para Dueño, Supervisor y Encargado de Inventario.";
  }
  if (matchesPrefix(pathname, "/app/pos") || matchesPrefix(pathname, "/app/caja")) {
    return "La operación de Caja POS y Caja Operativa está asignada a Cajero, Supervisor y Dueño del Negocio.";
  }
  if (matchesPrefix(pathname, "/app/ventas")) {
    return "El historial de ventas está disponible para Cajero, Supervisor, Contador y Dueño del Negocio.";
  }
  if (matchesPrefix(pathname, "/app/clientes")) {
    return "El directorio de clientes, fiado y apartados está disponible para Dueño, Supervisor y Cajero.";
  }
  if (matchesPrefix(pathname, "/app/compras")) {
    return "La recepción y consulta de compras XML está disponible para Dueño, Supervisor, Inventario y Contador.";
  }
  return "No tienes permisos asignados para acceder a esta sección.";
}

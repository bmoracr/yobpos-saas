export type PlatformRole =
  | "PLATFORM_OWNER"
  | "GENERAL_ADMIN"
  | "FINANCE_ADMIN"
  | "TECH_SUPPORT"
  | "AUDITOR";

export type PlatformPermission =
  | "PLATFORM_DASHBOARD_VIEW"
  | "TENANTS_VIEW"
  | "TENANTS_MANAGE"
  | "TENANTS_LIFECYCLE"
  | "FINANCE_VIEW"
  | "FINANCE_MANAGE"
  | "FINANCE_ADJUSTMENTS"
  | "PLANS_VIEW"
  | "PLANS_MANAGE"
  | "SUPPORT_READ"
  | "SUPPORT_WRITE"
  | "DATABASE_VIEW"
  | "DATABASE_BACKUP"
  | "DATABASE_DESTRUCTIVE"
  | "MONITORING_VIEW"
  | "AUDIT_GLOBAL_VIEW"
  | "ADMINS_MANAGE"
  | "PLATFORM_SETTINGS_MANAGE";

export interface PlatformRoleMeta {
  role: PlatformRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}

export const PLATFORM_ROLES: PlatformRole[] = [
  "PLATFORM_OWNER",
  "GENERAL_ADMIN",
  "FINANCE_ADMIN",
  "TECH_SUPPORT",
  "AUDITOR",
];

export const PLATFORM_ROLE_META: Record<PlatformRole, PlatformRoleMeta> = {
  PLATFORM_OWNER: {
    role: "PLATFORM_OWNER",
    label: "Propietario de Plataforma",
    shortLabel: "Propietario",
    description:
      "Máximo nivel de autorización: control total sobre comercios, finanzas, soporte, bases de datos, administradores y configuración global.",
    badgeClass: "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40",
  },
  GENERAL_ADMIN: {
    role: "GENERAL_ADMIN",
    label: "Administrador General",
    shortLabel: "Admin General",
    description:
      "Gestión integral de comercios, finanzas, planes, soporte y respaldos (sin gestión de administradores ni borrados destructivos).",
    badgeClass: "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40",
  },
  FINANCE_ADMIN: {
    role: "FINANCE_ADMIN",
    label: "Administrador Financiero",
    shortLabel: "Finanzas",
    description:
      "Supervisión de pagos, comprobantes, suscripciones, planes, vencimientos y auditoría financiera.",
    badgeClass: "bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40",
  },
  TECH_SUPPORT: {
    role: "TECH_SUPPORT",
    label: "Soporte Técnico",
    shortLabel: "Soporte",
    description:
      "Asistencia a comercios mediante modo soporte, respaldos preventivos y monitoreo técnico del sistema.",
    badgeClass: "bg-violet-500/20 text-violet-300 ring-1 ring-violet-400/40",
  },
  AUDITOR: {
    role: "AUDITOR",
    label: "Auditor",
    shortLabel: "Auditor",
    description:
      "Acceso estrictamente de solo lectura a comercios, finanzas, monitoreo y bitácora global de auditoría.",
    badgeClass: "bg-slate-600/40 text-slate-200 ring-1 ring-slate-400/30",
  },
};

export const PLATFORM_ROLE_PERMISSIONS: Record<PlatformRole, PlatformPermission[]> = {
  PLATFORM_OWNER: [
    "PLATFORM_DASHBOARD_VIEW",
    "TENANTS_VIEW",
    "TENANTS_MANAGE",
    "TENANTS_LIFECYCLE",
    "FINANCE_VIEW",
    "FINANCE_MANAGE",
    "FINANCE_ADJUSTMENTS",
    "PLANS_VIEW",
    "PLANS_MANAGE",
    "SUPPORT_READ",
    "SUPPORT_WRITE",
    "DATABASE_VIEW",
    "DATABASE_BACKUP",
    "DATABASE_DESTRUCTIVE",
    "MONITORING_VIEW",
    "AUDIT_GLOBAL_VIEW",
    "ADMINS_MANAGE",
    "PLATFORM_SETTINGS_MANAGE",
  ],
  GENERAL_ADMIN: [
    "PLATFORM_DASHBOARD_VIEW",
    "TENANTS_VIEW",
    "TENANTS_MANAGE",
    "TENANTS_LIFECYCLE",
    "FINANCE_VIEW",
    "FINANCE_MANAGE",
    "FINANCE_ADJUSTMENTS",
    "PLANS_VIEW",
    "PLANS_MANAGE",
    "SUPPORT_READ",
    "SUPPORT_WRITE",
    "DATABASE_VIEW",
    "DATABASE_BACKUP",
    "MONITORING_VIEW",
    "AUDIT_GLOBAL_VIEW",
    "PLATFORM_SETTINGS_MANAGE",
  ],
  FINANCE_ADMIN: [
    "PLATFORM_DASHBOARD_VIEW",
    "TENANTS_VIEW",
    "FINANCE_VIEW",
    "FINANCE_MANAGE",
    "FINANCE_ADJUSTMENTS",
    "PLANS_VIEW",
    "PLANS_MANAGE",
    "AUDIT_GLOBAL_VIEW",
  ],
  TECH_SUPPORT: [
    "PLATFORM_DASHBOARD_VIEW",
    "TENANTS_VIEW",
    "SUPPORT_READ",
    "SUPPORT_WRITE",
    "DATABASE_VIEW",
    "DATABASE_BACKUP",
    "MONITORING_VIEW",
    "AUDIT_GLOBAL_VIEW",
  ],
  AUDITOR: [
    "PLATFORM_DASHBOARD_VIEW",
    "TENANTS_VIEW",
    "FINANCE_VIEW",
    "PLANS_VIEW",
    "DATABASE_VIEW",
    "MONITORING_VIEW",
    "AUDIT_GLOBAL_VIEW",
  ],
};

export function normalizePlatformRole(value?: string | null): PlatformRole | null {
  if (
    value === "PLATFORM_OWNER" ||
    value === "GENERAL_ADMIN" ||
    value === "FINANCE_ADMIN" ||
    value === "TECH_SUPPORT" ||
    value === "AUDITOR"
  ) {
    return value;
  }
  return null;
}

export function resolvePlatformRole(user: {
  role?: string | null;
  platformRole?: string | null;
}): PlatformRole | null {
  const explicit = normalizePlatformRole(user.platformRole);
  if (explicit) return explicit;
  if (user.role === "SUPER_ADMIN") return "PLATFORM_OWNER";
  return null;
}

export function isPlatformAdmin(user: {
  role?: string | null;
  platformRole?: string | null;
}): boolean {
  return resolvePlatformRole(user) !== null;
}

export function canPlatformRole(
  platformRole: PlatformRole | null | undefined,
  permission: PlatformPermission
): boolean {
  if (!platformRole) return false;
  return PLATFORM_ROLE_PERMISSIONS[platformRole].includes(permission);
}

export const BLOCKED_TENANT_OPERATIONAL_STATUSES = [
  "SUSPENDED",
  "DISABLED",
  "ARCHIVED",
  "PENDING",
] as const;

export function isTenantOperationallyBlocked(status?: string | null): boolean {
  if (!status) return false;
  return (BLOCKED_TENANT_OPERATIONAL_STATUSES as readonly string[]).includes(status);
}

export type TenantDisplayStatus =
  | "PENDING"
  | "ACTIVE"
  | "TRIAL"
  | "PENDING_PAYMENT"
  | "SUSPENDED"
  | "OVERDUE"
  | "CANCELLED"
  | "ARCHIVED";

export const TENANT_OPERATIONAL_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Pendiente",
    className: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
  },
  ACTIVE: {
    label: "Activo",
    className: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200",
  },
  TRIAL: {
    label: "En prueba",
    className: "bg-sky-100 text-sky-800 ring-1 ring-sky-200",
  },
  SUSPENDED: {
    label: "Suspendido",
    className: "bg-red-100 text-red-800 ring-1 ring-red-200",
  },
  DISABLED: {
    label: "Desactivado temp.",
    className: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  },
  ARCHIVED: {
    label: "Archivado",
    className: "bg-slate-200 text-slate-700 ring-1 ring-slate-300",
  },
};

export const SUBSCRIPTION_FINANCIAL_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  UP_TO_DATE: {
    label: "Al día",
    className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
  },
  TRIAL: {
    label: "En prueba",
    className: "bg-sky-50 text-sky-700 ring-1 ring-sky-200",
  },
  PENDING_PAYMENT: {
    label: "Pago pendiente",
    className: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
  },
  GRACE_PERIOD: {
    label: "En gracia",
    className: "bg-orange-50 text-orange-800 ring-1 ring-orange-200",
  },
  OVERDUE: {
    label: "Vencido",
    className: "bg-red-50 text-red-700 ring-1 ring-red-200",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "bg-slate-100 text-slate-700 ring-1 ring-slate-300",
  },
};

export function deriveDisplayStatus(
  operationalStatus: string,
  financialStatus: string
): TenantDisplayStatus {
  if (operationalStatus === "ARCHIVED") return "ARCHIVED";
  if (operationalStatus === "SUSPENDED" || operationalStatus === "DISABLED") return "SUSPENDED";
  if (operationalStatus === "PENDING") return "PENDING";
  if (financialStatus === "CANCELLED") return "CANCELLED";
  if (financialStatus === "OVERDUE") return "OVERDUE";
  if (financialStatus === "PENDING_PAYMENT" || financialStatus === "GRACE_PERIOD") {
    return "PENDING_PAYMENT";
  }
  if (operationalStatus === "TRIAL" || financialStatus === "TRIAL") return "TRIAL";
  return "ACTIVE";
}

export function getBlockedLoginMessage(
  operationalStatus: string,
  suspendedReason?: string
): string {
  const reasonSuffix = suspendedReason ? ` Motivo: ${suspendedReason}` : "";
  switch (operationalStatus) {
    case "SUSPENDED":
      return `Este comercio se encuentra suspendido temporalmente.${reasonSuffix} Contacte a soporte de YOB.POS.`;
    case "DISABLED":
      return `Este comercio se encuentra desactivado temporalmente.${reasonSuffix} Contacte a soporte de YOB.POS.`;
    case "ARCHIVED":
      return "Este comercio ha sido archivado y no admite inicio de sesión.";
    case "PENDING":
      return "Este comercio está pendiente de habilitación por la administración de YOB.POS.";
    default:
      return "El acceso a este comercio no está disponible en este momento.";
  }
}

export const PLATFORM_AUDIT_ACTION_LABELS: Record<string, string> = {
  TENANT_CREATED: "Creación de comercio",
  TENANT_UPDATED: "Actualización de comercio",
  TENANT_ENABLED: "Habilitación de comercio",
  TENANT_ACTIVATED: "Activación de comercio",
  TENANT_SUSPENDED: "Suspensión de comercio",
  TENANT_REACTIVATED: "Reactivación de comercio",
  TENANT_DISABLED_TEMP: "Desactivación temporal",
  TENANT_ARCHIVED: "Archivado de comercio",
  SUBSCRIPTION_CANCELLED: "Cancelación de suscripción",
  SUBSCRIPTION_PLAN_CHANGED: "Cambio de plan",
  SUBSCRIPTION_EXPIRATION_UPDATED: "Modificación de vencimiento",
  SUBSCRIPTION_GRACE_GRANTED: "Período de gracia concedido",
  PAYMENT_RECORDED: "Registro de pago",
  PAYMENT_APPROVED: "Aprobación de comprobante",
  PAYMENT_REJECTED: "Rechazo de comprobante",
  PLAN_CREATED: "Creación de plan",
  PLAN_UPDATED: "Edición de plan",
  PLAN_ARCHIVED: "Archivado de plan",
  SUPPORT_SESSION_STARTED: "Inicio de modo soporte",
  SUPPORT_SESSION_ENDED: "Cierre de modo soporte",
  BACKUP_CREATED: "Respaldo creado",
  BACKUP_RESTORED: "Respaldo restaurado",
  BACKUP_VERIFIED: "Verificación de respaldo",
  TENANT_RESET: "Restablecimiento de comercio",
  PLATFORM_SETTING_UPDATED: "Cambio de configuración global",
  PLATFORM_ADMIN_UPDATED: "Cambio de rol administrativo",
};

import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { SAAS_PLANS } from "@/lib/constants";

export type PlatformAuditSeverity = "INFO" | "WARN" | "CRITICAL";
export type PlatformAuditResult = "SUCCESS" | "DENIED" | "FAILED";

export interface RecordPlatformAuditInput {
  actorUserId?: string | null;
  actorName?: string;
  actorRole?: string;
  action: string;
  module?: string;
  targetTenantId?: string | null;
  targetTenantName?: string;
  entityType: string;
  entityId?: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  result?: PlatformAuditResult;
  severity?: PlatformAuditSeverity;
  ipAddress?: string;
}

export function generateOperationId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `OP-${y}${m}${d}-${rand}`;
}

export async function recordPlatformAudit(
  input: RecordPlatformAuditInput
): Promise<string> {
  const operationId = generateOperationId();
  try {
    await prisma.platformAuditLog.create({
      data: {
        operationId,
        actorUserId: input.actorUserId || null,
        actorName: input.actorName || "",
        actorRole: input.actorRole || "",
        action: input.action,
        module: input.module || "platform",
        targetTenantId: input.targetTenantId || null,
        targetTenantName: input.targetTenantName || "",
        entityType: input.entityType,
        entityId: input.entityId || "",
        summary: input.summary.slice(0, 500),
        beforeJson: input.before !== undefined ? JSON.stringify(input.before) : "",
        afterJson: input.after !== undefined ? JSON.stringify(input.after) : "",
        result: input.result || "SUCCESS",
        severity: input.severity || "INFO",
        ipAddress: (input.ipAddress || "").slice(0, 100),
      },
    });
  } catch (err) {
    console.error("[YOB.POS PlatformAuditLog Error]", err);
  }
  return operationId;
}

export async function ensurePlatformDefaults(): Promise<void> {
  // Singleton de configuración global
  await prisma.platformSetting.upsert({
    where: { id: "global" },
    update: {},
    create: {
      id: "global",
      defaultGraceDays: 5,
      defaultTrialDays: 14,
      autoSuspendOverdue: true,
      maintenanceEnabled: false,
      maintenanceMessage: "",
      globalFeaturesJson: "{}",
      securityPolicyJson: JSON.stringify({
        supportSessionMaxMinutes: 60,
        requireReasonForSupport: true,
        requireStepUpForDestructive: true,
      }),
      backupPolicyJson: JSON.stringify({
        autoBackupEnabled: false,
        frequency: "WEEKLY",
        retentionCount: 10,
      }),
      platformVersion: "2.0.0",
      updatedByName: "Sistema",
    },
  });

  // Planes base idempotentes sincronizados con SAAS_PLANS
  const defaultFeaturesByPlan: Record<string, string[]> = {
    EMPRENDEDOR: [],
    PROFESIONAL: [
      "MIXED_MULTI_CURRENCY",
      "CUSTOMER_EXPERIENCE",
      "CREDIT_NOTES",
      "CREDIT_LAYAWAY",
      "SUPPLIER_XML_IMPORT",
      "PRODUCT_VARIANTS_BULK",
      "PAYMENT_GATEWAYS",
      "FINANCIAL_REPORTS",
    ],
    EMPRESARIAL: [
      "MIXED_MULTI_CURRENCY",
      "CUSTOMER_EXPERIENCE",
      "CREDIT_NOTES",
      "CREDIT_LAYAWAY",
      "SUPPLIER_XML_IMPORT",
      "PRODUCT_VARIANTS_BULK",
      "PAYMENT_GATEWAYS",
      "FINANCIAL_REPORTS",
      "FRAUD_AUDIT",
      "MULTI_BRANCH",
      "REPORTS_EXPORT",
    ],
  };

  for (let i = 0; i < SAAS_PLANS.length; i++) {
    const plan = SAAS_PLANS[i];
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {},
      create: {
        code: plan.code,
        name: plan.name,
        tagline: plan.tagline,
        monthlyPriceCrc: plan.monthlyPriceCrc,
        annualPriceCrc: plan.annualPriceCrc,
        maxUsers: plan.maxUsers,
        maxProducts: plan.maxProducts,
        maxBranches: plan.code === "EMPRESARIAL" ? 10 : plan.code === "PROFESIONAL" ? 3 : 1,
        maxStorageMb: plan.code === "EMPRESARIAL" ? 2048 : plan.code === "PROFESIONAL" ? 512 : 100,
        trialDays: 14,
        graceDays: 5,
        promoLabel: "",
        promoDiscountPct: 0,
        featuresJson: JSON.stringify(defaultFeaturesByPlan[plan.code] || []),
        isHighlight: Boolean(plan.highlight),
        isActive: true,
        isArchived: false,
        sortOrder: i,
      },
    });
  }
}

export { PLATFORM_AUDIT_ACTION_LABELS } from "@/lib/platform-rbac";

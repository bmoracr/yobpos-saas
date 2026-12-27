import { prisma } from "@/lib/prisma";
import {
  hasPlanFeature,
  PLAN_FEATURES,
  type FeatureKey,
} from "@/lib/features";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getEffectiveFeatureState(params: {
  tenantId: string;
  planCode: string | null | undefined;
  feature: FeatureKey;
  userRole?: string | null;
}): Promise<{ enabled: boolean; reason: string }> {
  if (params.userRole === "SUPER_ADMIN") {
    return { enabled: true, reason: "platform_admin" };
  }

  const [tenant, setting, plan] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: params.tenantId },
      select: { featureOverridesJson: true },
    }),
    prisma.platformSetting.findUnique({
      where: { id: "global" },
      select: { globalFeaturesJson: true },
    }),
    params.planCode
      ? prisma.subscriptionPlan.findUnique({
          where: { code: params.planCode },
          select: { featuresJson: true },
        })
      : Promise.resolve(null),
  ]);

  // 1. Override específico del comercio
  const overrides = safeParseJson<Record<string, boolean>>(
    tenant?.featureOverridesJson,
    {}
  );
  if (typeof overrides[params.feature] === "boolean") {
    return {
      enabled: overrides[params.feature],
      reason: overrides[params.feature] ? "tenant_override_on" : "tenant_override_off",
    };
  }

  // 2. Flag global desactivado
  const globalFlags = safeParseJson<Record<string, boolean>>(
    setting?.globalFeaturesJson,
    {}
  );
  if (globalFlags[params.feature] === false) {
    return { enabled: false, reason: "global_disabled" };
  }

  // 3. Plan dinámico en BD
  if (plan?.featuresJson) {
    const planFeatures = safeParseJson<string[]>(plan.featuresJson, []);
    if (Array.isArray(planFeatures)) {
      return {
        enabled: planFeatures.includes(params.feature),
        reason: planFeatures.includes(params.feature) ? "plan_db_on" : "plan_db_off",
      };
    }
  }

  // 4. Fallback seguro estático
  const fallback = hasPlanFeature(params.planCode, params.feature, params.userRole);
  return {
    enabled: fallback,
    reason: fallback ? "plan_static_on" : "plan_static_off",
  };
}

export function getAllFeatureDefinitions() {
  return Object.values(PLAN_FEATURES);
}

import { NextResponse } from "next/server";
import type { ActiveSession } from "@/lib/auth";
import { FeatureKey, PLAN_FEATURES, hasPlanFeature } from "@/lib/features";
import { getEffectiveFeatureState } from "@/lib/platform-plans";

export function assertPlanFeature(
  session: Pick<ActiveSession, "role" | "subscription">,
  feature: FeatureKey
): NextResponse | null {
  if (hasPlanFeature(session.subscription?.planCode, feature, session.role)) {
    return null;
  }

  const def = PLAN_FEATURES[feature];
  return NextResponse.json(
    {
      error: `${def.label} requiere el ${def.requiredPlanName} (${def.priceText}).`,
      code: "PLAN_UPGRADE_REQUIRED",
      requiredPlan: def.requiredPlan,
      requiredPlanName: def.requiredPlanName,
      feature,
      featureLabel: def.label,
    },
    { status: 403 }
  );
}

export async function assertPlanFeatureDynamic(
  session: Pick<ActiveSession, "tenantId" | "role" | "subscription">,
  feature: FeatureKey
): Promise<NextResponse | null> {
  const result = await getEffectiveFeatureState({
    tenantId: session.tenantId,
    planCode: session.subscription?.planCode,
    feature,
    userRole: session.role,
  });
  if (result.enabled) return null;

  const def = PLAN_FEATURES[feature];
  const isDisabledGlobally = result.reason === "global_disabled";
  return NextResponse.json(
    {
      error: isDisabledGlobally
        ? `${def.label} está temporalmente deshabilitado por la administración de la plataforma.`
        : `${def.label} requiere el ${def.requiredPlanName} (${def.priceText}).`,
      code: isDisabledGlobally ? "FEATURE_DISABLED_GLOBALLY" : "PLAN_UPGRADE_REQUIRED",
      requiredPlan: def.requiredPlan,
      requiredPlanName: def.requiredPlanName,
      feature,
      featureLabel: def.label,
    },
    { status: 403 }
  );
}

import { NextResponse } from "next/server";
import type { ActiveSession } from "@/lib/auth";
import { FeatureKey, PLAN_FEATURES, hasPlanFeature } from "@/lib/features";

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

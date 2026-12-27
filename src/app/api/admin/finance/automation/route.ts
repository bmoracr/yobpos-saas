import { NextResponse } from "next/server";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { runBillingLifecycleAutomation } from "@/lib/billing-service";

export async function POST() {
  try {
    const session = await requirePlatformSession("FINANCE_MANAGE");
    const result = await runBillingLifecycleAutomation({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      homeTenantId: session.homeTenantId,
    });
    return NextResponse.json(result);
  } catch (error) {
    return apiErrorResponse(error);
  }
}

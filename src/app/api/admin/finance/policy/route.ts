import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";

const policySchema = z.object({
  monthlyDays: z.number().int().min(28).max(31),
  annualDays: z.number().int().min(360).max(366),
  taxRatePct: z.number().min(0).max(30),
  allowEarlyRenewal: z.boolean(),
  earlyRenewalWindowDays: z.number().int().min(0).max(30),
  downgradePolicy: z.enum(["END_OF_PERIOD", "IMMEDIATE"]),
  reminderDays: z.array(z.number().int().min(0).max(60)).min(1),
  creditExpiryDays: z.number().int().min(30).max(1825),
  allowCreditOnUpgrade: z.boolean(),
  allowCreditOnRenewal: z.boolean(),
  graceDays: z.number().int().min(0).max(60).optional(),
  autoSuspendOverdue: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  try {
    const session = await requirePlatformSession("FINANCE_MANAGE");
    const body = await request.json();
    const parsed = policySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Política inválida." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updated = await prisma.platformSetting.upsert({
      where: { id: "global" },
      update: {
        billingPolicyJson: JSON.stringify(d),
        ...(d.graceDays !== undefined ? { defaultGraceDays: d.graceDays } : {}),
        ...(d.autoSuspendOverdue !== undefined
          ? { autoSuspendOverdue: d.autoSuspendOverdue }
          : {}),
        updatedByName: session.name,
      },
      create: {
        id: "global",
        billingPolicyJson: JSON.stringify(d),
        defaultGraceDays: d.graceDays ?? 5,
        autoSuspendOverdue: d.autoSuspendOverdue ?? true,
        updatedByName: session.name,
      },
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: "PLATFORM_SETTING_UPDATED",
      module: "finance",
      entityType: "PlatformSetting",
      entityId: "global",
      summary: `Política comercial/prorrateo actualizada (mensual=${d.monthlyDays}d, anual=${d.annualDays}d, IVA=${d.taxRatePct}%, downgrade=${d.downgradePolicy}).`,
      after: d,
      severity: "INFO",
    });

    return NextResponse.json({ operationId, policy: d, setting: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

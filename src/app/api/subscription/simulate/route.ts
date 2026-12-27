import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import {
  calculateProration,
  calculateRenewalQuote,
  type BillingCycle,
} from "@/lib/billing-engine";
import { getBillingPolicy } from "@/lib/billing-service";
import { getSaasPlan } from "@/lib/constants";

const simulateSchema = z.object({
  mode: z.enum(["PLAN_CHANGE", "RENEWAL"]).default("PLAN_CHANGE"),
  targetPlanCode: z.string().trim().min(2).max(40),
  targetBillingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  applyAvailableCredit: z.boolean().optional().default(true),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["OWNER", "ACCOUNTANT"]);
    const body = await request.json();
    const parsed = simulateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const sub = session.subscription;
    if (!sub) {
      return NextResponse.json(
        { error: "No existe suscripción activa para simular." },
        { status: 404 }
      );
    }

    const [policy, curPlanDb, targetPlanDb] = await Promise.all([
      getBillingPolicy(),
      prisma.subscriptionPlan.findUnique({ where: { code: sub.planCode } }),
      prisma.subscriptionPlan.findUnique({
        where: { code: parsed.data.targetPlanCode },
      }),
    ]);

    const curFallback = getSaasPlan(sub.planCode);
    const tgtFallback = getSaasPlan(parsed.data.targetPlanCode);

    const parseFeats = (raw?: string | null): string[] => {
      if (!raw) return [];
      try {
        return JSON.parse(raw) as string[];
      } catch {
        return [];
      }
    };

    if (parsed.data.mode === "RENEWAL") {
      const renewal = calculateRenewalQuote({
        planCode: targetPlanDb?.code || tgtFallback.code,
        planName: targetPlanDb?.name || tgtFallback.name,
        monthlyPriceCrc: targetPlanDb?.monthlyPriceCrc ?? tgtFallback.monthlyPriceCrc,
        annualPriceCrc: targetPlanDb?.annualPriceCrc ?? tgtFallback.annualPriceCrc,
        billingCycle: parsed.data.targetBillingCycle,
        discountPct: targetPlanDb?.promoDiscountPct ?? 0,
        availableCreditCrc: sub.creditBalanceCrc,
        applyAvailableCredit: parsed.data.applyAvailableCredit,
        currentPeriodEnd: sub.currentPeriodEnd,
        policy,
      });
      return NextResponse.json({ mode: "RENEWAL", simulation: renewal });
    }

    const simulation = calculateProration({
      currentPlanCode: sub.planCode,
      currentPlanName: curPlanDb?.name || curFallback.name,
      currentPriceCrc: sub.priceCrc,
      currentBillingCycle: (sub.billingCycle as BillingCycle) || "MONTHLY",
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      currentFeatures: parseFeats(curPlanDb?.featuresJson),
      targetPlanCode: targetPlanDb?.code || tgtFallback.code,
      targetPlanName: targetPlanDb?.name || tgtFallback.name,
      targetMonthlyPriceCrc: targetPlanDb?.monthlyPriceCrc ?? tgtFallback.monthlyPriceCrc,
      targetAnnualPriceCrc: targetPlanDb?.annualPriceCrc ?? tgtFallback.annualPriceCrc,
      targetBillingCycle: parsed.data.targetBillingCycle,
      targetDiscountPct: targetPlanDb?.promoDiscountPct ?? 0,
      targetFeatures: parseFeats(targetPlanDb?.featuresJson),
      availableCreditCrc: sub.creditBalanceCrc,
      applyAvailableCredit: parsed.data.applyAvailableCredit,
      policy,
      isTrial: sub.financialStatus === "TRIAL",
    });

    return NextResponse.json({ mode: "PLAN_CHANGE", simulation });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { ensurePlatformDefaults } from "@/lib/platform-audit";
import { evaluateSubscriptionRules } from "@/lib/billing-engine";
import {
  BillingError,
  getBillingPolicy,
  submitBillingPaymentRequest,
} from "@/lib/billing-service";

const legacyPatchSchema = z.object({
  planCode: z.string().trim().min(2).max(40),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]),
  paymentProvider: z.enum(["TILOPAY", "ONVOPAY", "SINPE_MANUAL"]),
  sinpeReference: z.string().trim().max(120).optional().default(""),
  receiptNote: z.string().trim().max(300).optional().default(""),
  preferenceOnly: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "ACCOUNTANT"]);
    await ensurePlatformDefaults();

    const [
      policy,
      activeUsers,
      activeProducts,
      plans,
      activeMethods,
      pendingReq,
      recentHistory,
    ] = await Promise.all([
      getBillingPolicy(),
      prisma.user.count({
        where: {
          tenantId: session.tenantId,
          isActive: true,
          role: { not: "ACCOUNTANT" },
        },
      }),
      prisma.product.count({
        where: { tenantId: session.tenantId, isActive: true },
      }),
      prisma.subscriptionPlan.findMany({
        where: { isArchived: false, isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.tenantPaymentMethod.findMany({
        where: { tenantId: session.tenantId, isActive: true },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      }),
      prisma.billingPaymentRequest.findFirst({
        where: {
          tenantId: session.tenantId,
          status: { in: ["PENDING", "IN_REVIEW"] },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.planChangeHistory.findMany({
        where: { tenantId: session.tenantId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    const sub = session.subscription;
    const rules = sub
      ? evaluateSubscriptionRules({
          operationalStatus: session.tenant.operationalStatus,
          financialStatus: sub.financialStatus,
          currentPeriodEnd: sub.currentPeriodEnd,
          gracePeriodEndsAt: sub.gracePeriodEndsAt,
          priceCrc: sub.priceCrc,
          pendingPlanCode: sub.pendingPlanCode,
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          hasActivePaymentMethod: activeMethods.length > 0,
          hasPendingPaymentRequest: Boolean(pendingReq),
          policy,
        })
      : null;

    return NextResponse.json({
      subscription: sub,
      rules,
      usage: {
        users: activeUsers,
        products: activeProducts,
        branches: session.tenant.branchesCount,
      },
      policy: {
        monthlyDays: policy.monthlyDays,
        annualDays: policy.annualDays,
        taxRatePct: policy.taxRatePct,
        allowEarlyRenewal: policy.allowEarlyRenewal,
        earlyRenewalWindowDays: policy.earlyRenewalWindowDays,
        downgradePolicy: policy.downgradePolicy,
        graceDays: policy.graceDays,
      },
      defaultPaymentMethod: activeMethods[0] || null,
      pendingRequest: pendingReq,
      planHistory: recentHistory,
      canEdit:
        session.role === "SUPER_ADMIN" ||
        canRole(session.role, "SUBSCRIPTION_CHANGE_PLAN"),
      plans: plans.map((p) => ({
        ...p,
        features: (() => {
          try {
            return JSON.parse(p.featuresJson) as string[];
          } catch {
            return [];
          }
        })(),
      })),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["OWNER"]);
    const body = await request.json();
    const parsed = legacyPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    if (parsed.data.preferenceOnly) {
      const subscription = await prisma.subscription.update({
        where: { tenantId: session.tenantId },
        data: {
          paymentProvider: parsed.data.paymentProvider,
          billingCycle: parsed.data.billingCycle,
        },
      });
      return NextResponse.json({ subscription, pendingVerification: false });
    }

    // Delegar al servicio seguro de solicitudes (nunca auto-confirmar)
    const result = await submitBillingPaymentRequest({
      tenantId: session.tenantId,
      userId: session.userId,
      idempotencyKey: `LEG-${session.tenantId}-${crypto.randomUUID()}`,
      requestType: "RENEWAL",
      planCode: parsed.data.planCode,
      billingCycle: parsed.data.billingCycle,
      reference: parsed.data.sinpeReference,
      receiptNote: parsed.data.receiptNote,
      applyAvailableCredit: false,
    });

    return NextResponse.json({
      subscription: session.subscription,
      request: result.request,
      pendingVerification: true,
      message:
        "Solicitud registrada en verificación. Puedes dar seguimiento en Pagos y Facturación.",
    });
  } catch (error) {
    if (error instanceof BillingError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }
    return apiErrorResponse(error);
  }
}

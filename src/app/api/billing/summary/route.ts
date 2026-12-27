import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requireSession } from "@/lib/auth";
import { canRole } from "@/lib/rbac";
import { round2 } from "@/lib/format";
import { evaluateSubscriptionRules } from "@/lib/billing-engine";
import { getBillingPolicy } from "@/lib/billing-service";

export async function GET() {
  try {
    const session = await requireSession(["OWNER", "ACCOUNTANT"]);
    const tenantId = session.tenantId;

    const [
      policy,
      methods,
      payments,
      requests,
      creditLedger,
      notifications,
    ] = await Promise.all([
      getBillingPolicy(),
      prisma.tenantPaymentMethod.findMany({
        where: { tenantId },
        orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      }),
      prisma.subscriptionPayment.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.billingPaymentRequest.findMany({
        where: { tenantId },
        include: {
          paymentMethod: {
            select: { label: true, provider: true, accountMask: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.tenantCreditLedger.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      prisma.billingNotification.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    const sub = session.subscription;
    const activeMethods = methods.filter((m) => m.isActive);
    const pendingReq = requests.find((r) =>
      ["PENDING", "IN_REVIEW"].includes(r.status)
    );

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

    const approvedPayments = payments.filter((p) => p.status === "APPROVED");
    const totalPaidCrc = round2(
      approvedPayments.reduce((acc, p) => acc + p.amountCrc, 0)
    );
    const lastPayment = approvedPayments[0] || null;

    return NextResponse.json({
      financialSummary: {
        pendingBalanceCrc: rules?.amountDueCrc ?? 0,
        creditBalanceCrc: sub?.creditBalanceCrc ?? 0,
        nextPaymentAmountCrc: sub?.priceCrc ?? 0,
        dueDate: sub?.currentPeriodEnd || null,
        gracePeriodEndsAt: sub?.gracePeriodEndsAt || null,
        isOverdue: (rules?.daysOverdue ?? 0) > 0,
        daysOverdue: rules?.daysOverdue ?? 0,
        lastPayment,
        totalPaidCrc,
        approvedCount: approvedPayments.length,
        unreadNotifications: notifications.filter((n) => !n.isRead).length,
      },
      subscription: sub,
      rules,
      policy: {
        allowEarlyRenewal: policy.allowEarlyRenewal,
        earlyRenewalWindowDays: policy.earlyRenewalWindowDays,
        taxRatePct: policy.taxRatePct,
        allowCreditOnRenewal: policy.allowCreditOnRenewal,
      },
      permissions: {
        canManageMethods:
          session.role === "SUPER_ADMIN" ||
          canRole(session.role, "BILLING_METHODS_MANAGE"),
        canRequestPayment:
          session.role === "SUPER_ADMIN" ||
          canRole(session.role, "BILLING_REQUEST_PAYMENT"),
      },
      paymentMethods: methods,
      payments,
      paymentRequests: requests,
      creditLedger,
      notifications,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { recordPlatformAudit } from "@/lib/platform-audit";

const patchPaymentSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE"),
    reactivateTenant: z.boolean().optional().default(true),
    note: z.string().trim().max(300).optional().default(""),
  }),
  z.object({
    action: z.literal("REJECT"),
    rejectionReason: z
      .string()
      .trim()
      .min(3, "Indique el motivo del rechazo.")
      .max(300),
  }),
  z.object({
    action: z.literal("REFUND"),
    note: z.string().trim().max(300).optional().default(""),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requirePlatformSession("FINANCE_MANAGE");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = patchPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Acción inválida." },
        { status: 400 }
      );
    }

    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id },
      include: { tenant: { include: { subscription: true } } },
    });
    if (!payment) {
      return NextResponse.json({ error: "Pago no encontrado." }, { status: 404 });
    }

    const payload = parsed.data;
    const now = new Date();
    let auditAction = "PAYMENT_RECORDED";
    let summary = "";
    let severity: "INFO" | "WARN" | "CRITICAL" = "INFO";

    const updated = await prisma.$transaction(async (tx) => {
      if (payload.action === "APPROVE") {
        const sub = payment.tenant.subscription;
        const dbPlan = await tx.subscriptionPlan.findUnique({
          where: { code: payment.planCode },
        });
        const daysToAdd = payment.billingCycle === "ANNUAL" ? 365 : 30;
        const base =
          sub?.currentPeriodEnd && sub.currentPeriodEnd > now
            ? sub.currentPeriodEnd
            : now;
        const nextPeriodEnd = new Date(base.getTime() + daysToAdd * 86400000);

        const nextPayment = await tx.subscriptionPayment.update({
          where: { id },
          data: {
            status: "APPROVED",
            verifiedAt: now,
            verifiedByUserId: session.userId,
            verifiedByName: session.name,
            paidAt: payment.paidAt || now,
            rejectionReason: "",
          },
        });

        if (sub) {
          await tx.subscription.update({
            where: { tenantId: payment.tenantId },
            data: {
              planCode: payment.planCode,
              billingCycle: payment.billingCycle,
              priceCrc: payment.amountCrc,
              status: "ACTIVE",
              financialStatus: "UP_TO_DATE",
              currentPeriodEnd: nextPeriodEnd,
              gracePeriodEndsAt: null,
              ...(dbPlan
                ? {
                    maxUsers: dbPlan.maxUsers,
                    maxProducts: dbPlan.maxProducts,
                    maxBranches: dbPlan.maxBranches,
                    maxStorageMb: dbPlan.maxStorageMb,
                  }
                : {}),
            },
          });
        }

        if (
          payload.reactivateTenant &&
          payment.tenant.operationalStatus === "SUSPENDED"
        ) {
          await tx.tenant.update({
            where: { id: payment.tenantId },
            data: {
              operationalStatus: "ACTIVE",
              suspendedAt: null,
              suspendedReason: "",
            },
          });
        }

        auditAction = "PAYMENT_APPROVED";
        summary = `Comprobante ${payment.invoiceNumber} por ₡${payment.amountCrc} aprobado para "${payment.tenant.name}".`;
        return nextPayment;
      }

      if (payload.action === "REJECT") {
        const nextPayment = await tx.subscriptionPayment.update({
          where: { id },
          data: {
            status: "REJECTED",
            verifiedAt: now,
            verifiedByUserId: session.userId,
            verifiedByName: session.name,
            rejectionReason: payload.rejectionReason,
          },
        });
        auditAction = "PAYMENT_REJECTED";
        summary = `Comprobante ${payment.invoiceNumber} rechazado para "${payment.tenant.name}". Motivo: ${payload.rejectionReason}`;
        severity = "WARN";
        return nextPayment;
      }

      const nextPayment = await tx.subscriptionPayment.update({
        where: { id },
        data: {
          status: "REFUNDED",
          receiptNote: payload.note || payment.receiptNote,
        },
      });
      auditAction = "PAYMENT_REJECTED";
      summary = `Pago ${payment.invoiceNumber} marcado como reembolsado para "${payment.tenant.name}".`;
      severity = "WARN";
      return nextPayment;
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: auditAction,
      module: "finance",
      targetTenantId: payment.tenantId,
      targetTenantName: payment.tenant.name,
      entityType: "SubscriptionPayment",
      entityId: payment.id,
      summary,
      before: { status: payment.status },
      after: { status: updated.status },
      severity,
    });

    return NextResponse.json({ operationId, payment: updated });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse, requirePlatformSession } from "@/lib/auth";
import { round2 } from "@/lib/format";
import {
  ensurePlatformDefaults,
  recordPlatformAudit,
} from "@/lib/platform-audit";
import { getBillingPolicy } from "@/lib/billing-service";

const recordPaymentSchema = z.object({
  tenantId: z.string().min(1, "Seleccione un comercio."),
  planCode: z.string().trim().min(2).max(40),
  billingCycle: z.enum(["MONTHLY", "ANNUAL"]).default("MONTHLY"),
  amountCrc: z.number().positive("El monto debe ser mayor a 0."),
  provider: z
    .enum(["SINPE_MANUAL", "TILOPAY", "ONVOPAY", "CASH", "BANK_TRANSFER"])
    .default("SINPE_MANUAL"),
  reference: z.string().trim().max(120).optional().default(""),
  receiptNote: z.string().trim().max(400).optional().default(""),
  dueDate: z.string().optional(),
  autoApprove: z.boolean().optional().default(true),
  reactivateTenant: z.boolean().optional().default(true),
});

function buildInvoiceNumber(): string {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `INV-${ym}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

export async function GET(request: Request) {
  try {
    await requirePlatformSession("FINANCE_VIEW");
    await ensurePlatformDefaults();

    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get("status") || "").trim();
    const tenantFilter = (searchParams.get("tenantId") || "").trim();
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 86400000);

    const [tenants, payments, settings, paymentRequests, creditLedger, billingPolicy] =
      await Promise.all([
        prisma.tenant.findMany({
          include: { subscription: true },
          orderBy: { name: "asc" },
        }),
        prisma.subscriptionPayment.findMany({
          include: {
            tenant: {
              select: {
                id: true,
                name: true,
                email: true,
                operationalStatus: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 300,
        }),
        prisma.platformSetting.findUnique({ where: { id: "global" } }),
        prisma.billingPaymentRequest.findMany({
          include: {
            tenant: { select: { id: true, name: true, operationalStatus: true } },
            paymentMethod: {
              select: { label: true, provider: true, accountMask: true },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 150,
        }),
        prisma.tenantCreditLedger.findMany({
          include: { tenant: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 80,
        }),
        getBillingPolicy(),
      ]);

    // Cálculo MRR real (solo suscripciones al día o en gracia)
    let mrrCrc = 0;
    let upToDateCount = 0;
    let trialCount = 0;
    let pendingPaymentCount = 0;
    let graceCount = 0;
    let overdueCount = 0;
    let cancelledCount = 0;

    const upcomingExpirations: Array<{
      tenantId: string;
      tenantName: string;
      planCode: string;
      financialStatus: string;
      currentPeriodEnd: string;
      daysLeft: number;
      priceCrc: number;
    }> = [];

    for (const t of tenants) {
      const sub = t.subscription;
      if (!sub) continue;

      if (sub.financialStatus === "UP_TO_DATE") {
        upToDateCount += 1;
        mrrCrc = round2(
          mrrCrc + (sub.billingCycle === "ANNUAL" ? sub.priceCrc / 12 : sub.priceCrc)
        );
      } else if (sub.financialStatus === "GRACE_PERIOD") {
        graceCount += 1;
        mrrCrc = round2(
          mrrCrc + (sub.billingCycle === "ANNUAL" ? sub.priceCrc / 12 : sub.priceCrc)
        );
      } else if (sub.financialStatus === "TRIAL") {
        trialCount += 1;
      } else if (sub.financialStatus === "PENDING_PAYMENT") {
        pendingPaymentCount += 1;
      } else if (sub.financialStatus === "OVERDUE") {
        overdueCount += 1;
      } else if (sub.financialStatus === "CANCELLED") {
        cancelledCount += 1;
      }

      if (
        sub.financialStatus !== "CANCELLED" &&
        t.operationalStatus !== "ARCHIVED" &&
        sub.currentPeriodEnd <= sevenDaysFromNow
      ) {
        const daysLeft = Math.ceil(
          (sub.currentPeriodEnd.getTime() - now.getTime()) / 86400000
        );
        upcomingExpirations.push({
          tenantId: t.id,
          tenantName: t.name,
          planCode: sub.planCode,
          financialStatus: sub.financialStatus,
          currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
          daysLeft,
          priceCrc: sub.priceCrc,
        });
      }
    }

    upcomingExpirations.sort((a, b) => a.daysLeft - b.daysLeft);

    let monthlyRevenueCrc = 0;
    let annualRevenueCrc = 0;
    let pendingVerificationCount = 0;

    for (const p of payments) {
      if (p.status === "PENDING_VERIFICATION") {
        pendingVerificationCount += 1;
      }
      if (p.status === "APPROVED") {
        const refDate = p.verifiedAt || p.paidAt || p.createdAt;
        if (refDate >= startOfMonth) {
          monthlyRevenueCrc = round2(monthlyRevenueCrc + p.amountCrc);
        }
        if (refDate >= startOfYear) {
          annualRevenueCrc = round2(annualRevenueCrc + p.amountCrc);
        }
      }
    }

    const filteredPayments = payments.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (tenantFilter && p.tenantId !== tenantFilter) return false;
      if (q) {
        const hay = [
          p.invoiceNumber,
          p.reference,
          p.tenant.name,
          p.planCode,
          p.provider,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return NextResponse.json({
      summary: {
        mrrCrc,
        arrCrc: round2(mrrCrc * 12),
        monthlyRevenueCrc,
        annualRevenueCrc,
        upToDateCount,
        trialCount,
        pendingPaymentCount,
        graceCount,
        overdueCount,
        cancelledCount,
        pendingVerificationCount,
        defaultGraceDays: settings?.defaultGraceDays ?? 5,
        autoSuspendOverdue: settings?.autoSuspendOverdue ?? true,
      },
      upcomingExpirations,
      payments: filteredPayments,
      portfolio: tenants.map((t) => ({
        id: t.id,
        name: t.name,
        operationalStatus: t.operationalStatus,
        planCode: t.subscription?.planCode || "EMPRENDEDOR",
        financialStatus: t.subscription?.financialStatus || "TRIAL",
        billingCycle: t.subscription?.billingCycle || "MONTHLY",
        priceCrc: t.subscription?.priceCrc || 0,
        creditBalanceCrc: t.subscription?.creditBalanceCrc || 0,
        currentPeriodEnd: t.subscription?.currentPeriodEnd || null,
        gracePeriodEndsAt: t.subscription?.gracePeriodEndsAt || null,
      })),
      paymentRequests,
      creditLedger,
      billingPolicy,
      totalCreditBalanceCrc: round2(
        tenants.reduce((acc, t) => acc + (t.subscription?.creditBalanceCrc || 0), 0)
      ),
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePlatformSession("FINANCE_MANAGE");
    const body = await request.json();
    const parsed = recordPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Datos inválidos." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const tenant = await prisma.tenant.findUnique({
      where: { id: d.tenantId },
      include: { subscription: true },
    });
    if (!tenant || !tenant.subscription) {
      return NextResponse.json(
        { error: "Comercio o suscripción no encontrados." },
        { status: 404 }
      );
    }

    const now = new Date();
    const dueDate = d.dueDate ? new Date(d.dueDate) : tenant.subscription.currentPeriodEnd;
    const daysToAdd = d.billingCycle === "ANNUAL" ? 365 : 30;
    const baseDate =
      tenant.subscription.currentPeriodEnd > now
        ? tenant.subscription.currentPeriodEnd
        : now;
    const nextPeriodEnd = new Date(baseDate.getTime() + daysToAdd * 86400000);

    const dbPlan = await prisma.subscriptionPlan.findUnique({
      where: { code: d.planCode },
    });

    const result = await prisma.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.create({
        data: {
          tenantId: tenant.id,
          invoiceNumber: buildInvoiceNumber(),
          planCode: d.planCode,
          billingCycle: d.billingCycle,
          amountCrc: d.amountCrc,
          provider: d.provider,
          reference: d.reference,
          receiptNote: d.receiptNote,
          status: d.autoApprove ? "APPROVED" : "PENDING_VERIFICATION",
          dueDate,
          paidAt: now,
          verifiedAt: d.autoApprove ? now : null,
          verifiedByUserId: d.autoApprove ? session.userId : null,
          verifiedByName: d.autoApprove ? session.name : "",
          createdByUserId: session.userId,
        },
      });

      if (d.autoApprove) {
        await tx.subscription.update({
          where: { tenantId: tenant.id },
          data: {
            planCode: d.planCode,
            billingCycle: d.billingCycle,
            priceCrc: d.amountCrc,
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

        if (d.reactivateTenant && tenant.operationalStatus === "SUSPENDED") {
          await tx.tenant.update({
            where: { id: tenant.id },
            data: {
              operationalStatus: "ACTIVE",
              suspendedAt: null,
              suspendedReason: "",
            },
          });
        }
      }

      return payment;
    });

    const operationId = await recordPlatformAudit({
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.platformRole,
      action: d.autoApprove ? "PAYMENT_APPROVED" : "PAYMENT_RECORDED",
      module: "finance",
      targetTenantId: tenant.id,
      targetTenantName: tenant.name,
      entityType: "SubscriptionPayment",
      entityId: result.id,
      summary: d.autoApprove
        ? `Pago manual ${result.invoiceNumber} por ₡${d.amountCrc} aprobado para "${tenant.name}" (${d.provider}).`
        : `Comprobante ${result.invoiceNumber} registrado como pendiente de verificación para "${tenant.name}".`,
      after: {
        invoiceNumber: result.invoiceNumber,
        amountCrc: result.amountCrc,
        status: result.status,
        provider: result.provider,
        reference: result.reference,
      },
      severity: "INFO",
    });

    return NextResponse.json({ operationId, payment: result }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

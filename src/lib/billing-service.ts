import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_BILLING_POLICY,
  calculateProration,
  calculateRenewalQuote,
  evaluateSubscriptionRules,
  fromCents,
  toCents,
  type BillingCycle,
  type BillingPolicy,
} from "@/lib/billing-engine";
import { ensurePlatformDefaults, recordPlatformAudit } from "@/lib/platform-audit";
import { getSaasPlan } from "@/lib/constants";

function makeId(prefix: string): string {
  const now = new Date();
  const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
  return `${prefix}-${ymd}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function getBillingPolicy(): Promise<BillingPolicy> {
  await ensurePlatformDefaults();
  const setting = await prisma.platformSetting.findUnique({
    where: { id: "global" },
    select: { billingPolicyJson: true, defaultGraceDays: true, autoSuspendOverdue: true },
  });
  let extra: Partial<BillingPolicy> = {};
  if (setting?.billingPolicyJson) {
    try {
      extra = JSON.parse(setting.billingPolicyJson) as Partial<BillingPolicy>;
    } catch {
      extra = {};
    }
  }
  return {
    ...DEFAULT_BILLING_POLICY,
    ...extra,
    graceDays: setting?.defaultGraceDays ?? DEFAULT_BILLING_POLICY.graceDays,
    autoSuspendOverdue:
      setting?.autoSuspendOverdue ?? DEFAULT_BILLING_POLICY.autoSuspendOverdue,
  };
}

export async function createBillingNotification(input: {
  tenantId: string;
  dedupeKey?: string;
  category: string;
  title: string;
  description: string;
  priority?: "LOW" | "NORMAL" | "HIGH" | "CRITICAL";
  actionHref?: string;
}) {
  try {
    if (input.dedupeKey) {
      await prisma.billingNotification.upsert({
        where: { dedupeKey: input.dedupeKey },
        update: {},
        create: {
          tenantId: input.tenantId,
          dedupeKey: input.dedupeKey,
          category: input.category,
          title: input.title,
          description: input.description,
          priority: input.priority || "NORMAL",
          actionHref: input.actionHref || "/app/pagos",
        },
      });
      return;
    }
    await prisma.billingNotification.create({
      data: {
        tenantId: input.tenantId,
        category: input.category,
        title: input.title,
        description: input.description,
        priority: input.priority || "NORMAL",
        actionHref: input.actionHref || "/app/pagos",
      },
    });
  } catch {
    // Evitar fallos por notificación duplicada concurrente
  }
}

async function loadPlanWithFeatures(code: string) {
  await ensurePlatformDefaults();
  const dbPlan = await prisma.subscriptionPlan.findUnique({ where: { code } });
  const fallback = getSaasPlan(code);
  const features: string[] = dbPlan
    ? (() => {
        try {
          return JSON.parse(dbPlan.featuresJson) as string[];
        } catch {
          return [];
        }
      })()
    : [];

  return {
    code: dbPlan?.code || fallback.code,
    name: dbPlan?.name || fallback.name,
    monthlyPriceCrc: dbPlan?.monthlyPriceCrc ?? fallback.monthlyPriceCrc,
    annualPriceCrc: dbPlan?.annualPriceCrc ?? fallback.annualPriceCrc,
    maxUsers: dbPlan?.maxUsers ?? fallback.maxUsers,
    maxProducts: dbPlan?.maxProducts ?? fallback.maxProducts,
    maxBranches: dbPlan?.maxBranches ?? 1,
    maxStorageMb: dbPlan?.maxStorageMb ?? 100,
    promoDiscountPct: dbPlan?.promoDiscountPct ?? 0,
    features,
  };
}

export class BillingError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = "BILLING_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function submitBillingPaymentRequest(params: {
  tenantId: string;
  userId?: string | null;
  idempotencyKey: string;
  requestType: "RENEWAL" | "PLAN_UPGRADE" | "MANUAL_PAYMENT";
  planCode: string;
  billingCycle: BillingCycle;
  paymentMethodId?: string | null;
  reference?: string;
  receiptNote?: string;
  applyAvailableCredit?: boolean;
  ipAddress?: string;
}) {
  const existingKey = await prisma.billingPaymentRequest.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
  });
  if (existingKey) {
    return { request: existingKey, deduplicated: true };
  }

  const [policy, tenant, activeMethods, pendingReq] = await Promise.all([
    getBillingPolicy(),
    prisma.tenant.findUnique({
      where: { id: params.tenantId },
      include: { subscription: true },
    }),
    prisma.tenantPaymentMethod.findMany({
      where: { tenantId: params.tenantId, isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    }),
    prisma.billingPaymentRequest.findFirst({
      where: {
        tenantId: params.tenantId,
        status: { in: ["PENDING", "IN_REVIEW"] },
      },
    }),
  ]);

  if (!tenant || !tenant.subscription) {
    throw new BillingError(404, "Comercio o suscripción no encontrados.");
  }
  const sub = tenant.subscription;

  const rules = evaluateSubscriptionRules({
    operationalStatus: tenant.operationalStatus,
    financialStatus: sub.financialStatus,
    currentPeriodEnd: sub.currentPeriodEnd,
    gracePeriodEndsAt: sub.gracePeriodEndsAt,
    priceCrc: sub.priceCrc,
    pendingPlanCode: sub.pendingPlanCode,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    hasActivePaymentMethod: activeMethods.length > 0,
    hasPendingPaymentRequest: Boolean(pendingReq),
    policy,
  });

  if (params.requestType !== "PLAN_UPGRADE" && !rules.canRenew) {
    throw new BillingError(409, rules.renewBlockedReason, "RENEWAL_NOT_ALLOWED");
  }
  if (params.requestType === "PLAN_UPGRADE" && pendingReq) {
    throw new BillingError(
      409,
      "Ya existe una solicitud pendiente o en revisión. Espere resolución o cancélela.",
      "PENDING_REQUEST_EXISTS"
    );
  }

  const selectedMethod = params.paymentMethodId
    ? activeMethods.find((m) => m.id === params.paymentMethodId)
    : activeMethods[0];

  if (!selectedMethod) {
    throw new BillingError(
      400,
      "Debe configurar y activar al menos un método de pago antes de enviar una solicitud.",
      "MISSING_PAYMENT_METHOD"
    );
  }

  const cleanRef = (params.reference || "").trim();
  if (cleanRef) {
    const dupRef = await prisma.billingPaymentRequest.findFirst({
      where: {
        provider: selectedMethod.provider,
        reference: cleanRef,
        status: { in: ["PENDING", "IN_REVIEW", "APPROVED"] },
      },
    });
    if (dupRef) {
      throw new BillingError(
        409,
        `La referencia bancaria/SINPE "${cleanRef}" ya fue registrada anteriormente.`,
        "DUPLICATE_REFERENCE"
      );
    }
  }

  // Recalcular SIEMPRE en el servidor (ignorar precios enviados desde el navegador)
  const [curPlan, targetPlan] = await Promise.all([
    loadPlanWithFeatures(sub.planCode),
    loadPlanWithFeatures(params.planCode),
  ]);

  let subtotalCrc = 0;
  let discountCrc = 0;
  let taxCrc = 0;
  let creditAppliedCrc = 0;
  let totalDueCrc = 0;
  let periodStart = new Date();
  let periodEnd = new Date();

  if (params.requestType === "PLAN_UPGRADE") {
    const sim = calculateProration({
      currentPlanCode: sub.planCode,
      currentPlanName: curPlan.name,
      currentPriceCrc: sub.priceCrc,
      currentBillingCycle: (sub.billingCycle as BillingCycle) || "MONTHLY",
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      currentFeatures: curPlan.features,
      targetPlanCode: targetPlan.code,
      targetPlanName: targetPlan.name,
      targetMonthlyPriceCrc: targetPlan.monthlyPriceCrc,
      targetAnnualPriceCrc: targetPlan.annualPriceCrc,
      targetBillingCycle: params.billingCycle,
      targetDiscountPct: targetPlan.promoDiscountPct,
      targetFeatures: targetPlan.features,
      availableCreditCrc: sub.creditBalanceCrc,
      applyAvailableCredit: Boolean(params.applyAvailableCredit),
      policy,
      isTrial: sub.financialStatus === "TRIAL",
    });
    subtotalCrc = sim.subtotalAfterCreditCrc;
    discountCrc = sim.discountCrc;
    taxCrc = sim.taxCrc;
    creditAppliedCrc = sim.creditAppliedCrc;
    totalDueCrc = sim.totalDueCrc;
    periodStart = new Date(sim.effectiveAt);
    periodEnd = new Date(sim.newPeriodEnd);
  } else {
    const quote = calculateRenewalQuote({
      planCode: targetPlan.code,
      planName: targetPlan.name,
      monthlyPriceCrc: targetPlan.monthlyPriceCrc,
      annualPriceCrc: targetPlan.annualPriceCrc,
      billingCycle: params.billingCycle,
      discountPct: targetPlan.promoDiscountPct,
      availableCreditCrc: sub.creditBalanceCrc,
      applyAvailableCredit: Boolean(params.applyAvailableCredit),
      currentPeriodEnd: sub.currentPeriodEnd,
      policy,
    });
    subtotalCrc = quote.subtotalCrc;
    discountCrc = quote.discountCrc;
    taxCrc = quote.taxCrc;
    creditAppliedCrc = quote.creditAppliedCrc;
    totalDueCrc = quote.totalDueCrc;
    periodStart = new Date(quote.periodStart);
    periodEnd = new Date(quote.periodEnd);
  }

  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  const created = await prisma.$transaction(async (tx) => {
    // Bloqueo atómico de saldo a favor para evitar doble uso concurrente
    if (creditAppliedCrc > 0) {
      const freshSub = await tx.subscription.findUnique({
        where: { tenantId: tenant.id },
        select: { creditBalanceCrc: true },
      });
      if (!freshSub || toCents(freshSub.creditBalanceCrc) < toCents(creditAppliedCrc)) {
        throw new BillingError(
          409,
          "Saldo a favor insuficiente para esta solicitud.",
          "INSUFFICIENT_CREDIT"
        );
      }
      const nextBalance = fromCents(
        toCents(freshSub.creditBalanceCrc) - toCents(creditAppliedCrc)
      );
      await tx.subscription.update({
        where: { tenantId: tenant.id },
        data: { creditBalanceCrc: nextBalance },
      });
      await tx.tenantCreditLedger.create({
        data: {
          tenantId: tenant.id,
          operationId: makeId("CRD"),
          type: "CREDIT_APPLIED",
          documentType: "COMMERCIAL_CREDIT",
          amountCrc: -creditAppliedCrc,
          balanceAfterCrc: nextBalance,
          description: `Saldo aplicado a solicitud ${params.requestType} (${targetPlan.code}).`,
          createdByUserId: params.userId || null,
          createdByName: "Solicitud de comercio",
        },
      });
    }

    const req = await tx.billingPaymentRequest.create({
      data: {
        tenantId: tenant.id,
        userId: params.userId || null,
        idempotencyKey: params.idempotencyKey,
        requestType: params.requestType,
        planCode: targetPlan.code,
        billingCycle: params.billingCycle,
        paymentMethodId: selectedMethod.id,
        provider: selectedMethod.provider,
        reference: cleanRef,
        receiptNote: (params.receiptNote || "").slice(0, 400),
        periodStart,
        periodEnd,
        subtotalCrc,
        discountCrc,
        taxCrc,
        creditAppliedCrc,
        totalDueCrc,
        currency: "CRC",
        status: cleanRef ? "IN_REVIEW" : "PENDING",
        ipAddress: (params.ipAddress || "").slice(0, 100),
        expiresAt,
      },
    });

    if (params.requestType !== "PLAN_UPGRADE") {
      await tx.subscription.update({
        where: { tenantId: tenant.id },
        data: { financialStatus: "PENDING_PAYMENT" },
      });
    }

    return req;
  });

  await createBillingNotification({
    tenantId: tenant.id,
    category: "REQUEST_RECEIVED",
    title: "Solicitud de pago registrada",
    description: `Tu solicitud para ${targetPlan.name} (${params.billingCycle}) por ₡${totalDueCrc.toLocaleString("es-CR")} está ${cleanRef ? "en revisión" : "pendiente de validación"}.`,
    priority: "NORMAL",
  });

  return { request: created, deduplicated: false };
}

export async function approvePaymentRequest(params: {
  requestId: string;
  actorUserId?: string | null;
  actorName: string;
  actorRole: string;
  reactivateTenant?: boolean;
}) {
  const req = await prisma.billingPaymentRequest.findUnique({
    where: { id: params.requestId },
    include: { tenant: { include: { subscription: true } } },
  });
  if (!req || !req.tenant.subscription) {
    throw new BillingError(404, "Solicitud no encontrada.");
  }
  if (!["PENDING", "IN_REVIEW"].includes(req.status)) {
    throw new BillingError(
      409,
      `La solicitud ya fue procesada (estado actual: ${req.status}).`
    );
  }

  const plan = await loadPlanWithFeatures(req.planCode);
  const sub = req.tenant.subscription;
  const now = new Date();
  const txId = makeId("TXN");
  const docNumber = makeId("REC");

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.subscriptionPayment.create({
      data: {
        tenantId: req.tenantId,
        transactionId: txId,
        idempotencyKey: `REQ-${req.id}`,
        requestId: req.id,
        invoiceNumber: docNumber,
        concept:
          req.requestType === "PLAN_UPGRADE"
            ? `Cambio a plan ${plan.name} (${req.billingCycle})`
            : `Renovación ${plan.name} (${req.billingCycle})`,
        planCode: plan.code,
        billingCycle: req.billingCycle,
        periodStart: req.periodStart,
        periodEnd: req.periodEnd,
        subtotalCrc: req.subtotalCrc,
        discountCrc: req.discountCrc,
        taxCrc: req.taxCrc,
        creditAppliedCrc: req.creditAppliedCrc,
        amountCrc: req.totalDueCrc,
        currency: req.currency,
        documentType: "PAYMENT_RECEIPT",
        documentNumber: docNumber,
        provider: req.provider,
        reference: req.reference,
        receiptNote: req.receiptNote,
        status: "APPROVED",
        dueDate: req.periodStart,
        paidAt: now,
        verifiedAt: now,
        verifiedByUserId: params.actorUserId || null,
        verifiedByName: params.actorName,
      },
    });

    const newPrice =
      req.billingCycle === "ANNUAL" ? plan.annualPriceCrc : plan.monthlyPriceCrc;

    await tx.subscription.update({
      where: { tenantId: req.tenantId },
      data: {
        planCode: plan.code,
        billingCycle: req.billingCycle,
        priceCrc: newPrice,
        status: "ACTIVE",
        financialStatus: "UP_TO_DATE",
        currentPeriodStart: req.requestType === "PLAN_UPGRADE" ? now : req.periodStart,
        currentPeriodEnd: req.periodEnd,
        gracePeriodEndsAt: null,
        cancelAtPeriodEnd: false,
        pendingPlanCode: null,
        pendingBillingCycle: null,
        pendingChangeEffectiveAt: null,
        maxUsers: plan.maxUsers,
        maxProducts: plan.maxProducts,
        maxBranches: plan.maxBranches,
        maxStorageMb: plan.maxStorageMb,
      },
    });

    if (
      sub.planCode !== plan.code ||
      sub.billingCycle !== req.billingCycle
    ) {
      await tx.planChangeHistory.create({
        data: {
          tenantId: req.tenantId,
          fromPlanCode: sub.planCode,
          toPlanCode: plan.code,
          fromPriceCrc: sub.priceCrc,
          toPriceCrc: newPrice,
          billingCycle: req.billingCycle,
          changedByUserId: params.actorUserId || null,
          changedByName: params.actorName,
          reason: `Aprobación solicitud ${req.id}`,
        },
      });
    }

    if (
      params.reactivateTenant !== false &&
      req.tenant.operationalStatus === "SUSPENDED"
    ) {
      await tx.tenant.update({
        where: { id: req.tenantId },
        data: {
          operationalStatus: "ACTIVE",
          suspendedAt: null,
          suspendedReason: "",
        },
      });
    }

    const updatedReq = await tx.billingPaymentRequest.update({
      where: { id: req.id },
      data: {
        status: "APPROVED",
        reviewedByUserId: params.actorUserId || null,
        reviewedByName: params.actorName,
        reviewedAt: now,
        paymentId: payment.id,
      },
    });

    return { payment, request: updatedReq };
  });

  await createBillingNotification({
    tenantId: req.tenantId,
    category: "PAYMENT_APPROVED",
    title: "Pago aprobado y suscripción actualizada",
    description: `Tu documento ${docNumber} por ₡${req.totalDueCrc.toLocaleString("es-CR")} fue confirmado. Plan ${plan.name} vigente hasta ${req.periodEnd.toISOString().slice(0, 10)}.`,
    priority: "HIGH",
  });

  const operationId = await recordPlatformAudit({
    actorUserId: params.actorUserId || null,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "PAYMENT_APPROVED",
    module: "finance",
    targetTenantId: req.tenantId,
    targetTenantName: req.tenant.name,
    entityType: "BillingPaymentRequest",
    entityId: req.id,
    summary: `Solicitud ${req.id} aprobada (${docNumber}, ₡${req.totalDueCrc}).`,
    after: {
      transactionId: txId,
      planCode: plan.code,
      periodEnd: req.periodEnd.toISOString(),
    },
    severity: "INFO",
  });

  return { operationId, ...result };
}

export async function rejectPaymentRequest(params: {
  requestId: string;
  rejectionReason: string;
  actorUserId?: string | null;
  actorName: string;
  actorRole: string;
  newStatus?: "REJECTED" | "CANCELLED" | "EXPIRED";
}) {
  const targetStatus = params.newStatus || "REJECTED";
  const req = await prisma.billingPaymentRequest.findUnique({
    where: { id: params.requestId },
    include: { tenant: { include: { subscription: true } } },
  });
  if (!req || !req.tenant.subscription) {
    throw new BillingError(404, "Solicitud no encontrada.");
  }
  if (!["PENDING", "IN_REVIEW"].includes(req.status)) {
    throw new BillingError(
      409,
      `La solicitud ya no puede modificarse (estado: ${req.status}).`
    );
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    // Restituir cualquier saldo a favor que había quedado reservado
    if (req.creditAppliedCrc > 0) {
      const freshSub = await tx.subscription.findUnique({
        where: { tenantId: req.tenantId },
        select: { creditBalanceCrc: true },
      });
      const nextBal = fromCents(
        toCents(freshSub?.creditBalanceCrc || 0) + toCents(req.creditAppliedCrc)
      );
      await tx.subscription.update({
        where: { tenantId: req.tenantId },
        data: { creditBalanceCrc: nextBal },
      });
      await tx.tenantCreditLedger.create({
        data: {
          tenantId: req.tenantId,
          operationId: makeId("CRD"),
          type: "CREDIT_RESTORED",
          documentType: "COMMERCIAL_CREDIT",
          amountCrc: req.creditAppliedCrc,
          balanceAfterCrc: nextBal,
          description: `Restitución automática de saldo por solicitud ${targetStatus} (${req.id}).`,
          relatedRequestId: req.id,
          createdByUserId: params.actorUserId || null,
          createdByName: params.actorName,
        },
      });
    }

    if (
      req.tenant.subscription?.financialStatus === "PENDING_PAYMENT" &&
      req.tenant.subscription.currentPeriodEnd > now
    ) {
      await tx.subscription.update({
        where: { tenantId: req.tenantId },
        data: { financialStatus: "UP_TO_DATE" },
      });
    }

    return tx.billingPaymentRequest.update({
      where: { id: req.id },
      data: {
        status: targetStatus,
        rejectionReason: params.rejectionReason,
        reviewedByUserId: params.actorUserId || null,
        reviewedByName: params.actorName,
        reviewedAt: now,
      },
    });
  });

  await createBillingNotification({
    tenantId: req.tenantId,
    category: "PAYMENT_REJECTED",
    title:
      targetStatus === "REJECTED"
        ? "Solicitud de pago rechazada"
        : `Solicitud de pago ${targetStatus.toLowerCase()}`,
    description: `${params.rejectionReason}${req.creditAppliedCrc > 0 ? ` Se restituyeron ₡${req.creditAppliedCrc.toLocaleString("es-CR")} a tu saldo a favor.` : ""}`,
    priority: "HIGH",
  });

  const operationId = await recordPlatformAudit({
    actorUserId: params.actorUserId || null,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "PAYMENT_REJECTED",
    module: "finance",
    targetTenantId: req.tenantId,
    targetTenantName: req.tenant.name,
    entityType: "BillingPaymentRequest",
    entityId: req.id,
    summary: `Solicitud ${req.id} marcada como ${targetStatus}. Motivo: ${params.rejectionReason}`,
    severity: "WARN",
  });

  return { operationId, request: updated };
}

export async function executePlanChange(params: {
  tenantId: string;
  userId?: string | null;
  actorName: string;
  targetPlanCode: string;
  targetBillingCycle: BillingCycle;
  paymentMethodId?: string | null;
  reference?: string;
  applyAvailableCredit: boolean;
  idempotencyKey: string;
  ipAddress?: string;
}) {
  const [policy, tenant] = await Promise.all([
    getBillingPolicy(),
    prisma.tenant.findUnique({
      where: { id: params.tenantId },
      include: { subscription: true },
    }),
  ]);
  if (!tenant || !tenant.subscription) {
    throw new BillingError(404, "Comercio o suscripción no encontrados.");
  }
  const sub = tenant.subscription;

  const [curPlan, targetPlan] = await Promise.all([
    loadPlanWithFeatures(sub.planCode),
    loadPlanWithFeatures(params.targetPlanCode),
  ]);

  const sim = calculateProration({
    currentPlanCode: sub.planCode,
    currentPlanName: curPlan.name,
    currentPriceCrc: sub.priceCrc,
    currentBillingCycle: (sub.billingCycle as BillingCycle) || "MONTHLY",
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    currentFeatures: curPlan.features,
    targetPlanCode: targetPlan.code,
    targetPlanName: targetPlan.name,
    targetMonthlyPriceCrc: targetPlan.monthlyPriceCrc,
    targetAnnualPriceCrc: targetPlan.annualPriceCrc,
    targetBillingCycle: params.targetBillingCycle,
    targetDiscountPct: targetPlan.promoDiscountPct,
    targetFeatures: targetPlan.features,
    availableCreditCrc: sub.creditBalanceCrc,
    applyAvailableCredit: params.applyAvailableCredit,
    policy,
    isTrial: sub.financialStatus === "TRIAL",
  });

  if (sim.transitionType === "SAME") {
    throw new BillingError(400, "Ya tienes activo ese mismo plan y ciclo.");
  }

  // DOWNGRADE programado al final del período
  if (sim.effectiveMode === "END_OF_PERIOD") {
    await prisma.$transaction(async (tx) => {
      await tx.subscription.update({
        where: { tenantId: tenant.id },
        data: {
          pendingPlanCode: targetPlan.code,
          pendingBillingCycle: params.targetBillingCycle,
          pendingChangeEffectiveAt: sub.currentPeriodEnd,
        },
      });
      await tx.planChangeHistory.create({
        data: {
          tenantId: tenant.id,
          fromPlanCode: sub.planCode,
          toPlanCode: targetPlan.code,
          fromPriceCrc: sub.priceCrc,
          toPriceCrc:
            params.targetBillingCycle === "ANNUAL"
              ? targetPlan.annualPriceCrc
              : targetPlan.monthlyPriceCrc,
          billingCycle: params.targetBillingCycle,
          changedByUserId: params.userId || null,
          changedByName: params.actorName,
          reason: "Reducción de plan programada al final del período vigente",
        },
      });
    });

    await createBillingNotification({
      tenantId: tenant.id,
      category: "PLAN_CHANGED",
      title: "Cambio de plan programado",
      description: `Mantendrás ${curPlan.name} hasta el ${sub.currentPeriodEnd.toISOString().slice(0, 10)}. Luego iniciarás con ${targetPlan.name}.`,
      priority: "NORMAL",
      actionHref: "/app/suscripcion",
    });

    return { mode: "SCHEDULED_DOWNGRADE", simulation: sim };
  }

  // Si genera saldo a favor (downgrade inmediato) o total a pagar = ₡0 (cubierto por saldo)
  if (sim.totalDueCrc === 0) {
    await prisma.$transaction(async (tx) => {
      const freshSub = await tx.subscription.findUnique({
        where: { tenantId: tenant.id },
        select: { creditBalanceCrc: true },
      });
      let nextBal = toCents(freshSub?.creditBalanceCrc || 0);
      if (sim.creditAppliedCrc > 0) {
        if (nextBal < toCents(sim.creditAppliedCrc)) {
          throw new BillingError(409, "Saldo a favor insuficiente.");
        }
        nextBal -= toCents(sim.creditAppliedCrc);
        await tx.tenantCreditLedger.create({
          data: {
            tenantId: tenant.id,
            operationId: makeId("CRD"),
            type: "CREDIT_APPLIED",
            documentType: "COMMERCIAL_CREDIT",
            amountCrc: -sim.creditAppliedCrc,
            balanceAfterCrc: fromCents(nextBal),
            description: `Saldo aplicado al cambio hacia ${targetPlan.name}.`,
            createdByUserId: params.userId || null,
            createdByName: params.actorName,
          },
        });
      }
      if (sim.creditGeneratedCrc > 0) {
        nextBal += toCents(sim.creditGeneratedCrc);
        await tx.tenantCreditLedger.create({
          data: {
            tenantId: tenant.id,
            operationId: makeId("CRD"),
            type: "DOWNGRADE_CREDIT",
            documentType: "COMMERCIAL_CREDIT",
            amountCrc: sim.creditGeneratedCrc,
            balanceAfterCrc: fromCents(nextBal),
            description: `Saldo a favor generado por cambio proporcional ${sub.planCode} → ${targetPlan.code}.`,
            expiresAt: new Date(Date.now() + policy.creditExpiryDays * 86400000),
            createdByUserId: params.userId || null,
            createdByName: params.actorName,
          },
        });
      }

      const newPrice =
        params.targetBillingCycle === "ANNUAL"
          ? targetPlan.annualPriceCrc
          : targetPlan.monthlyPriceCrc;

      await tx.subscription.update({
        where: { tenantId: tenant.id },
        data: {
          planCode: targetPlan.code,
          billingCycle: params.targetBillingCycle,
          priceCrc: newPrice,
          creditBalanceCrc: fromCents(nextBal),
          currentPeriodEnd: new Date(sim.newPeriodEnd),
          pendingPlanCode: null,
          pendingBillingCycle: null,
          pendingChangeEffectiveAt: null,
          maxUsers: targetPlan.maxUsers,
          maxProducts: targetPlan.maxProducts,
          maxBranches: targetPlan.maxBranches,
          maxStorageMb: targetPlan.maxStorageMb,
        },
      });

      await tx.planChangeHistory.create({
        data: {
          tenantId: tenant.id,
          fromPlanCode: sub.planCode,
          toPlanCode: targetPlan.code,
          fromPriceCrc: sub.priceCrc,
          toPriceCrc: newPrice,
          billingCycle: params.targetBillingCycle,
          changedByUserId: params.userId || null,
          changedByName: params.actorName,
          reason:
            sim.creditGeneratedCrc > 0
              ? `Cambio inmediato con saldo generado ₡${sim.creditGeneratedCrc}`
              : `Cambio inmediato cubierto con saldo a favor ₡${sim.creditAppliedCrc}`,
        },
      });
    });

    await createBillingNotification({
      tenantId: tenant.id,
      category: sim.creditGeneratedCrc > 0 ? "CREDIT_ISSUED" : "PLAN_CHANGED",
      title: `Plan actualizado a ${targetPlan.name}`,
      description:
        sim.creditGeneratedCrc > 0
          ? `Se acreditaron ₡${sim.creditGeneratedCrc.toLocaleString("es-CR")} en tu saldo comercial a favor.`
          : `Tu cambio de plan quedó aplicado de inmediato.`,
      priority: "HIGH",
      actionHref: "/app/suscripcion",
    });

    return { mode: "APPLIED_IMMEDIATELY", simulation: sim };
  }

  // Upgrade con monto por pagar -> generar solicitud de pago (NUNCA activar sin validar pago)
  const reqResult = await submitBillingPaymentRequest({
    tenantId: tenant.id,
    userId: params.userId,
    idempotencyKey: params.idempotencyKey,
    requestType: "PLAN_UPGRADE",
    planCode: targetPlan.code,
    billingCycle: params.targetBillingCycle,
    paymentMethodId: params.paymentMethodId,
    reference: params.reference,
    receiptNote: `Solicitud de cambio ${sub.planCode} → ${targetPlan.code} (${params.targetBillingCycle})`,
    applyAvailableCredit: params.applyAvailableCredit,
    ipAddress: params.ipAddress,
  });

  return {
    mode: "PAYMENT_REQUEST_CREATED",
    simulation: sim,
    request: reqResult.request,
    deduplicated: reqResult.deduplicated,
  };
}

export async function applyManualCreditAdjustment(params: {
  tenantId: string;
  amountCrc: number; // positivo = crédito, negativo = débito
  description: string;
  documentType?: "COMMERCIAL_CREDIT" | "CREDIT_NOTE" | "DEBIT_NOTE" | "INTERNAL_ADJUSTMENT";
  actorUserId?: string | null;
  actorName: string;
  actorRole: string;
}) {
  if (!Number.isFinite(params.amountCrc) || params.amountCrc === 0) {
    throw new BillingError(400, "El monto del ajuste debe ser distinto de 0.");
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: params.tenantId },
    include: { subscription: true },
  });
  if (!tenant || !tenant.subscription) {
    throw new BillingError(404, "Comercio o suscripción no encontrados.");
  }

  const result = await prisma.$transaction(async (tx) => {
    const fresh = await tx.subscription.findUnique({
      where: { tenantId: tenant.id },
      select: { creditBalanceCrc: true },
    });
    const nextCents = toCents(fresh?.creditBalanceCrc || 0) + toCents(params.amountCrc);
    if (nextCents < 0) {
      throw new BillingError(
        409,
        "El ajuste dejaría el saldo a favor en negativo."
      );
    }
    const nextBal = fromCents(nextCents);

    await tx.subscription.update({
      where: { tenantId: tenant.id },
      data: { creditBalanceCrc: nextBal },
    });

    const entry = await tx.tenantCreditLedger.create({
      data: {
        tenantId: tenant.id,
        operationId: makeId("CRD"),
        type: params.amountCrc > 0 ? "ADMIN_CREDIT" : "ADMIN_DEBIT",
        documentType: params.documentType || "INTERNAL_ADJUSTMENT",
        amountCrc: fromCents(toCents(params.amountCrc)),
        balanceAfterCrc: nextBal,
        description: params.description,
        createdByUserId: params.actorUserId || null,
        createdByName: params.actorName,
      },
    });
    return entry;
  });

  await createBillingNotification({
    tenantId: tenant.id,
    category: params.amountCrc > 0 ? "CREDIT_ISSUED" : "CREDIT_APPLIED",
    title:
      params.amountCrc > 0
        ? "Saldo a favor acreditado"
        : "Ajuste aplicado a tu saldo",
    description: `${params.description} (Monto: ₡${Math.abs(params.amountCrc).toLocaleString("es-CR")}).`,
    priority: "NORMAL",
  });

  const operationId = await recordPlatformAudit({
    actorUserId: params.actorUserId || null,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "PAYMENT_RECORDED",
    module: "finance",
    targetTenantId: tenant.id,
    targetTenantName: tenant.name,
    entityType: "TenantCreditLedger",
    entityId: result.id,
    summary: `Ajuste de saldo ${params.amountCrc > 0 ? "+" : ""}₡${params.amountCrc} en "${tenant.name}". Motivo: ${params.description}`,
    after: { balanceAfterCrc: result.balanceAfterCrc },
    severity: "WARN",
  });

  return { operationId, entry: result };
}

export async function runBillingLifecycleAutomation(params: {
  actorUserId?: string | null;
  actorName: string;
  actorRole: string;
  homeTenantId?: string;
}) {
  const policy = await getBillingPolicy();
  const now = new Date();
  const msDay = 86400000;

  const tenants = await prisma.tenant.findMany({
    include: { subscription: true },
  });

  const remindersSent: string[] = [];
  const appliedDowngrades: string[] = [];
  const movedToGrace: string[] = [];
  const markedOverdue: string[] = [];
  const suspendedTenants: string[] = [];
  let expiredRequests = 0;

  // Expirar solicitudes de pago vencidas y restituir saldo reservado
  const staleRequests = await prisma.billingPaymentRequest.findMany({
    where: {
      status: { in: ["PENDING", "IN_REVIEW"] },
      expiresAt: { lt: now },
    },
  });
  for (const sr of staleRequests) {
    await rejectPaymentRequest({
      requestId: sr.id,
      rejectionReason: "Solicitud vencida automáticamente por límite de tiempo.",
      actorUserId: params.actorUserId,
      actorName: "Automatización",
      actorRole: "SYSTEM",
      newStatus: "EXPIRED",
    });
    expiredRequests += 1;
  }

  for (const t of tenants) {
    const sub = t.subscription;
    if (!sub) continue;
    if (t.operationalStatus === "ARCHIVED" || sub.financialStatus === "CANCELLED") {
      continue;
    }

    const daysLeft = Math.ceil((sub.currentPeriodEnd.getTime() - now.getTime()) / msDay);

    // 1. Notificaciones de próximo vencimiento deduplicadas
    if (policy.reminderDays.includes(daysLeft) && daysLeft >= 0) {
      const dedupeKey = `EXP-${t.id}-${sub.currentPeriodEnd.toISOString().slice(0, 10)}-${daysLeft}`;
      await createBillingNotification({
        tenantId: t.id,
        dedupeKey,
        category: "EXPIRING_SOON",
        title:
          daysLeft === 0
            ? "Tu suscripción vence hoy"
            : `Tu suscripción vence en ${daysLeft} día(s)`,
        description: `Plan ${sub.planCode}. Ingresa a Pagos y Facturación para renovar y evitar interrupciones.`,
        priority: daysLeft <= 1 ? "CRITICAL" : daysLeft <= 3 ? "HIGH" : "NORMAL",
      });
      remindersSent.push(`${t.name} (${daysLeft}d)`);
    }

    // 2. Aplicar cambio de plan programado (downgrade) al vencimiento
    if (
      sub.pendingPlanCode &&
      sub.pendingChangeEffectiveAt &&
      sub.pendingChangeEffectiveAt <= now
    ) {
      const targetPlan = await loadPlanWithFeatures(sub.pendingPlanCode);
      const nextCycle = (sub.pendingBillingCycle as BillingCycle) || "MONTHLY";
      const cycleDays =
        nextCycle === "ANNUAL" ? policy.annualDays : policy.monthlyDays;
      const newPrice =
        nextCycle === "ANNUAL"
          ? targetPlan.annualPriceCrc
          : targetPlan.monthlyPriceCrc;

      await prisma.subscription.update({
        where: { tenantId: t.id },
        data: {
          planCode: targetPlan.code,
          billingCycle: nextCycle,
          priceCrc: newPrice,
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + cycleDays * msDay),
          pendingPlanCode: null,
          pendingBillingCycle: null,
          pendingChangeEffectiveAt: null,
          maxUsers: targetPlan.maxUsers,
          maxProducts: targetPlan.maxProducts,
          maxBranches: targetPlan.maxBranches,
          maxStorageMb: targetPlan.maxStorageMb,
        },
      });
      appliedDowngrades.push(`${t.name} → ${targetPlan.code}`);
      continue;
    }

    // 3. Cancelación al final del período
    if (sub.cancelAtPeriodEnd && sub.currentPeriodEnd < now) {
      await prisma.subscription.update({
        where: { tenantId: t.id },
        data: {
          status: "CANCELLED",
          financialStatus: "CANCELLED",
          cancelledAt: now,
          autoRenew: false,
        },
      });
      await createBillingNotification({
        tenantId: t.id,
        category: "CANCELLED",
        title: "Suscripción finalizada según tu solicitud",
        description: "Tus datos e historial permanecen resguardados. Puedes reactivar cuando lo necesites.",
        priority: "HIGH",
      });
      continue;
    }

    // 4. Vencida sin gracia -> iniciar período de gracia
    if (
      sub.currentPeriodEnd < now &&
      ["UP_TO_DATE", "TRIAL", "PENDING_PAYMENT"].includes(sub.financialStatus) &&
      !sub.gracePeriodEndsAt
    ) {
      const graceEndsAt = new Date(now.getTime() + policy.graceDays * msDay);
      await prisma.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { tenantId: t.id },
          data: {
            financialStatus: "GRACE_PERIOD",
            gracePeriodEndsAt: graceEndsAt,
            status: "PAST_DUE",
          },
        });
        await tx.platformAnnouncement.create({
          data: {
            title: "Aviso de pago vencido — Período de gracia activo",
            message: `Tu suscripción (${sub.planCode}) venció. Tienes ${policy.graceDays} días de gracia hasta el ${graceEndsAt.toISOString().slice(0, 10)}.`,
            severity: "WARN",
            targetTenantId: t.id,
            isActive: true,
            createdByName: "Automatización Financiera",
          },
        });
      });
      await createBillingNotification({
        tenantId: t.id,
        dedupeKey: `GRACE-${t.id}-${sub.currentPeriodEnd.toISOString().slice(0, 10)}`,
        category: "GRACE_PERIOD",
        title: "Período de gracia iniciado",
        description: `Tienes ${policy.graceDays} días hasta el ${graceEndsAt.toISOString().slice(0, 10)} para regularizar tu pago.`,
        priority: "CRITICAL",
      });
      movedToGrace.push(t.name);
      continue;
    }

    // 5. Gracia vencida -> moroso y suspender si está habilitado
    if (
      sub.financialStatus === "GRACE_PERIOD" &&
      sub.gracePeriodEndsAt &&
      sub.gracePeriodEndsAt < now
    ) {
      await prisma.$transaction(async (tx) => {
        await tx.subscription.update({
          where: { tenantId: t.id },
          data: { financialStatus: "OVERDUE", status: "PAST_DUE" },
        });
        if (policy.autoSuspendOverdue && t.id !== params.homeTenantId) {
          await tx.tenant.update({
            where: { id: t.id },
            data: {
              operationalStatus: "SUSPENDED",
              suspendedAt: now,
              suspendedReason:
                "Suspensión automática por mora tras finalizar período de gracia.",
            },
          });
        }
      });
      await createBillingNotification({
        tenantId: t.id,
        dedupeKey: `SUSP-${t.id}-${sub.gracePeriodEndsAt.toISOString().slice(0, 10)}`,
        category: policy.autoSuspendOverdue ? "SUSPENDED" : "OVERDUE",
        title: "Suscripción vencida — Servicio suspendido",
        description: "Regulariza tu saldo pendiente en Pagos y Facturación para reactivar el servicio.",
        priority: "CRITICAL",
      });
      markedOverdue.push(t.name);
      if (policy.autoSuspendOverdue && t.id !== params.homeTenantId) {
        suspendedTenants.push(t.name);
      }
    }
  }

  const operationId = await recordPlatformAudit({
    actorUserId: params.actorUserId || null,
    actorName: params.actorName,
    actorRole: params.actorRole,
    action: "FINANCE_AUTOMATION_RUN",
    module: "finance",
    entityType: "PlatformSetting",
    entityId: "global",
    summary: `Automatización: ${remindersSent.length} recordatorios, ${appliedDowngrades.length} cambios prog., ${movedToGrace.length} gracia, ${suspendedTenants.length} suspendidos, ${expiredRequests} solicitudes expiradas.`,
    after: {
      remindersSent,
      appliedDowngrades,
      movedToGrace,
      markedOverdue,
      suspendedTenants,
      expiredRequests,
    },
    severity: suspendedTenants.length > 0 ? "WARN" : "INFO",
  });

  return {
    operationId,
    remindersSent,
    appliedDowngrades,
    movedToGrace,
    markedOverdue,
    suspendedTenants,
    expiredRequests,
    policy,
  };
}

export type BillingCycle = "MONTHLY" | "ANNUAL";

export interface BillingPolicy {
  monthlyDays: number;
  annualDays: number;
  taxRatePct: number;
  allowEarlyRenewal: boolean;
  earlyRenewalWindowDays: number;
  downgradePolicy: "END_OF_PERIOD" | "IMMEDIATE";
  reminderDays: number[];
  creditExpiryDays: number;
  allowCreditOnUpgrade: boolean;
  allowCreditOnRenewal: boolean;
  graceDays: number;
  autoSuspendOverdue: boolean;
}

export const DEFAULT_BILLING_POLICY: BillingPolicy = {
  monthlyDays: 30,
  annualDays: 365,
  taxRatePct: 0,
  allowEarlyRenewal: false,
  earlyRenewalWindowDays: 7,
  downgradePolicy: "END_OF_PERIOD",
  reminderDays: [15, 7, 3, 1, 0],
  creditExpiryDays: 365,
  allowCreditOnUpgrade: true,
  allowCreditOnRenewal: true,
  graceDays: 5,
  autoSuspendOverdue: true,
};

export type NormalizedSubscriptionStatus =
  | "PENDING_ACTIVATION"
  | "ACTIVE"
  | "EXPIRING_SOON"
  | "GRACE_PERIOD"
  | "OVERDUE"
  | "SUSPENDED"
  | "CANCELLED"
  | "PENDING_PLAN_CHANGE";

export const NORMALIZED_STATUS_META: Record<
  NormalizedSubscriptionStatus,
  { label: string; className: string }
> = {
  PENDING_ACTIVATION: {
    label: "Pendiente de activación",
    className: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
  },
  ACTIVE: {
    label: "Activa",
    className: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200",
  },
  EXPIRING_SOON: {
    label: "Próxima a vencer",
    className: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  },
  GRACE_PERIOD: {
    label: "En período de gracia",
    className: "bg-orange-100 text-orange-800 ring-1 ring-orange-200",
  },
  OVERDUE: {
    label: "Vencida",
    className: "bg-red-100 text-red-800 ring-1 ring-red-200",
  },
  SUSPENDED: {
    label: "Suspendida",
    className: "bg-red-200 text-red-900 ring-1 ring-red-300",
  },
  CANCELLED: {
    label: "Cancelada",
    className: "bg-slate-200 text-slate-700 ring-1 ring-slate-300",
  },
  PENDING_PLAN_CHANGE: {
    label: "Pendiente de cambio de plan",
    className: "bg-violet-100 text-violet-800 ring-1 ring-violet-200",
  },
};

export const PAYMENT_REQUEST_STATUS_META: Record<
  string,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Pendiente",
    className: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  },
  IN_REVIEW: {
    label: "En revisión",
    className: "bg-sky-100 text-sky-800 ring-1 ring-sky-200",
  },
  APPROVED: {
    label: "Aprobada",
    className: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200",
  },
  REJECTED: {
    label: "Rechazada",
    className: "bg-red-100 text-red-800 ring-1 ring-red-200",
  },
  CANCELLED: {
    label: "Cancelada",
    className: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
  },
  EXPIRED: {
    label: "Vencida",
    className: "bg-slate-200 text-slate-700 ring-1 ring-slate-300",
  },
};

// Aritmética exacta en centavos enteros para evitar errores de punto flotante
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function clampDays(num: number): number {
  return Math.max(0, Math.floor(num));
}

export function getCycleDays(cycle: BillingCycle, policy: BillingPolicy): number {
  return cycle === "ANNUAL" ? policy.annualDays : policy.monthlyDays;
}

export interface SubscriptionRuleEvaluation {
  normalizedStatus: NormalizedSubscriptionStatus;
  daysRemaining: number;
  daysOverdue: number;
  graceDaysRemaining: number;
  hasActivePaymentMethod: boolean;
  canRenew: boolean;
  renewBlockedReason: string;
  canSubmitPaymentRequest: boolean;
  paymentBlockedReason: string;
  canChangePlan: boolean;
  changePlanBlockedReason: string;
  canCancelAutoRenew: boolean;
  canReactivate: boolean;
  amountDueCrc: number;
}

export function evaluateSubscriptionRules(input: {
  operationalStatus: string;
  financialStatus: string;
  currentPeriodEnd: Date;
  gracePeriodEndsAt: Date | null;
  priceCrc: number;
  pendingPlanCode?: string | null;
  cancelAtPeriodEnd?: boolean;
  hasActivePaymentMethod: boolean;
  hasPendingPaymentRequest: boolean;
  policy: BillingPolicy;
  now?: Date;
}): SubscriptionRuleEvaluation {
  const now = input.now || new Date();
  const msDay = 86400000;
  const diffDays = Math.ceil((input.currentPeriodEnd.getTime() - now.getTime()) / msDay);
  const daysRemaining = Math.max(0, diffDays);
  const daysOverdue = diffDays < 0 ? Math.abs(diffDays) : 0;

  const graceDaysRemaining = input.gracePeriodEndsAt
    ? Math.max(0, Math.ceil((input.gracePeriodEndsAt.getTime() - now.getTime()) / msDay))
    : 0;

  let normalizedStatus: NormalizedSubscriptionStatus = "ACTIVE";
  if (input.operationalStatus === "PENDING") {
    normalizedStatus = "PENDING_ACTIVATION";
  } else if (
    input.operationalStatus === "SUSPENDED" ||
    input.operationalStatus === "DISABLED" ||
    input.operationalStatus === "ARCHIVED"
  ) {
    normalizedStatus = "SUSPENDED";
  } else if (input.financialStatus === "CANCELLED") {
    normalizedStatus = "CANCELLED";
  } else if (input.financialStatus === "OVERDUE") {
    normalizedStatus = "OVERDUE";
  } else if (input.financialStatus === "GRACE_PERIOD") {
    normalizedStatus = "GRACE_PERIOD";
  } else if (input.pendingPlanCode) {
    normalizedStatus = "PENDING_PLAN_CHANGE";
  } else if (
    daysRemaining <= input.policy.earlyRenewalWindowDays &&
    input.financialStatus !== "TRIAL"
  ) {
    normalizedStatus = "EXPIRING_SOON";
  } else {
    normalizedStatus = "ACTIVE";
  }

  const isUpToDateFarFromExpiry =
    input.financialStatus === "UP_TO_DATE" &&
    daysRemaining > input.policy.earlyRenewalWindowDays &&
    !input.policy.allowEarlyRenewal;

  let canRenew = true;
  let renewBlockedReason = "";

  if (input.hasPendingPaymentRequest) {
    canRenew = false;
    renewBlockedReason =
      "Ya existe una solicitud de pago pendiente o en revisión para este comercio.";
  } else if (isUpToDateFarFromExpiry) {
    canRenew = false;
    renewBlockedReason = `Tu suscripción está al día (${daysRemaining} días restantes). La renovación se habilita ${input.policy.earlyRenewalWindowDays} días antes del vencimiento.`;
  }

  let canSubmitPaymentRequest = canRenew;
  let paymentBlockedReason = renewBlockedReason;

  if (canSubmitPaymentRequest && !input.hasActivePaymentMethod) {
    canSubmitPaymentRequest = false;
    paymentBlockedReason =
      "Debes configurar al menos un método de pago activo antes de enviar una solicitud.";
  }

  const canChangePlan =
    input.operationalStatus !== "ARCHIVED" && !input.hasPendingPaymentRequest;
  const changePlanBlockedReason =
    input.operationalStatus === "ARCHIVED"
      ? "El comercio está archivado."
      : input.hasPendingPaymentRequest
        ? "Espera a que se resuelva o cancela la solicitud de pago pendiente antes de cambiar de plan."
        : "";

  const amountDueCrc =
    ["OVERDUE", "GRACE_PERIOD", "PENDING_PAYMENT"].includes(input.financialStatus) ||
    normalizedStatus === "EXPIRING_SOON"
      ? fromCents(toCents(input.priceCrc))
      : 0;

  return {
    normalizedStatus,
    daysRemaining,
    daysOverdue,
    graceDaysRemaining,
    hasActivePaymentMethod: input.hasActivePaymentMethod,
    canRenew,
    renewBlockedReason,
    canSubmitPaymentRequest,
    paymentBlockedReason,
    canChangePlan,
    changePlanBlockedReason,
    canCancelAutoRenew:
      input.financialStatus !== "CANCELLED" && !input.cancelAtPeriodEnd,
    canReactivate:
      Boolean(input.cancelAtPeriodEnd) || input.financialStatus === "CANCELLED",
    amountDueCrc,
  };
}

export interface ProrationSimulation {
  transitionType: "UPGRADE" | "DOWNGRADE" | "CYCLE_CHANGE" | "SAME";
  currentPlanCode: string;
  currentPlanName: string;
  currentBillingCycle: BillingCycle;
  targetPlanCode: string;
  targetPlanName: string;
  targetBillingCycle: BillingCycle;
  originalTargetPriceCrc: number;
  currentCycleDays: number;
  targetCycleDays: number;
  elapsedDays: number;
  remainingDays: number;
  currentDailyValueCrc: number;
  consumedValueCrc: number;
  unusedCreditCrc: number;
  targetProportionalCostCrc: number;
  discountPct: number;
  discountCrc: number;
  subtotalAfterCreditCrc: number;
  taxRatePct: number;
  taxCrc: number;
  availableCreditCrc: number;
  creditAppliedCrc: number;
  creditGeneratedCrc: number;
  totalDueCrc: number;
  effectiveAt: string;
  newPeriodEnd: string;
  effectiveMode: "IMMEDIATE" | "END_OF_PERIOD";
  addedFeatures: string[];
  removedFeatures: string[];
  commercialNotes: string[];
}

export function calculateProration(input: {
  currentPlanCode: string;
  currentPlanName: string;
  currentPriceCrc: number;
  currentBillingCycle: BillingCycle;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  currentFeatures: string[];
  targetPlanCode: string;
  targetPlanName: string;
  targetMonthlyPriceCrc: number;
  targetAnnualPriceCrc: number;
  targetBillingCycle: BillingCycle;
  targetDiscountPct?: number;
  targetFeatures: string[];
  availableCreditCrc: number;
  applyAvailableCredit: boolean;
  policy: BillingPolicy;
  isTrial?: boolean;
  now?: Date;
}): ProrationSimulation {
  const now = input.now || new Date();
  const msDay = 86400000;

  const currentCycleDays = getCycleDays(input.currentBillingCycle, input.policy);
  const targetCycleDays = getCycleDays(input.targetBillingCycle, input.policy);

  const rawRemaining = Math.ceil(
    (input.currentPeriodEnd.getTime() - now.getTime()) / msDay
  );
  const remainingDays = Math.min(currentCycleDays, Math.max(0, rawRemaining));
  const elapsedDays = Math.max(0, currentCycleDays - remainingDays);

  const currentPriceCents = input.isTrial ? 0 : toCents(input.currentPriceCrc);
  const rawTargetPrice =
    input.targetBillingCycle === "ANNUAL"
      ? input.targetAnnualPriceCrc
      : input.targetMonthlyPriceCrc;
  const targetPriceCents = toCents(rawTargetPrice);

  const discountPct = Math.min(90, Math.max(0, input.targetDiscountPct || 0));
  const discountCents = Math.round((targetPriceCents * discountPct) / 100);
  const discountedTargetPriceCents = Math.max(0, targetPriceCents - discountCents);

  // Valor diario y crédito proporcional del período actual no consumido
  const currentDailyCents =
    currentCycleDays > 0 ? currentPriceCents / currentCycleDays : 0;
  const consumedCents = Math.round(currentDailyCents * elapsedDays);
  const unusedCreditCents = input.isTrial
    ? 0
    : Math.max(0, currentPriceCents - consumedCents);

  const sameCycle = input.currentBillingCycle === input.targetBillingCycle;
  const isSamePlan = input.currentPlanCode === input.targetPlanCode;

  let transitionType: ProrationSimulation["transitionType"] = "SAME";
  if (isSamePlan && sameCycle) {
    transitionType = "SAME";
  } else if (
    discountedTargetPriceCents > currentPriceCents ||
    (!isSamePlan &&
      input.targetMonthlyPriceCrc >
        (input.currentBillingCycle === "ANNUAL"
          ? input.currentPriceCrc / 12
          : input.currentPriceCrc))
  ) {
    transitionType = "UPGRADE";
  } else if (
    !isSamePlan &&
    discountedTargetPriceCents < currentPriceCents
  ) {
    transitionType = "DOWNGRADE";
  } else {
    transitionType = "CYCLE_CHANGE";
  }

  // En upgrade dentro del mismo ciclo: prorratear los días restantes.
  // En cambio de ciclo (Mensual<->Anual): nuevo período completo menos crédito no consumido.
  const targetProportionalCents =
    sameCycle && transitionType === "UPGRADE" && remainingDays > 0
      ? Math.round((discountedTargetPriceCents / targetCycleDays) * remainingDays)
      : discountedTargetPriceCents;

  const isDowngrade = transitionType === "DOWNGRADE";
  const effectiveMode: "IMMEDIATE" | "END_OF_PERIOD" =
    isDowngrade && input.policy.downgradePolicy === "END_OF_PERIOD"
      ? "END_OF_PERIOD"
      : "IMMEDIATE";

  let rawDiffCents = 0;
  let creditGeneratedCents = 0;

  if (effectiveMode === "END_OF_PERIOD") {
    rawDiffCents = 0;
    creditGeneratedCents = 0;
  } else {
    rawDiffCents = targetProportionalCents - unusedCreditCents;
    if (rawDiffCents < 0) {
      creditGeneratedCents = Math.abs(rawDiffCents);
      rawDiffCents = 0;
    }
  }

  const taxCents =
    rawDiffCents > 0 && input.policy.taxRatePct > 0
      ? Math.round((rawDiffCents * input.policy.taxRatePct) / 100)
      : 0;
  const beforeCreditCents = rawDiffCents + taxCents;

  const availableCreditCents = Math.max(0, toCents(input.availableCreditCrc));
  const creditAppliedCents =
    input.applyAvailableCredit &&
    input.policy.allowCreditOnUpgrade &&
    beforeCreditCents > 0
      ? Math.min(availableCreditCents, beforeCreditCents)
      : 0;

  const totalDueCents = Math.max(0, beforeCreditCents - creditAppliedCents);

  const effectiveAt =
    effectiveMode === "END_OF_PERIOD" ? input.currentPeriodEnd : now;
  const newPeriodEnd =
    effectiveMode === "END_OF_PERIOD"
      ? new Date(input.currentPeriodEnd.getTime() + targetCycleDays * msDay)
      : sameCycle && transitionType === "UPGRADE" && remainingDays > 0
        ? input.currentPeriodEnd
        : new Date(now.getTime() + targetCycleDays * msDay);

  const addedFeatures = input.targetFeatures.filter(
    (f) => !input.currentFeatures.includes(f)
  );
  const removedFeatures = input.currentFeatures.filter(
    (f) => !input.targetFeatures.includes(f)
  );

  const commercialNotes: string[] = [];
  if (input.isTrial) {
    commercialNotes.push("Tu cuenta está en prueba gratuita; no se genera crédito por días previos.");
  }
  if (effectiveMode === "END_OF_PERIOD") {
    commercialNotes.push(
      `Mantendrás los beneficios actuales hasta el ${input.currentPeriodEnd.toISOString().slice(0, 10)}. El nuevo plan iniciará automáticamente al vencer.`
    );
  }
  if (creditGeneratedCents > 0) {
    commercialNotes.push(
      "No se realizan devoluciones automáticas de dinero; el remanente se acreditará como saldo comercial a favor."
    );
  }
  if (!sameCycle) {
    commercialNotes.push(
      `Transición ${input.currentBillingCycle} → ${input.targetBillingCycle}: inicia una nueva vigencia de ${targetCycleDays} días.`
    );
  }

  return {
    transitionType,
    currentPlanCode: input.currentPlanCode,
    currentPlanName: input.currentPlanName,
    currentBillingCycle: input.currentBillingCycle,
    targetPlanCode: input.targetPlanCode,
    targetPlanName: input.targetPlanName,
    targetBillingCycle: input.targetBillingCycle,
    originalTargetPriceCrc: fromCents(targetPriceCents),
    currentCycleDays,
    targetCycleDays,
    elapsedDays,
    remainingDays,
    currentDailyValueCrc: fromCents(Math.round(currentDailyCents)),
    consumedValueCrc: fromCents(consumedCents),
    unusedCreditCrc: fromCents(unusedCreditCents),
    targetProportionalCostCrc: fromCents(targetProportionalCents),
    discountPct,
    discountCrc: fromCents(discountCents),
    subtotalAfterCreditCrc: fromCents(rawDiffCents),
    taxRatePct: input.policy.taxRatePct,
    taxCrc: fromCents(taxCents),
    availableCreditCrc: fromCents(availableCreditCents),
    creditAppliedCrc: fromCents(creditAppliedCents),
    creditGeneratedCrc: fromCents(creditGeneratedCents),
    totalDueCrc: fromCents(totalDueCents),
    effectiveAt: effectiveAt.toISOString(),
    newPeriodEnd: newPeriodEnd.toISOString(),
    effectiveMode,
    addedFeatures,
    removedFeatures,
    commercialNotes,
  };
}

export function calculateRenewalQuote(input: {
  planCode: string;
  planName: string;
  monthlyPriceCrc: number;
  annualPriceCrc: number;
  billingCycle: BillingCycle;
  discountPct?: number;
  availableCreditCrc: number;
  applyAvailableCredit: boolean;
  currentPeriodEnd: Date;
  policy: BillingPolicy;
  now?: Date;
}) {
  const now = input.now || new Date();
  const msDay = 86400000;
  const cycleDays = getCycleDays(input.billingCycle, input.policy);
  const priceCents = toCents(
    input.billingCycle === "ANNUAL" ? input.annualPriceCrc : input.monthlyPriceCrc
  );
  const discountPct = Math.min(90, Math.max(0, input.discountPct || 0));
  const discountCents = Math.round((priceCents * discountPct) / 100);
  const subtotalCents = Math.max(0, priceCents - discountCents);
  const taxCents =
    input.policy.taxRatePct > 0
      ? Math.round((subtotalCents * input.policy.taxRatePct) / 100)
      : 0;
  const beforeCreditCents = subtotalCents + taxCents;
  const availCents = Math.max(0, toCents(input.availableCreditCrc));
  const creditAppliedCents =
    input.applyAvailableCredit && input.policy.allowCreditOnRenewal
      ? Math.min(availCents, beforeCreditCents)
      : 0;
  const totalDueCents = Math.max(0, beforeCreditCents - creditAppliedCents);

  const periodStart = input.currentPeriodEnd > now ? input.currentPeriodEnd : now;
  const periodEnd = new Date(periodStart.getTime() + cycleDays * msDay);

  return {
    planCode: input.planCode,
    planName: input.planName,
    billingCycle: input.billingCycle,
    cycleDays,
    subtotalCrc: fromCents(subtotalCents),
    discountPct,
    discountCrc: fromCents(discountCents),
    taxRatePct: input.policy.taxRatePct,
    taxCrc: fromCents(taxCents),
    creditAppliedCrc: fromCents(creditAppliedCents),
    totalDueCrc: fromCents(totalDueCents),
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
  };
}

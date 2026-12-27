"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Loader2,
  Receipt,
  Sparkles,
  X,
} from "lucide-react";
import { formatCRC, formatShortDateCR } from "@/lib/format";
import {
  NORMALIZED_STATUS_META,
  type BillingCycle,
  type NormalizedSubscriptionStatus,
  type ProrationSimulation,
} from "@/lib/billing-engine";

interface PlanOption {
  code: string;
  name: string;
  tagline: string;
  monthlyPriceCrc: number;
  annualPriceCrc: number;
  maxUsers: number;
  maxProducts: number;
  maxBranches: number;
  promoDiscountPct: number;
  isHighlight: boolean;
  features: string[];
}

interface SubscriptionPayload {
  subscription: {
    id: string;
    planCode: string;
    status: string;
    financialStatus: string;
    priceCrc: number;
    billingCycle: BillingCycle;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    autoRenew: boolean;
    cancelAtPeriodEnd: boolean;
    pendingPlanCode: string | null;
    pendingBillingCycle: string | null;
    pendingChangeEffectiveAt: string | null;
    creditBalanceCrc: number;
    maxUsers: number;
    maxProducts: number;
    maxBranches: number;
  };
  rules: {
    normalizedStatus: NormalizedSubscriptionStatus;
    daysRemaining: number;
    daysOverdue: number;
    canChangePlan: boolean;
    changePlanBlockedReason: string;
    canCancelAutoRenew: boolean;
    canReactivate: boolean;
  };
  usage: { users: number; products: number; branches: number };
  policy: {
    monthlyDays: number;
    annualDays: number;
    downgradePolicy: string;
  };
  defaultPaymentMethod: { id: string; label: string; provider: string } | null;
  canEdit: boolean;
  plans: PlanOption[];
}

function SuscripcionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedPlan = searchParams.get("highlight");

  const [data, setData] = useState<SubscriptionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
  const [sim, setSim] = useState<ProrationSimulation | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [applyCredit, setApplyCredit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [cancelModal, setCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [reference, setReference] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/subscription");
      const json = await res.json();
      if (res.ok && json.subscription) {
        setData(json);
        setCycle(json.subscription.billingCycle || "MONTHLY");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function openSimulator(targetPlanCode: string, targetCycle: BillingCycle) {
    setMsg(null);
    setSimLoading(true);
    try {
      const res = await fetch("/api/subscription/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "PLAN_CHANGE",
          targetPlanCode,
          targetBillingCycle: targetCycle,
          applyAvailableCredit: applyCredit,
        }),
      });
      const json = await res.json();
      if (res.ok && json.simulation) {
        setSim(json.simulation);
      } else {
        setMsg({ type: "err", text: json.error || "No se pudo simular el cambio." });
      }
    } finally {
      setSimLoading(false);
    }
  }

  async function confirmPlanChange() {
    if (!sim) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/subscription/change", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetPlanCode: sim.targetPlanCode,
          targetBillingCycle: sim.targetBillingCycle,
          paymentMethodId: data?.defaultPaymentMethod?.id || null,
          reference,
          applyAvailableCredit: applyCredit,
          idempotencyKey: `UI-${sim.targetPlanCode}-${sim.targetBillingCycle}-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "No se pudo aplicar el cambio." });
      } else {
        setSim(null);
        setReference("");
        setMsg({
          type: "ok",
          text:
            json.mode === "SCHEDULED_DOWNGRADE"
              ? "Reducción de plan programada al final del período actual."
              : json.mode === "APPLIED_IMMEDIATELY"
                ? "Cambio de plan aplicado inmediatamente."
                : "Solicitud de cambio registrada en Pagos y Facturación para validación.",
        });
        await load();
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelOrReactivate(action: "CANCEL" | "REACTIVATE") {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/subscription/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: cancelReason }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Error actualizando renovación." });
      } else {
        setCancelModal(false);
        setCancelReason("");
        setMsg({
          type: "ok",
          text:
            action === "CANCEL"
              ? "Cancelación programada. Conservarás acceso y datos hasta el vencimiento."
              : "Renovación reactivada correctamente.",
        });
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando plan y suscripción...</span>
      </div>
    );
  }

  const { subscription: sub, rules, usage, plans } = data;
  const statusMeta =
    NORMALIZED_STATUS_META[rules.normalizedStatus] || NORMALIZED_STATUS_META.ACTIVE;
  const currentPlan = plans.find((p) => p.code === sub.planCode);
  const userPct = Math.min(100, Math.round((usage.users / Math.max(1, sub.maxUsers)) * 100));
  const prodPct = Math.min(
    100,
    Math.round((usage.products / Math.max(1, sub.maxProducts)) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Mi Suscripción</h1>
          <p className="text-xs text-slate-500">
            Administra exclusivamente tu plan contratado, límites de uso y cambios
            proporcionales.
          </p>
        </div>
        <Link
          href="/app/pagos"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          <Receipt className="h-3.5 w-3.5" />
          <span>Ir a Pagos y Facturación</span>
        </Link>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${
            msg.type === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Resumen del plan actual */}
      <div className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusMeta.className}`}>
              {statusMeta.label}
            </span>
            {sub.cancelAtPeriodEnd && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                Cancela al vencer
              </span>
            )}
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900">
            {currentPlan?.name || `Plan ${sub.planCode}`}
          </h2>
          <p className="text-sm font-bold text-emerald-700">
            {formatCRC(sub.priceCrc)} / {sub.billingCycle === "ANNUAL" ? "año" : "mes"}
          </p>
          <div className="grid grid-cols-2 gap-2 pt-2 text-xs text-slate-600">
            <div>
              <p className="text-[10px] text-slate-400">Inicio vigencia</p>
              <p className="font-semibold text-slate-800">
                {formatShortDateCR(sub.currentPeriodStart)}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400">Vencimiento</p>
              <p className="font-semibold text-slate-800">
                {formatShortDateCR(sub.currentPeriodEnd)} ({rules.daysRemaining}d)
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400">Renovación automática</p>
              <p className="font-semibold text-slate-800">
                {sub.autoRenew ? "Activa" : "Manual"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400">Saldo a favor</p>
              <p className="font-semibold text-emerald-700">
                {formatCRC(sub.creditBalanceCrc)}
              </p>
            </div>
          </div>

          {sub.pendingPlanCode && (
            <div className="mt-2 rounded-xl border border-violet-200 bg-violet-50 p-2.5 text-[11px] font-semibold text-violet-900">
              Cambio programado: <strong>{sub.pendingPlanCode}</strong> (
              {sub.pendingBillingCycle}) el{" "}
              {sub.pendingChangeEffectiveAt
                ? formatShortDateCR(sub.pendingChangeEffectiveAt)
                : "-"}
            </div>
          )}
        </div>

        <div className="space-y-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Usuarios activos</span>
                <span>
                  {usage.users} / {sub.maxUsers}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full bg-emerald-600"
                  style={{ width: `${userPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-semibold">
                <span>Productos activos</span>
                <span>
                  {usage.products} / {sub.maxProducts}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full bg-sky-600"
                  style={{ width: `${prodPct}%` }}
                />
              </div>
            </div>
          </div>

          {currentPlan && (
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
              <p className="font-bold text-slate-700">
                Funcionalidades incluidas ({currentPlan.features.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {currentPlan.features.length === 0 ? (
                  <span className="text-slate-500">
                    Funciones esenciales de caja, inventario y Hacienda v4.4.
                  </span>
                ) : (
                  currentPlan.features.map((f) => (
                    <span
                      key={f}
                      className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200"
                    >
                      {f.replaceAll("_", " ")}
                    </span>
                  ))
                )}
              </div>
            </div>
          )}

          {data.canEdit && (
            <div className="flex flex-wrap gap-2 pt-1">
              {rules.canCancelAutoRenew && (
                <button
                  type="button"
                  onClick={() => setCancelModal(true)}
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  Cancelar renovación
                </button>
              )}
              {rules.canReactivate && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCancelOrReactivate("REACTIVATE")}
                  className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Reactivar renovación
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Selector de ciclo + comparación de planes con simulador */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Cambiar de plan o ciclo de facturación
          </h3>
          {!rules.canChangePlan && rules.changePlanBlockedReason && (
            <p className="text-xs font-semibold text-amber-700">
              {rules.changePlanBlockedReason}
            </p>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setCycle("MONTHLY")}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${
              cycle === "MONTHLY" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
            }`}
          >
            Mensual ({data.policy.monthlyDays}d)
          </button>
          <button
            type="button"
            onClick={() => setCycle("ANNUAL")}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${
              cycle === "ANNUAL" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600"
            }`}
          >
            Anual ({data.policy.annualDays}d)
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {plans.map((p) => {
          const isCurrent = p.code === sub.planCode && cycle === sub.billingCycle;
          const isRec = highlightedPlan === p.code && !isCurrent;
          const price = cycle === "ANNUAL" ? p.annualPriceCrc : p.monthlyPriceCrc;
          return (
            <div
              key={p.code}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
                isRec
                  ? "border-amber-500 ring-2 ring-amber-300"
                  : isCurrent
                    ? "border-emerald-500"
                    : "border-slate-200"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h4 className="text-base font-bold text-slate-900">{p.name}</h4>
                  {isCurrent && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      Actual
                    </span>
                  )}
                  {isRec && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      <Sparkles className="h-3 w-3" />
                      Recomendado
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">{p.tagline}</p>
                <p className="mt-4 text-2xl font-extrabold text-slate-900">
                  {formatCRC(price)}
                  <span className="text-xs font-normal text-slate-500">
                    /{cycle === "ANNUAL" ? "año" : "mes"}
                  </span>
                </p>
                <ul className="mt-4 space-y-1.5 text-xs text-slate-700">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Hasta {p.maxUsers} usuarios · {p.maxBranches} sucursal(es)
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Hasta {p.maxProducts.toLocaleString("es-CR")} productos
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    {p.features.length} módulos avanzados
                  </li>
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || !rules.canChangePlan || !data.canEdit || simLoading}
                onClick={() => void openSimulator(p.code, cycle)}
                className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                  isCurrent || !rules.canChangePlan || !data.canEdit
                    ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                    : "bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                }`}
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>
                  {isCurrent ? "Plan actual" : "Simular cambio de plan"}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Modal Simulador de Cambio de Plan */}
      {sim && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Simulación de cambio de plan
                </h3>
                <p className="text-slate-500">
                  {sim.currentPlanName} ({sim.currentBillingCycle}) →{" "}
                  <strong>{sim.targetPlanName}</strong> ({sim.targetBillingCycle})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSim(null)}
                className="rounded-lg p-1 text-slate-400 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5 rounded-xl bg-slate-50 p-4">
              <div className="flex justify-between">
                <span>Precio original nuevo plan</span>
                <strong>{formatCRC(sim.originalTargetPriceCrc)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Días restantes / transcurridos</span>
                <span>
                  {sim.remainingDays}d restantes / {sim.elapsedDays}d usados
                </span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Crédito proporcional del plan actual</span>
                <span>-{formatCRC(sim.unusedCreditCrc)}</span>
              </div>
              <div className="flex justify-between">
                <span>Costo proporcional nuevo plan</span>
                <span>{formatCRC(sim.targetProportionalCostCrc)}</span>
              </div>
              {sim.taxCrc > 0 && (
                <div className="flex justify-between">
                  <span>Impuesto ({sim.taxRatePct}%)</span>
                  <span>{formatCRC(sim.taxCrc)}</span>
                </div>
              )}
              {sim.creditAppliedCrc > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Saldo a favor aplicado</span>
                  <span>-{formatCRC(sim.creditAppliedCrc)}</span>
                </div>
              )}
              {sim.creditGeneratedCrc > 0 && (
                <div className="flex justify-between font-bold text-sky-700">
                  <span>Saldo a favor que se generará</span>
                  <span>+{formatCRC(sim.creditGeneratedCrc)}</span>
                </div>
              )}
              <div className="my-2 h-px bg-slate-200" />
              <div className="flex justify-between text-sm font-extrabold text-slate-900">
                <span>Total por pagar hoy</span>
                <span>{formatCRC(sim.totalDueCrc)}</span>
              </div>
              <p className="pt-1 text-[11px] text-slate-500">
                Vigencia efectiva: {formatShortDateCR(sim.effectiveAt)} →{" "}
                {formatShortDateCR(sim.newPeriodEnd)}
              </p>
            </div>

            {sim.availableCreditCrc > 0 && sim.totalDueCrc >= 0 && (
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={applyCredit}
                  onChange={(e) => {
                    setApplyCredit(e.target.checked);
                    void openSimulator(sim.targetPlanCode, sim.targetBillingCycle);
                  }}
                />
                <span>
                  Aplicar saldo a favor disponible ({formatCRC(sim.availableCreditCrc)})
                </span>
              </label>
            )}

            {sim.commercialNotes.map((note) => (
              <p
                key={note}
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"
              >
                {note}
              </p>
            ))}

            {sim.totalDueCrc > 0 && (
              <div className="space-y-2">
                {!data.defaultPaymentMethod ? (
                  <Link
                    href="/app/pagos"
                    className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 font-semibold text-amber-900"
                  >
                    <span>Configura un método de pago antes de solicitar el cambio</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder={`Referencia ${data.defaultPaymentMethod.provider} (opcional)`}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSim(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 font-semibold cursor-pointer"
              >
                Cancelar simulación
              </button>
              <button
                type="button"
                disabled={busy || (sim.totalDueCrc > 0 && !data.defaultPaymentMethod)}
                onClick={() => void confirmPlanChange()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirmar cambio</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cancelar Renovación */}
      {cancelModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-slate-900">
              Cancelar renovación de suscripción
            </h3>
            <p className="text-slate-600">
              Mantendrás tu acceso completo hasta el{" "}
              <strong>{formatShortDateCR(sub.currentPeriodEnd)}</strong>. Tu información e
              historial se conservarán según nuestra política de retención.
            </p>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Motivo opcional de cancelación..."
              rows={3}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 font-semibold cursor-pointer"
              >
                Conservar plan
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancelOrReactivate("CANCEL")}
                className="rounded-xl bg-red-600 px-4 py-2 font-bold text-white cursor-pointer"
              >
                Confirmar cancelación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SuscripcionPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        </div>
      }
    >
      <SuscripcionContent />
    </Suspense>
  );
}

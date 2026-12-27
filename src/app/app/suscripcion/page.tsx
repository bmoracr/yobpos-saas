"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, CreditCard, ShieldCheck, Loader2, Sparkles } from "lucide-react";
import { PAYMENT_PROVIDERS_SAAS, SAAS_PLANS } from "@/lib/constants";
import { formatCRC, formatShortDateCR } from "@/lib/format";
import type { SubscriptionDTO } from "@/types/pos";

function SuscripcionContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const highlightedPlan = searchParams.get("highlight");
  const [subscription, setSubscription] = useState<SubscriptionDTO | null>(null);
  const [usage, setUsage] = useState({ users: 0, products: 0 });
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [provider, setProvider] = useState<"TILOPAY" | "ONVOPAY" | "SINPE_MANUAL">("TILOPAY");
  const [sinpeReference, setSinpeReference] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingPlan, setUpdatingPlan] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [payments, setPayments] = useState<
    Array<{
      id: string;
      invoiceNumber: string;
      planCode: string;
      billingCycle: string;
      amountCrc: number;
      provider: string;
      reference: string;
      status: string;
      rejectionReason: string;
      createdAt: string;
    }>
  >([]);

  const loadSubscription = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/subscription");
      const data = await res.json();
      if (data.subscription) {
        setSubscription(data.subscription);
        setBillingCycle(data.subscription.billingCycle as "MONTHLY" | "ANNUAL");
        setProvider(
          data.subscription.paymentProvider as "TILOPAY" | "ONVOPAY" | "SINPE_MANUAL"
        );
      }
      if (data.usage) setUsage(data.usage);
      if (Array.isArray(data.payments)) setPayments(data.payments);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubscription();
  }, [loadSubscription]);

  async function handleSelectPlan(planCode: "EMPRENDEDOR" | "PROFESIONAL" | "EMPRESARIAL") {
    setUpdatingPlan(planCode);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/subscription", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode,
          billingCycle,
          paymentProvider: provider,
          sinpeReference: provider === "SINPE_MANUAL" ? sinpeReference : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo actualizar la suscripción.");
      } else {
        setSubscription(data.subscription);
        setMessage(
          data.message ||
            `Solicitud para el plan ${planCode} registrada en verificación.`
        );
        setSinpeReference("");
        await loadSubscription();
        router.refresh();
      }
    } finally {
      setUpdatingPlan(null);
    }
  }

  if (loading || !subscription) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando estado de suscripción...</span>
      </div>
    );
  }

  const userPct = Math.min(100, Math.round((usage.users / subscription.maxUsers) * 100));
  const prodPct = Math.min(100, Math.round((usage.products / subscription.maxProducts) * 100));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Suscripción y Plan Comercial
        </h1>
        <p className="text-xs text-slate-500">
          Administra tu plan en colones, límites de usuarios y método de cobro preferido en Costa Rica.
        </p>
      </div>

      {/* Estado actual */}
      <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-3">
        <div>
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
              subscription.status === "ACTIVE"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {subscription.status === "ACTIVE" ? "Suscripción Activa" : "Prueba Gratuita (14 días)"}
          </span>
          <h2 className="mt-2 text-xl font-extrabold text-slate-900">
            Plan {subscription.planCode}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Monto: <strong>{formatCRC(subscription.priceCrc)}</strong> (
            {subscription.billingCycle === "ANNUAL" ? "Anual" : "Mensual"}) · Vence:{" "}
            {formatShortDateCR(subscription.currentPeriodEnd)}
          </p>
        </div>

        <div className="space-y-3 lg:col-span-2">
          <div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-700">Usuarios / Cajeros activos</span>
              <span className="text-slate-900">
                {usage.users} / {subscription.maxUsers}
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${userPct}%` }} />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-700">Productos activos en catálogo</span>
              <span className="text-slate-900">
                {usage.products} / {subscription.maxProducts}
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-sky-600" style={{ width: `${prodPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Selector pasarela CR y ciclo */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Método de Cobro Recurrente
            </h3>
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setBillingCycle("MONTHLY")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                billingCycle === "MONTHLY" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              Pago Mensual
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle("ANNUAL")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                billingCycle === "ANNUAL"
                  ? "bg-white text-emerald-700 shadow-sm"
                  : "text-slate-600"
              }`}
            >
              Pago Anual (2 meses gratis)
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {PAYMENT_PROVIDERS_SAAS.map((prov) => (
            <button
              key={prov.code}
              type="button"
              onClick={() => setProvider(prov.code)}
              className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                provider === prov.code
                  ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                  : "border-slate-200 hover:bg-slate-50"
              }`}
            >
              <p className="text-xs font-bold text-slate-900">{prov.name}</p>
              <p className="mt-1 text-[11px] text-slate-600">{prov.description}</p>
            </button>
          ))}
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-sky-50 p-3 text-xs text-sky-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <span>
            Elige tu método de cobro preferido en Costa Rica (<strong>Tilopay</strong>,{" "}
            <strong>OnvoPay</strong> o <strong>SINPE Móvil mensual o anual</strong>). Los cambios de plan
            ajustan tus límites al instante. Incluye <strong>₡0 instalación</strong>,{" "}
            <strong>comprobantes ilimitados</strong> y <strong>1 acceso Contador gratis</strong>.
          </span>
        </div>

        {provider === "SINPE_MANUAL" && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-2">
            <p className="font-semibold text-emerald-950">
              Pago {billingCycle === "ANNUAL" ? "anual (2 meses gratis)" : "mensual sin tarjeta"} por SINPE Móvil
            </p>
            <input
              type="text"
              value={sinpeReference}
              onChange={(e) => setSinpeReference(e.target.value)}
              placeholder="Número de comprobante SINPE (opcional para activación inmediata)"
              className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none sm:max-w-md"
            />
          </div>
        )}
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {highlightedPlan && highlightedPlan !== subscription.planCode && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-950">
          <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Selecciona el{" "}
            <strong>
              {highlightedPlan === "EMPRESARIAL"
                ? "Plan Empresarial"
                : "Plan Profesional"}
            </strong>{" "}
            abajo para desbloquear de inmediato la función que acabas de explorar.
          </span>
        </div>
      )}

      {/* Tarjetas de planes */}
      <div className="grid gap-5 lg:grid-cols-3">
        {SAAS_PLANS.map((plan) => {
          const isCurrent =
            subscription.planCode === plan.code &&
            subscription.billingCycle === billingCycle;
          const isRecommendedTarget =
            highlightedPlan === plan.code && subscription.planCode !== plan.code;
          const price =
            billingCycle === "ANNUAL" ? plan.annualPriceCrc : plan.monthlyPriceCrc;

          return (
            <div
              key={plan.code}
              className={`relative flex flex-col justify-between rounded-2xl border bg-white p-6 ${
                isRecommendedTarget
                  ? "border-amber-500 ring-2 ring-amber-400 shadow-lg"
                  : plan.highlight
                  ? "border-emerald-500 shadow-md"
                  : "border-slate-200"
              }`}
            >
              <div>
                {isRecommendedTarget && (
                  <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    <Sparkles className="h-3 w-3" />
                    <span>Recomendado para desbloquear</span>
                  </span>
                )}
                <h3 className="text-base font-bold text-slate-900">{plan.name}</h3>
                <p className="mt-1 text-xs text-slate-500">{plan.tagline}</p>

                <p className="mt-4 text-3xl font-extrabold text-slate-900">
                  {formatCRC(price)}
                  <span className="text-xs font-medium text-slate-500">
                    /{billingCycle === "ANNUAL" ? "año" : "mes"}
                  </span>
                </p>

                <ul className="mt-5 space-y-2">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs text-slate-700">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={updatingPlan !== null}
                onClick={() => handleSelectPlan(plan.code)}
                className={`mt-6 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                  isCurrent
                    ? "border border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                {updatingPlan === plan.code && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {isCurrent ? "Plan Activo (Renovar)" : "Cambiar a este Plan"}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Historial real de comprobantes y facturas */}
      {payments.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">
              Historial de Comprobantes y Pagos ({payments.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Factura / Fecha</th>
                  <th className="px-4 py-2.5">Plan / Ciclo</th>
                  <th className="px-4 py-2.5">Método / Referencia</th>
                  <th className="px-4 py-2.5">Monto</th>
                  <th className="px-4 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono font-semibold text-slate-800">
                        {p.invoiceNumber || "-"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatShortDateCR(p.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-700">
                      {p.planCode} ({p.billingCycle})
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {p.provider} {p.reference ? `· ${p.reference}` : ""}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      {formatCRC(p.amountCrc)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          p.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : p.status === "REJECTED"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {p.status === "APPROVED"
                          ? "Aprobado"
                          : p.status === "REJECTED"
                            ? "Rechazado"
                            : p.status === "REFUNDED"
                              ? "Reembolsado"
                              : "Pendiente verificación"}
                      </span>
                      {p.rejectionReason && (
                        <p className="mt-0.5 text-[10px] text-red-600">
                          {p.rejectionReason}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
        <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
          <span>Cargando estado de suscripción...</span>
        </div>
      }
    >
      <SuscripcionContent />
    </Suspense>
  );
}

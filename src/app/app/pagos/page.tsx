"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CreditCard,
  Loader2,
  Plus,
  Printer,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { formatCRC, formatDateCR, formatShortDateCR } from "@/lib/format";
import {
  PAYMENT_REQUEST_STATUS_META,
  type SubscriptionRuleEvaluation,
} from "@/lib/billing-engine";

interface BillingSummaryResponse {
  financialSummary: {
    pendingBalanceCrc: number;
    creditBalanceCrc: number;
    nextPaymentAmountCrc: number;
    dueDate: string | null;
    gracePeriodEndsAt: string | null;
    isOverdue: boolean;
    daysOverdue: number;
    lastPayment: { amountCrc: number; createdAt: string; documentNumber: string } | null;
    totalPaidCrc: number;
    approvedCount: number;
    unreadNotifications: number;
  };
  subscription: {
    planCode: string;
    billingCycle: "MONTHLY" | "ANNUAL";
    priceCrc: number;
    financialStatus: string;
  } | null;
  rules: SubscriptionRuleEvaluation | null;
  permissions: { canManageMethods: boolean; canRequestPayment: boolean };
  paymentMethods: Array<{
    id: string;
    provider: string;
    label: string;
    holderName: string;
    accountMask: string;
    last4: string;
    isDefault: boolean;
    isActive: boolean;
  }>;
  payments: Array<{
    id: string;
    transactionId: string | null;
    documentNumber: string;
    invoiceNumber: string;
    concept: string;
    planCode: string;
    billingCycle: string;
    provider: string;
    amountCrc: number;
    discountCrc: number;
    creditAppliedCrc: number;
    status: string;
    periodStart: string | null;
    periodEnd: string | null;
    createdAt: string;
  }>;
  paymentRequests: Array<{
    id: string;
    requestType: string;
    planCode: string;
    billingCycle: string;
    provider: string;
    reference: string;
    totalDueCrc: number;
    creditAppliedCrc: number;
    status: string;
    rejectionReason: string;
    createdAt: string;
  }>;
  creditLedger: Array<{
    id: string;
    operationId: string;
    type: string;
    documentType: string;
    amountCrc: number;
    balanceAfterCrc: number;
    description: string;
    createdAt: string;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    description: string;
    priority: string;
    isRead: boolean;
    createdAt: string;
  }>;
}

export default function PagosYFacturacionPage() {
  const [data, setData] = useState<BillingSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [methodModal, setMethodModal] = useState(false);
  const [mForm, setMForm] = useState({
    provider: "SINPE_MANUAL",
    label: "",
    holderName: "",
    accountMask: "",
    last4: "",
    isDefault: true,
  });

  // Renovación
  const [renewCycle, setRenewCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [renewRef, setRenewRef] = useState("");
  const [applyCredit, setApplyCredit] = useState(true);
  const [renewQuote, setRenewQuote] = useState<{
    subtotalCrc: number;
    discountCrc: number;
    taxCrc: number;
    creditAppliedCrc: number;
    totalDueCrc: number;
    periodEnd: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing/summary");
      const json = await res.json();
      if (res.ok) {
        setData(json);
        if (json.subscription?.billingCycle) {
          setRenewCycle(json.subscription.billingCycle);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSimulateRenewal() {
    if (!data?.subscription) return;
    setBusy(true);
    try {
      const res = await fetch("/api/subscription/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "RENEWAL",
          targetPlanCode: data.subscription.planCode,
          targetBillingCycle: renewCycle,
          applyAvailableCredit: applyCredit,
        }),
      });
      const json = await res.json();
      if (res.ok) setRenewQuote(json.simulation);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitRenewal() {
    if (!data?.subscription) return;
    const defaultMethod =
      data.paymentMethods.find((m) => m.isDefault && m.isActive) ||
      data.paymentMethods.find((m) => m.isActive);
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/billing/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: "RENEWAL",
          planCode: data.subscription.planCode,
          billingCycle: renewCycle,
          paymentMethodId: defaultMethod?.id || null,
          reference: renewRef,
          applyAvailableCredit: applyCredit,
          idempotencyKey: `REN-${data.subscription.planCode}-${renewCycle}-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "No se pudo enviar la solicitud." });
      } else {
        setRenewRef("");
        setRenewQuote(null);
        setMsg({
          type: "ok",
          text: "Solicitud de renovación enviada para revisión administrativa.",
        });
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMethod(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/billing/methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mForm),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "No se pudo guardar el método." });
      } else {
        setMethodModal(false);
        setMForm({
          provider: "SINPE_MANUAL",
          label: "",
          holderName: "",
          accountMask: "",
          last4: "",
          isDefault: true,
        });
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSetDefault(id: string) {
    await fetch(`/api/billing/methods/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true, isActive: true }),
    });
    await load();
  }

  async function handleDeleteMethod(id: string) {
    if (!window.confirm("¿Eliminar este método de pago?")) return;
    await fetch(`/api/billing/methods/${id}`, { method: "DELETE" });
    await load();
  }

  async function handleCancelRequest(id: string) {
    if (!window.confirm("¿Cancelar esta solicitud de pago pendiente?")) return;
    const res = await fetch(`/api/billing/requests/${id}`, { method: "PATCH" });
    if (res.ok) {
      setMsg({ type: "ok", text: "Solicitud cancelada y saldo restituido si aplicaba." });
      await load();
    }
  }

  async function handleMarkAllRead() {
    await fetch("/api/billing/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    await load();
  }

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
      </div>
    );
  }
  if (!data) return null;

  const fs = data.financialSummary;
  const rules = data.rules;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pagos y Facturación</h1>
          <p className="text-xs text-slate-500">
            Resumen financiero, métodos de pago, renovaciones, comprobantes y saldo a
            favor.
          </p>
        </div>
        <Link
          href="/app/suscripcion"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Ver mi plan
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

      {/* Resumen Financiero */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Saldo pendiente</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatCRC(fs.pendingBalanceCrc)}
          </p>
          {fs.isOverdue && (
            <p className="text-[11px] font-bold text-red-600">
              {fs.daysOverdue} día(s) de atraso
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Saldo a favor</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {formatCRC(fs.creditBalanceCrc)}
          </p>
          <p className="text-[11px] text-slate-400">Aplicable a renovaciones/upgrades</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Próximo vencimiento</p>
          <p className="mt-1 text-lg font-extrabold text-slate-900">
            {fs.dueDate ? formatShortDateCR(fs.dueDate) : "-"}
          </p>
          <p className="text-[11px] text-slate-500">
            Cuota: {formatCRC(fs.nextPaymentAmountCrc)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Total pagado</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatCRC(fs.totalPaidCrc)}
          </p>
          <p className="text-[11px] text-slate-400">
            {fs.approvedCount} pago(s) confirmado(s)
          </p>
        </div>
      </div>

      {/* Notificaciones */}
      {data.notifications.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
              <Bell className="h-4 w-4 text-amber-600" />
              <span>Alertas y notificaciones ({fs.unreadNotifications} sin leer)</span>
            </p>
            {fs.unreadNotifications > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                Marcar todas leídas
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {data.notifications.slice(0, 5).map((n) => (
              <div
                key={n.id}
                className={`rounded-xl px-3 py-2 text-xs ${
                  n.isRead ? "bg-slate-50 text-slate-600" : "bg-amber-50 text-amber-950"
                }`}
              >
                <p className="font-bold">{n.title}</p>
                <p className="text-[11px]">{n.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Métodos de pago + Renovación */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Métodos de pago */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CreditCard className="h-4 w-4 text-emerald-600" />
              <span>Métodos de pago</span>
            </h2>
            {data.permissions.canManageMethods && (
              <button
                type="button"
                onClick={() => setMethodModal(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </button>
            )}
          </div>

          {data.paymentMethods.length === 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              No tienes ningún método de pago configurado. Agrega uno (SINPE,
              transferencia o pasarela) para poder enviar solicitudes de pago o
              renovación.
            </div>
          ) : (
            <div className="space-y-2">
              {data.paymentMethods.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {m.label}{" "}
                      {m.isDefault && (
                        <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          Predeterminado
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {m.provider} {m.accountMask ? `· ${m.accountMask}` : ""}{" "}
                      {m.last4 ? `···· ${m.last4}` : ""}
                    </p>
                  </div>
                  {data.permissions.canManageMethods && (
                    <div className="flex items-center gap-1.5">
                      {!m.isDefault && (
                        <button
                          type="button"
                          onClick={() => void handleSetDefault(m.id)}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold cursor-pointer"
                        >
                          Usar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteMethod(m.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Renovación de suscripción */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Wallet className="h-4 w-4 text-sky-600" />
            <span>Renovación de suscripción</span>
          </h2>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setRenewCycle("MONTHLY");
                setRenewQuote(null);
              }}
              className={`flex-1 rounded-xl border py-2 font-bold cursor-pointer ${
                renewCycle === "MONTHLY"
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200"
              }`}
            >
              Mensual
            </button>
            <button
              type="button"
              onClick={() => {
                setRenewCycle("ANNUAL");
                setRenewQuote(null);
              }}
              className={`flex-1 rounded-xl border py-2 font-bold cursor-pointer ${
                renewCycle === "ANNUAL"
                  ? "border-emerald-700 bg-emerald-700 text-white"
                  : "border-slate-200"
              }`}
            >
              Anual
            </button>
          </div>

          {fs.creditBalanceCrc > 0 && (
            <label className="flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={applyCredit}
                onChange={(e) => {
                  setApplyCredit(e.target.checked);
                  setRenewQuote(null);
                }}
              />
              <span>Aplicar saldo a favor ({formatCRC(fs.creditBalanceCrc)})</span>
            </label>
          )}

          <input
            value={renewRef}
            onChange={(e) => setRenewRef(e.target.value)}
            placeholder="Número de comprobante SINPE / Transferencia (opcional)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />

          {renewQuote && (
            <div className="space-y-1 rounded-xl bg-slate-50 p-3">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCRC(renewQuote.subtotalCrc)}</span>
              </div>
              {renewQuote.creditAppliedCrc > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Saldo aplicado</span>
                  <span>-{formatCRC(renewQuote.creditAppliedCrc)}</span>
                </div>
              )}
              <div className="flex justify-between font-extrabold text-slate-900">
                <span>Total por pagar</span>
                <span>{formatCRC(renewQuote.totalDueCrc)}</span>
              </div>
              <p className="text-[10px] text-slate-500">
                Nueva vigencia hasta: {formatShortDateCR(renewQuote.periodEnd)}
              </p>
            </div>
          )}

          {rules && !rules.canSubmitPaymentRequest && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
              {rules.paymentBlockedReason}
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSimulateRenewal()}
              className="rounded-xl border border-slate-300 px-4 py-2 font-semibold cursor-pointer"
            >
              Simular monto
            </button>
            <button
              type="button"
              disabled={
                busy ||
                !data.permissions.canRequestPayment ||
                !rules?.canSubmitPaymentRequest
              }
              onClick={() => void handleSubmitRenewal()}
              className="flex-1 rounded-xl bg-slate-900 py-2 font-bold text-white disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
            >
              Enviar solicitud de renovación
            </button>
          </div>
        </div>
      </div>

      {/* Historial de Solicitudes de Pago */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Historial de Solicitudes de Pago ({data.paymentRequests.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Fecha / Tipo</th>
                <th className="px-4 py-2.5">Plan / Método</th>
                <th className="px-4 py-2.5">Monto</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.paymentRequests.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Sin solicitudes registradas.
                  </td>
                </tr>
              ) : (
                data.paymentRequests.map((r) => {
                  const meta =
                    PAYMENT_REQUEST_STATUS_META[r.status] ||
                    PAYMENT_REQUEST_STATUS_META.PENDING;
                  return (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900">{r.requestType}</p>
                        <p className="text-[10px] text-slate-500">
                          {formatDateCR(r.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        {r.planCode} ({r.billingCycle})
                        <p className="text-[10px] text-slate-500">
                          {r.provider} {r.reference ? `· ${r.reference}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 font-bold">
                        {formatCRC(r.totalDueCrc)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                        {r.rejectionReason && (
                          <p className="mt-0.5 text-[10px] text-red-600">
                            {r.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {r.status === "PENDING" && data.permissions.canRequestPayment && (
                          <button
                            type="button"
                            onClick={() => void handleCancelRequest(r.id)}
                            className="rounded-lg border border-red-200 px-2.5 py-1 text-[10px] font-bold text-red-700 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historial de Pagos Confirmados */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Historial de Pagos y Documentos ({data.payments.length})
          </h2>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Imprimir
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Transacción / Doc.</th>
                <th className="px-4 py-2.5">Concepto / Plan</th>
                <th className="px-4 py-2.5">Método</th>
                <th className="px-4 py-2.5">Monto / Saldo</th>
                <th className="px-4 py-2.5">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    Aún no hay pagos confirmados.
                  </td>
                </tr>
              ) : (
                data.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-mono font-semibold text-slate-800">
                        {p.transactionId || p.invoiceNumber || "-"}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {formatShortDateCR(p.createdAt)}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-slate-900">{p.concept}</p>
                      <p className="text-[10px] text-slate-500">
                        {p.planCode} ({p.billingCycle})
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{p.provider}</td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      {formatCRC(p.amountCrc)}
                      {p.creditAppliedCrc > 0 && (
                        <p className="text-[10px] font-normal text-emerald-700">
                          Saldo: -{formatCRC(p.creditAppliedCrc)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movimientos de Saldo a Favor */}
      {data.creditLedger.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">
              Movimientos de Saldo a Favor ({data.creditLedger.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Fecha / OP</th>
                  <th className="px-4 py-2.5">Tipo</th>
                  <th className="px-4 py-2.5">Descripción</th>
                  <th className="px-4 py-2.5 text-right">Monto</th>
                  <th className="px-4 py-2.5 text-right">Saldo final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.creditLedger.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5">
                      <p>{formatShortDateCR(c.createdAt)}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {c.operationId}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{c.type}</td>
                    <td className="px-4 py-2.5 text-slate-600">{c.description}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-bold ${
                        c.amountCrc >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {c.amountCrc >= 0 ? "+" : ""}
                      {formatCRC(c.amountCrc)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                      {formatCRC(c.balanceAfterCrc)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Agregar Método de Pago */}
      {methodModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Agregar método de pago
              </h3>
              <button
                type="button"
                onClick={() => setMethodModal(false)}
                className="rounded-lg p-1 text-slate-400 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddMethod} className="space-y-3">
              <div>
                <label className="mb-1 block font-semibold">Tipo</label>
                <select
                  value={mForm.provider}
                  onChange={(e) => setMForm({ ...mForm, provider: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="SINPE_MANUAL">SINPE Móvil</option>
                  <option value="BANK_TRANSFER">Transferencia bancaria</option>
                  <option value="TILOPAY">Tilopay (Tarjeta)</option>
                  <option value="ONVOPAY">OnvoPay (Tarjeta)</option>
                </select>
              </div>
              <input
                required
                placeholder="Etiqueta (ej: SINPE Negocio / Cuenta BCR)"
                value={mForm.label}
                onChange={(e) => setMForm({ ...mForm, label: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                placeholder="Nombre del titular"
                value={mForm.holderName}
                onChange={(e) => setMForm({ ...mForm, holderName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                placeholder="Teléfono SINPE o IBAN enmascarado (sin tarjeta completa)"
                value={mForm.accountMask}
                onChange={(e) => setMForm({ ...mForm, accountMask: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={mForm.isDefault}
                  onChange={(e) =>
                    setMForm({ ...mForm, isDefault: e.target.checked })
                  }
                />
                <span>Establecer como método predeterminado</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-slate-900 py-2.5 font-bold text-white cursor-pointer"
              >
                Guardar método
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

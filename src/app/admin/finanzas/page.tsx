"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import { formatCRC, formatDateCR, formatShortDateCR } from "@/lib/format";
import { SUBSCRIPTION_FINANCIAL_STATUS_META } from "@/lib/platform-rbac";

interface FinanceData {
  summary: {
    mrrCrc: number;
    arrCrc: number;
    monthlyRevenueCrc: number;
    annualRevenueCrc: number;
    upToDateCount: number;
    trialCount: number;
    pendingPaymentCount: number;
    graceCount: number;
    overdueCount: number;
    cancelledCount: number;
    pendingVerificationCount: number;
    defaultGraceDays: number;
    autoSuspendOverdue: boolean;
  };
  upcomingExpirations: Array<{
    tenantId: string;
    tenantName: string;
    planCode: string;
    financialStatus: string;
    currentPeriodEnd: string;
    daysLeft: number;
    priceCrc: number;
  }>;
  payments: Array<{
    id: string;
    invoiceNumber: string;
    tenantId: string;
    planCode: string;
    billingCycle: string;
    amountCrc: number;
    provider: string;
    reference: string;
    receiptNote: string;
    status: string;
    dueDate: string;
    verifiedByName: string;
    rejectionReason: string;
    createdAt: string;
    tenant: { id: string; name: string; email: string; operationalStatus: string };
  }>;
  portfolio: Array<{
    id: string;
    name: string;
    operationalStatus: string;
    planCode: string;
    financialStatus: string;
    billingCycle: string;
    priceCrc: number;
    creditBalanceCrc?: number;
    currentPeriodEnd: string | null;
    gracePeriodEndsAt: string | null;
  }>;
  paymentRequests?: Array<{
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
    tenant: { id: string; name: string };
  }>;
  creditLedger?: Array<{
    id: string;
    operationId: string;
    type: string;
    amountCrc: number;
    balanceAfterCrc: number;
    description: string;
    createdAt: string;
    tenant: { name: string };
  }>;
  billingPolicy?: {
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
  };
  totalCreditBalanceCrc?: number;
}

export default function AdminFinanzasPage() {
  const [data, setData] = useState<FinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"payments" | "requests" | "credits" | "portfolio" | "policy">(
    "requests"
  );
  const [creditForm, setCreditForm] = useState({
    tenantId: "",
    amountCrc: 5000,
    documentType: "COMMERCIAL_CREDIT",
    description: "",
  });
  const [policyForm, setPolicyForm] = useState<NonNullable<FinanceData["billingPolicy"]> | null>(
    null
  );
  const [statusFilter, setStatusFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    tenantId: "",
    planCode: "PROFESIONAL",
    billingCycle: "MONTHLY",
    amountCrc: 22000,
    provider: "SINPE_MANUAL",
    reference: "",
    receiptNote: "",
    autoApprove: true,
    reactivateTenant: true,
  });

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/admin/finance${qs}`);
      const json = await res.json();
      if (res.ok) {
        setData(json);
        if (json.billingPolicy) setPolicyForm(json.billingPolicy);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  async function handlePaymentAction(
    id: string,
    action: "APPROVE" | "REJECT" | "REFUND"
  ) {
    let rejectionReason = "";
    if (action === "REJECT") {
      rejectionReason =
        window.prompt("Indique el motivo del rechazo del comprobante:") || "";
      if (rejectionReason.trim().length < 3) return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/finance/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "REJECT" ? { action, rejectionReason } : { action }
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "Error actualizando pago." });
      } else {
        setFeedback({
          type: "ok",
          text: `Operación aplicada (${json.operationId}).`,
        });
        await loadFinance();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAutomation() {
    if (
      !window.confirm(
        "¿Ejecutar la revisión automática de vencimientos, períodos de gracia y suspensiones por mora?"
      )
    ) {
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/finance/automation", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "Error ejecutando flujo." });
      } else {
        setFeedback({
          type: "ok",
          text: `Automatización lista (${json.operationId}): ${json.movedToGrace.length} en gracia, ${json.markedOverdue.length} morosos, ${json.suspendedTenants.length} suspendidos.`,
        });
        await loadFinance();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amountCrc: Number(form.amountCrc),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: json.error || "No se pudo registrar." });
      } else {
        setCreateOpen(false);
        setFeedback({
          type: "ok",
          text: `Pago registrado (${json.operationId}).`,
        });
        await loadFinance();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-fuchsia-600" />
      </div>
    );
  }
  if (!data) return null;

  const s = data.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Finanzas y Pagos</h1>
          <p className="text-xs text-slate-500">
            Validación real de comprobantes, MRR, morosidad y automatización (gracia:{" "}
            <strong>{s.defaultGraceDays} días</strong>).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAutomation()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Ejecutar vencimientos</span>
          </button>
          <button
            type="button"
            onClick={() => void loadFinance()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!form.tenantId && data.portfolio[0]) {
                setForm((prev) => ({ ...prev, tenantId: data.portfolio[0].id }));
              }
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar pago</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${
            feedback.type === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">MRR Real</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            {formatCRC(s.mrrCrc)}
          </p>
          <p className="text-[11px] text-slate-400">ARR est.: {formatCRC(s.arrCrc)}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Ingresos del Mes</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatCRC(s.monthlyRevenueCrc)}
          </p>
          <p className="text-[11px] text-slate-400">
            Año: {formatCRC(s.annualRevenueCrc)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Cartera de Comercios</p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {s.upToDateCount} al día · {s.trialCount} prueba
          </p>
          <p className="text-[11px] text-amber-700">
            {s.pendingPaymentCount} pendientes · {s.graceCount} gracia · {s.overdueCount}{" "}
            morosos
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Por Verificar</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-600">
            {s.pendingVerificationCount}
          </p>
          <p className="text-[11px] text-slate-400">Comprobantes pendientes</p>
        </div>
      </div>

      {/* Alertas vencimientos */}
      {data.upcomingExpirations.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2">
          <p className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            <span>Próximos vencimientos y vencidos ({data.upcomingExpirations.length})</span>
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.upcomingExpirations.map((u) => (
              <div
                key={u.tenantId}
                className="rounded-xl bg-white px-3 py-2 text-xs ring-1 ring-amber-200"
              >
                <p className="font-bold text-slate-900">{u.tenantName}</p>
                <p className="text-[11px] text-slate-600">
                  {u.planCode} · {formatCRC(u.priceCrc)} ·{" "}
                  <strong className={u.daysLeft < 0 ? "text-red-600" : "text-amber-700"}>
                    {u.daysLeft < 0
                      ? `Vencido hace ${Math.abs(u.daysLeft)}d`
                      : `Vence en ${u.daysLeft}d`}
                  </strong>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap rounded-xl bg-slate-200/70 p-1 text-xs font-bold">
          {[
            { key: "requests" as const, label: `Solicitudes (${data.paymentRequests?.length || 0})` },
            { key: "payments" as const, label: `Pagos (${data.payments.length})` },
            { key: "credits" as const, label: "Saldos a favor" },
            { key: "portfolio" as const, label: `Cartera (${data.portfolio.length})` },
            { key: "policy" as const, label: "Políticas y Prorrateo" },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                tab === t.key ? "bg-slate-900 text-white" : "text-slate-600"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "payments" && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <option value="">Estado: Todos</option>
            <option value="PENDING_VERIFICATION">Pendientes verificación</option>
            <option value="APPROVED">Aprobados</option>
            <option value="REJECTED">Rechazados</option>
            <option value="REFUNDED">Reembolsados</option>
          </select>
        )}
      </div>

      {tab === "requests" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Comercio / Fecha</th>
                  <th className="px-4 py-3">Tipo / Plan</th>
                  <th className="px-4 py-3">Ref. / Método</th>
                  <th className="px-4 py-3">Total / Saldo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data.paymentRequests || data.paymentRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      Sin solicitudes de pago registradas.
                    </td>
                  </tr>
                ) : (
                  data.paymentRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{r.tenant.name}</p>
                        <p className="text-[10px] text-slate-500">{formatDateCR(r.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3">
                        {r.requestType} · {r.planCode} ({r.billingCycle})
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {r.provider} {r.reference ? `· ${r.reference}` : ""}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {formatCRC(r.totalDueCrc)}
                        {r.creditAppliedCrc > 0 && (
                          <p className="text-[10px] font-normal text-emerald-700">
                            Saldo: -{formatCRC(r.creditAppliedCrc)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold">
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {["PENDING", "IN_REVIEW"].includes(r.status) && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const res = await fetch(`/api/admin/finance/requests/${r.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "APPROVE" }),
                                  });
                                  const json = await res.json();
                                  setFeedback({
                                    type: res.ok ? "ok" : "err",
                                    text: res.ok
                                      ? `Solicitud aprobada (${json.operationId}).`
                                      : json.error || "Error aprobando.",
                                  });
                                  await loadFinance();
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                            >
                              Aprobar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                const reason = window.prompt("Motivo del rechazo:");
                                if (!reason || reason.trim().length < 3) return;
                                setBusy(true);
                                try {
                                  const res = await fetch(`/api/admin/finance/requests/${r.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ action: "REJECT", rejectionReason: reason }),
                                  });
                                  const json = await res.json();
                                  setFeedback({
                                    type: res.ok ? "ok" : "err",
                                    text: res.ok
                                      ? `Solicitud rechazada (${json.operationId}).`
                                      : json.error || "Error rechazando.",
                                  });
                                  await loadFinance();
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "credits" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Ajuste manual de saldo a favor / débito
              </h3>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                Total en saldos: {formatCRC(data.totalCreditBalanceCrc || 0)}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <select
                value={creditForm.tenantId}
                onChange={(e) => setCreditForm({ ...creditForm, tenantId: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2"
              >
                <option value="">Comercio...</option>
                {data.portfolio.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({formatCRC(t.creditBalanceCrc || 0)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={creditForm.amountCrc}
                onChange={(e) =>
                  setCreditForm({ ...creditForm, amountCrc: Number(e.target.value) })
                }
                placeholder="Monto (+ crédito / - débito)"
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                value={creditForm.description}
                onChange={(e) =>
                  setCreditForm({ ...creditForm, description: e.target.value })
                }
                placeholder="Motivo obligatorio..."
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
              <button
                type="button"
                disabled={busy || !creditForm.tenantId || creditForm.description.length < 5}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await fetch("/api/admin/finance/credits", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(creditForm),
                    });
                    const json = await res.json();
                    setFeedback({
                      type: res.ok ? "ok" : "err",
                      text: res.ok
                        ? `Ajuste aplicado (${json.operationId}).`
                        : json.error || "Error aplicando ajuste.",
                    });
                    if (res.ok) setCreditForm({ ...creditForm, description: "" });
                    await loadFinance();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                Aplicar ajuste
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Comercio / OP</th>
                  <th className="px-4 py-2.5">Tipo / Motivo</th>
                  <th className="px-4 py-2.5 text-right">Monto</th>
                  <th className="px-4 py-2.5 text-right">Saldo final</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data.creditLedger || data.creditLedger.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      Sin movimientos de saldo a favor aún.
                    </td>
                  </tr>
                ) : (
                  data.creditLedger.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-bold">{c.tenant.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">{c.operationId}</p>
                      </td>
                      <td className="px-4 py-2.5">{c.type} · {c.description}</td>
                      <td className={`px-4 py-2.5 text-right font-bold ${c.amountCrc >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                        {c.amountCrc >= 0 ? "+" : ""}{formatCRC(c.amountCrc)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold">{formatCRC(c.balanceAfterCrc)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === "policy" && policyForm ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
          <h3 className="text-sm font-bold text-slate-900">
            Políticas Comerciales y Motor de Prorrateo
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold">Duración mensual (días)</label>
              <input
                type="number"
                value={policyForm.monthlyDays}
                onChange={(e) => setPolicyForm({ ...policyForm, monthlyDays: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Duración anual (días)</label>
              <input
                type="number"
                value={policyForm.annualDays}
                onChange={(e) => setPolicyForm({ ...policyForm, annualDays: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Impuesto (%)</label>
              <input
                type="number"
                step="0.5"
                value={policyForm.taxRatePct}
                onChange={(e) => setPolicyForm({ ...policyForm, taxRatePct: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Ventana renovación (días antes)</label>
              <input
                type="number"
                value={policyForm.earlyRenewalWindowDays}
                onChange={(e) => setPolicyForm({ ...policyForm, earlyRenewalWindowDays: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold">Política reducción de plan</label>
              <select
                value={policyForm.downgradePolicy}
                onChange={(e) =>
                  setPolicyForm({
                    ...policyForm,
                    downgradePolicy: e.target.value as "END_OF_PERIOD" | "IMMEDIATE",
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              >
                <option value="END_OF_PERIOD">Al finalizar el período contratado</option>
                <option value="IMMEDIATE">Inmediato (con saldo a favor)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold">Días de gracia</label>
              <input
                type="number"
                value={policyForm.graceDays}
                onChange={(e) => setPolicyForm({ ...policyForm, graceDays: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={policyForm.allowEarlyRenewal}
                onChange={(e) => setPolicyForm({ ...policyForm, allowEarlyRenewal: e.target.checked })}
              />
              Permitir renovaciones anticipadas
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={policyForm.autoSuspendOverdue}
                onChange={(e) => setPolicyForm({ ...policyForm, autoSuspendOverdue: e.target.checked })}
              />
              Suspender automáticamente tras gracia
            </label>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const res = await fetch("/api/admin/finance/policy", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(policyForm),
                });
                const json = await res.json();
                setFeedback({
                  type: res.ok ? "ok" : "err",
                  text: res.ok ? `Política guardada (${json.operationId}).` : json.error || "Error guardando.",
                });
                await loadFinance();
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-xl bg-slate-900 px-5 py-2.5 font-bold text-white cursor-pointer"
          >
            Guardar políticas comerciales
          </button>
        </div>
      ) : tab === "payments" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Factura / Comercio</th>
                  <th className="px-4 py-3">Plan / Método</th>
                  <th className="px-4 py-3">Monto</th>
                  <th className="px-4 py-3">Referencia</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      No hay pagos registrados todavía.
                    </td>
                  </tr>
                ) : (
                  data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{p.tenant.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {p.invoiceNumber || "-"} · {formatDateCR(p.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {p.planCode} ({p.billingCycle})
                        <p className="text-[10px] text-slate-500">{p.provider}</p>
                      </td>
                      <td className="px-4 py-3 font-extrabold text-slate-900">
                        {formatCRC(p.amountCrc)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {p.reference || "-"}
                        {p.rejectionReason && (
                          <p className="text-[10px] text-red-600">{p.rejectionReason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            p.status === "APPROVED"
                              ? "bg-emerald-100 text-emerald-800"
                              : p.status === "REJECTED"
                                ? "bg-red-100 text-red-700"
                                : p.status === "REFUNDED"
                                  ? "bg-slate-200 text-slate-700"
                                  : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status === "PENDING_VERIFICATION" && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePaymentAction(p.id, "APPROVE")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Aprobar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handlePaymentAction(p.id, "REJECT")}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-red-700 cursor-pointer"
                            >
                              <XCircle className="h-3 w-3" />
                              Rechazar
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Comercio</th>
                  <th className="px-4 py-3">Plan / Ciclo</th>
                  <th className="px-4 py-3">Monto</th>
                  <th className="px-4 py-3">Situación Financiera</th>
                  <th className="px-4 py-3">Vencimiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.portfolio.map((row) => {
                  const meta =
                    SUBSCRIPTION_FINANCIAL_STATUS_META[row.financialStatus] ||
                    SUBSCRIPTION_FINANCIAL_STATUS_META.TRIAL;
                  return (
                    <tr key={row.id}>
                      <td className="px-4 py-3 font-bold text-slate-900">{row.name}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {row.planCode} ({row.billingCycle})
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {formatCRC(row.priceCrc)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.className}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {row.currentPeriodEnd
                          ? formatShortDateCR(row.currentPeriodEnd)
                          : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Registrar pago manual
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold">Comercio</label>
                <select
                  required
                  value={form.tenantId}
                  onChange={(e) => setForm({ ...form, tenantId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="">Seleccione un comercio...</option>
                  {data.portfolio.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold">Plan</label>
                  <select
                    value={form.planCode}
                    onChange={(e) => setForm({ ...form, planCode: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="EMPRENDEDOR">EMPRENDEDOR</option>
                    <option value="PROFESIONAL">PROFESIONAL</option>
                    <option value="EMPRESARIAL">EMPRESARIAL</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Ciclo</label>
                  <select
                    value={form.billingCycle}
                    onChange={(e) =>
                      setForm({ ...form, billingCycle: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="MONTHLY">Mensual</option>
                    <option value="ANNUAL">Anual</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Monto (₡)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={form.amountCrc}
                    onChange={(e) =>
                      setForm({ ...form, amountCrc: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Método</label>
                  <select
                    value={form.provider}
                    onChange={(e) => setForm({ ...form, provider: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="SINPE_MANUAL">SINPE Móvil</option>
                    <option value="BANK_TRANSFER">Transferencia</option>
                    <option value="CASH">Efectivo</option>
                    <option value="TILOPAY">Tilopay</option>
                    <option value="ONVOPAY">OnvoPay</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">Referencia / Comprobante</label>
                <input
                  value={form.reference}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.autoApprove}
                  onChange={(e) =>
                    setForm({ ...form, autoApprove: e.target.checked })
                  }
                />
                <span>Aprobar inmediatamente y extender vencimiento</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-5 py-2 font-bold text-white cursor-pointer"
                >
                  Guardar pago
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

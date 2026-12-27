"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Plus,
  Search,
  RefreshCw,
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
  Ban,
  Archive,
  PlayCircle,
  PauseCircle,
  CalendarClock,
  Layers,
  Users,
  ShieldAlert,
  Clock,
  Receipt,
  ScrollText,
  ExternalLink,
} from "lucide-react";
import { formatCRC, formatDateCR, formatShortDateCR } from "@/lib/format";
import {
  PLATFORM_AUDIT_ACTION_LABELS,
  SUBSCRIPTION_FINANCIAL_STATUS_META,
  TENANT_OPERATIONAL_STATUS_META,
} from "@/lib/platform-rbac";

interface TenantRow {
  id: string;
  name: string;
  legalName: string;
  businessType: string;
  taxId: string;
  email: string;
  phone: string;
  sinpePhone: string;
  haciendaMode: string;
  branchesCount: number;
  operationalStatus: string;
  financialStatus: string;
  displayStatus: string;
  suspendedAt: string | null;
  suspendedReason: string;
  archivedAt: string | null;
  lastActivityAt: string | null;
  createdAt: string;
  owner: { id: string; name: string; email: string } | null;
  subscription: {
    id: string;
    planCode: string;
    status: string;
    financialStatus: string;
    priceCrc: number;
    billingCycle: string;
    paymentProvider: string;
    trialEndsAt: string;
    currentPeriodEnd: string;
    gracePeriodEndsAt: string | null;
    cancelledAt: string | null;
    maxUsers: number;
    maxProducts: number;
    maxBranches: number;
  } | null;
  counts: {
    users: number;
    activeUsers: number;
    products: number;
    sales: number;
    openSessions: number;
    payments: number;
  };
}

interface PlanOption {
  code: string;
  name: string;
  monthlyPriceCrc: number;
  annualPriceCrc: number;
  maxUsers: number;
  maxProducts: number;
  maxBranches: number;
}

interface TenantDetail {
  tenant: TenantRow & {
    users: Array<{
      id: string;
      name: string;
      email: string | null;
      username: string | null;
      role: string;
      platformRole: string | null;
      isActive: boolean;
      createdAt: string;
    }>;
    subscriptionPayments: Array<{
      id: string;
      invoiceNumber: string;
      planCode: string;
      billingCycle: string;
      amountCrc: number;
      provider: string;
      reference: string;
      status: string;
      dueDate: string;
      paidAt: string | null;
      createdAt: string;
    }>;
    planHistory: Array<{
      id: string;
      fromPlanCode: string;
      toPlanCode: string;
      fromPriceCrc: number;
      toPriceCrc: number;
      billingCycle: string;
      changedByName: string;
      reason: string;
      createdAt: string;
    }>;
    _count: {
      products: number;
      sales: number;
      customers: number;
      cashSessions: number;
      backups: number;
    };
  };
  auditLogs: Array<{
    id: string;
    operationId: string;
    actorName: string;
    actorRole: string;
    action: string;
    summary: string;
    severity: string;
    result: string;
    createdAt: string;
  }>;
}

interface TenantsResponse {
  summary: {
    total: number;
    active: number;
    trial: number;
    pending: number;
    pendingPayment: number;
    overdue: number;
    suspended: number;
    cancelled: number;
    archived: number;
  };
  tenants: TenantRow[];
  availablePlans: PlanOption[];
}

export default function AdminTenantsPage() {
  const [data, setData] = useState<TenantsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filtros
  const [q, setQ] = useState("");
  const [opFilter, setOpFilter] = useState("");
  const [finFilter, setFinFilter] = useState("");
  const [planFilter, setPlanFilter] = useState("");

  // Modal Crear Comercio
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [form, setForm] = useState({
    name: "",
    legalName: "",
    businessType: "PULPERIA",
    taxId: "",
    email: "",
    phone: "",
    sinpePhone: "",
    branchesCount: 1,
    planCode: "EMPRENDEDOR",
    billingCycle: "MONTHLY",
    initialOperationalStatus: "TRIAL",
    initialFinancialStatus: "TRIAL",
    trialDays: 14,
    ownerName: "",
    ownerEmail: "",
    ownerPassword: "",
    seedStarterCatalog: true,
  });

  // Panel Ficha / Acciones
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TenantDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"actions" | "users" | "billing" | "audit">(
    "actions"
  );
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  // Inputs de acciones
  const [actionReason, setActionReason] = useState("");
  const [newPlanCode, setNewPlanCode] = useState("EMPRENDEDOR");
  const [newBillingCycle, setNewBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [newExpiration, setNewExpiration] = useState("");
  const [graceDays, setGraceDays] = useState(5);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (opFilter) params.set("operationalStatus", opFilter);
      if (finFilter) params.set("financialStatus", finFilter);
      if (planFilter) params.set("planCode", planFilter);

      const res = await fetch(`/api/admin/tenants?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo cargar la lista de comercios.");
        return;
      }
      setData(json);
    } catch {
      setError("Error de red consultando los comercios.");
    } finally {
      setLoading(false);
    }
  }, [q, opFilter, finFilter, planFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadTenants();
    }, 180);
    return () => clearTimeout(t);
  }, [loadTenants]);

  const loadDetail = useCallback(async (tenantId: string) => {
    setDetailLoading(true);
    setActionFeedback(null);
    try {
      const res = await fetch(`/api/admin/tenants/${tenantId}`);
      const json = await res.json();
      if (res.ok && json.tenant) {
        setDetail(json);
        setNewPlanCode(json.tenant.subscription?.planCode || "EMPRENDEDOR");
        setNewBillingCycle(
          (json.tenant.subscription?.billingCycle as "MONTHLY" | "ANNUAL") || "MONTHLY"
        );
        const exp = json.tenant.subscription?.currentPeriodEnd;
        setNewExpiration(exp ? new Date(exp).toISOString().slice(0, 10) : "");
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  function openDetail(tenantId: string) {
    setSelectedId(tenantId);
    setDetailTab("actions");
    setActionReason("");
    setActionFeedback(null);
    void loadDetail(tenantId);
  }

  async function handleCreateTenant(e: React.FormEvent) {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          branchesCount: Number(form.branchesCount) || 1,
          trialDays: Number(form.trialDays) || 14,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setCreateError(json.error || "No se pudo crear el comercio.");
        return;
      }
      setCreateOpen(false);
      setForm({
        name: "",
        legalName: "",
        businessType: "PULPERIA",
        taxId: "",
        email: "",
        phone: "",
        sinpePhone: "",
        branchesCount: 1,
        planCode: "EMPRENDEDOR",
        billingCycle: "MONTHLY",
        initialOperationalStatus: "TRIAL",
        initialFinancialStatus: "TRIAL",
        trialDays: 14,
        ownerName: "",
        ownerEmail: "",
        ownerPassword: "",
        seedStarterCatalog: true,
      });
      await loadTenants();
      if (json.tenant?.id) {
        openDetail(json.tenant.id);
      }
    } catch {
      setCreateError("Error de conexión al crear el comercio.");
    } finally {
      setCreating(false);
    }
  }

  async function runAction(
    payload: Record<string, unknown>,
    confirmText?: string
  ) {
    if (!selectedId) return;
    if (confirmText && !window.confirm(confirmText)) return;

    setActionBusy(true);
    setActionFeedback(null);
    try {
      const res = await fetch(`/api/admin/tenants/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionFeedback({
          type: "err",
          text: json.error || "No se pudo ejecutar la acción.",
        });
        return;
      }
      setActionFeedback({
        type: "ok",
        text: `Acción aplicada correctamente (${json.operationId}).`,
      });
      setActionReason("");
      await Promise.all([loadTenants(), loadDetail(selectedId)]);
    } catch {
      setActionFeedback({
        type: "err",
        text: "Error de conexión ejecutando la acción.",
      });
    } finally {
      setActionBusy(false);
    }
  }

  const summary = data?.summary;
  const tenants = data?.tenants || [];
  const plans = data?.availablePlans || [];

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Gestión Global de Comercios
          </h1>
          <p className="text-xs text-slate-500">
            Estados operativos y financieros independientes, ciclo de vida completo y auditoría
            por comercio.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTenants()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateError("");
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo comercio</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total", value: summary?.total ?? 0, tone: "text-slate-900" },
          { label: "Activos", value: summary?.active ?? 0, tone: "text-emerald-700" },
          { label: "En prueba", value: summary?.trial ?? 0, tone: "text-sky-700" },
          {
            label: "Pago pend. / Venc.",
            value: (summary?.pendingPayment ?? 0) + (summary?.overdue ?? 0),
            tone: "text-amber-700",
          },
          { label: "Suspendidos", value: summary?.suspended ?? 0, tone: "text-red-700" },
          { label: "Archivados", value: summary?.archived ?? 0, tone: "text-slate-600" },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <p className="text-[11px] font-semibold text-slate-500">{card.label}</p>
            <p className={`mt-1 text-2xl font-extrabold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, ID, cédula, correo o propietario..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-fuchsia-500 focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={opFilter}
          onChange={(e) => setOpFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">Estado operativo: Todos</option>
          <option value="ACTIVE">Activo</option>
          <option value="TRIAL">En prueba</option>
          <option value="PENDING">Pendiente</option>
          <option value="SUSPENDED">Suspendido</option>
          <option value="DISABLED">Desactivado temp.</option>
          <option value="ARCHIVED">Archivado</option>
        </select>

        <select
          value={finFilter}
          onChange={(e) => setFinFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">Situación de pago: Todas</option>
          <option value="UP_TO_DATE">Al día</option>
          <option value="TRIAL">En prueba</option>
          <option value="PENDING_PAYMENT">Pago pendiente</option>
          <option value="GRACE_PERIOD">En gracia</option>
          <option value="OVERDUE">Vencido</option>
          <option value="CANCELLED">Cancelado</option>
        </select>

        <select
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">Plan: Todos</option>
          {plans.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Tabla */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Comercio / ID</th>
                <th className="px-4 py-3">Propietario</th>
                <th className="px-4 py-3">Estado Operativo</th>
                <th className="px-4 py-3">Estado Financiero</th>
                <th className="px-4 py-3">Plan / Vencimiento</th>
                <th className="px-4 py-3">Usuarios / Suc.</th>
                <th className="px-4 py-3">Última actividad</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && tenants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-fuchsia-600" />
                  </td>
                </tr>
              ) : tenants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    No se encontraron comercios con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                tenants.map((t) => {
                  const opMeta =
                    TENANT_OPERATIONAL_STATUS_META[t.operationalStatus] ||
                    TENANT_OPERATIONAL_STATUS_META.ACTIVE;
                  const finMeta =
                    SUBSCRIPTION_FINANCIAL_STATUS_META[t.financialStatus] ||
                    SUBSCRIPTION_FINANCIAL_STATUS_META.TRIAL;

                  return (
                    <tr key={t.id} className="hover:bg-slate-50/75">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{t.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {t.id.slice(0, 12)}… · {t.businessType}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">
                          {t.owner?.name || "Sin asignar"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {t.owner?.email || t.email}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${opMeta.className}`}
                        >
                          {opMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold ${finMeta.className}`}
                        >
                          {finMeta.label}
                        </span>
                        {t.subscription?.gracePeriodEndsAt && (
                          <p className="mt-0.5 text-[10px] text-orange-700">
                            Gracia: {formatShortDateCR(t.subscription.gracePeriodEndsAt)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-800">
                          {t.subscription?.planCode || "EMPRENDEDOR"}{" "}
                          <span className="font-normal text-slate-500">
                            ({formatCRC(t.subscription?.priceCrc || 0)})
                          </span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Vence:{" "}
                          {t.subscription?.currentPeriodEnd
                            ? formatShortDateCR(t.subscription.currentPeriodEnd)
                            : "-"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <p>
                          <strong>{t.counts.activeUsers}</strong> usr · {t.branchesCount} suc
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {t.counts.sales} ventas · {t.counts.openSessions} cajas abiertas
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {t.lastActivityAt
                          ? formatDateCR(t.lastActivityAt)
                          : formatShortDateCR(t.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(t.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Administrar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Crear Comercio */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crear nuevo comercio"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Crear nuevo comercio
                </h2>
                <p className="text-xs text-slate-500">
                  Registra el comercio, su suscripción independiente y su usuario propietario.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTenant} className="mt-4 space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Nombre comercial *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Razón social
                  </label>
                  <input
                    value={form.legalName}
                    onChange={(e) => setForm({ ...form, legalName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Tipo de negocio
                  </label>
                  <select
                    value={form.businessType}
                    onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="PULPERIA">Pulpería / Minisúper</option>
                    <option value="ABARROTES">Abarrotes</option>
                    <option value="ROPA">Tienda de Ropa / Boutique</option>
                    <option value="GENERAL">Comercio General</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Cédula / Tax ID
                  </label>
                  <input
                    value={form.taxId}
                    onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                    placeholder="3-101-000000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Correo del comercio *
                  </label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Teléfono / SINPE
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) =>
                      setForm({ ...form, phone: e.target.value, sinpePhone: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <p className="font-bold text-slate-800">Plan y estados iniciales</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">Plan</label>
                    <select
                      value={form.planCode}
                      onChange={(e) => setForm({ ...form, planCode: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    >
                      {plans.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Estado operativo
                    </label>
                    <select
                      value={form.initialOperationalStatus}
                      onChange={(e) =>
                        setForm({ ...form, initialOperationalStatus: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="TRIAL">En prueba</option>
                      <option value="ACTIVE">Activo</option>
                      <option value="PENDING">Pendiente</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Estado financiero
                    </label>
                    <select
                      value={form.initialFinancialStatus}
                      onChange={(e) =>
                        setForm({ ...form, initialFinancialStatus: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="TRIAL">En prueba</option>
                      <option value="PENDING_PAYMENT">Pago pendiente</option>
                      <option value="UP_TO_DATE">Al día</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <p className="font-bold text-slate-800">Usuario Propietario</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Nombre completo *
                    </label>
                    <input
                      required
                      value={form.ownerName}
                      onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Correo *
                    </label>
                    <input
                      required
                      type="email"
                      value={form.ownerEmail}
                      onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-600">
                      Contraseña temporal *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={form.ownerPassword}
                      onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.seedStarterCatalog}
                    onChange={(e) =>
                      setForm({ ...form, seedStarterCatalog: e.target.checked })
                    }
                  />
                  <span>Incluir catálogo inicial editable según tipo de negocio</span>
                </label>
              </div>

              {createError && (
                <p className="rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700">
                  {createError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Crear comercio</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drawer / Modal de Ficha y Acciones */}
      {selectedId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ficha de comercio"
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-fuchsia-600 shrink-0" />
                  <h2 className="truncate text-base font-extrabold text-slate-900">
                    {detail?.tenant.name || "Cargando comercio..."}
                  </h2>
                </div>
                {detail && (
                  <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                    ID: {detail.tenant.id} · Alta:{" "}
                    {formatShortDateCR(detail.tenant.createdAt)}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Cerrar ficha"
                onClick={() => {
                  setSelectedId(null);
                  setDetail(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold">
              {[
                { key: "actions" as const, label: "Resumen y Acciones", icon: ShieldAlert },
                { key: "users" as const, label: "Usuarios", icon: Users },
                { key: "billing" as const, label: "Pagos y Planes", icon: Receipt },
                { key: "audit" as const, label: "Auditoría", icon: ScrollText },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setDetailTab(t.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 cursor-pointer ${
                      detailTab === t.key
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5 text-xs">
              {detailLoading || !detail ? (
                <div className="flex h-40 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-fuchsia-600" />
                </div>
              ) : (
                <>
                  {actionFeedback && (
                    <div
                      className={`mb-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 font-semibold ${
                        actionFeedback.type === "ok"
                          ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border border-red-200 bg-red-50 text-red-700"
                      }`}
                    >
                      {actionFeedback.type === "ok" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{actionFeedback.text}</span>
                    </div>
                  )}

                  {detailTab === "actions" && (
                    <div className="space-y-5">
                      {/* Estado actual */}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Estado Operativo
                          </p>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">
                            {TENANT_OPERATIONAL_STATUS_META[
                              detail.tenant.operationalStatus
                            ]?.label || detail.tenant.operationalStatus}
                          </p>
                          {detail.tenant.suspendedReason && (
                            <p className="mt-1 text-[11px] text-red-700">
                              Motivo: {detail.tenant.suspendedReason}
                            </p>
                          )}
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Estado Financiero
                          </p>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">
                            {SUBSCRIPTION_FINANCIAL_STATUS_META[
                              detail.tenant.subscription?.financialStatus || "TRIAL"
                            ]?.label || detail.tenant.subscription?.financialStatus}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-600">
                            Plan {detail.tenant.subscription?.planCode} · Vence{" "}
                            {detail.tenant.subscription?.currentPeriodEnd
                              ? formatShortDateCR(detail.tenant.subscription.currentPeriodEnd)
                              : "-"}
                          </p>
                        </div>
                      </div>

                      {/* Datos generales */}
                      <div className="grid gap-2 rounded-xl border border-slate-200 p-3.5 sm:grid-cols-3">
                        <div>
                          <p className="text-[10px] text-slate-400">Productos</p>
                          <p className="font-bold text-slate-900">
                            {detail.tenant._count.products}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">Ventas</p>
                          <p className="font-bold text-slate-900">
                            {detail.tenant._count.sales}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">Última actividad</p>
                          <p className="font-bold text-slate-900">
                            {detail.tenant.lastActivityAt
                              ? formatShortDateCR(detail.tenant.lastActivityAt)
                              : "Sin registro"}
                          </p>
                        </div>
                      </div>

                      {/* Motivo compartido */}
                      <div>
                        <label className="mb-1 block font-semibold text-slate-700">
                          Motivo / Nota administrativa (obligatorio para suspender, desactivar,
                          cancelar o archivar)
                        </label>
                        <input
                          value={actionReason}
                          onChange={(e) => setActionReason(e.target.value)}
                          placeholder="Ej: Pago pendiente superior a 5 días / Solicitud del propietario..."
                          className="w-full rounded-xl border border-slate-300 px-3 py-2"
                        />
                      </div>

                      {/* Acciones de ciclo de vida */}
                      <div className="space-y-2">
                        <p className="font-bold text-slate-800">Acciones de estado</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction({ action: "ENABLE", reason: actionReason })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Habilitar</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction({ action: "ACTIVATE", reason: actionReason })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                            <span>Activar</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction({ action: "REACTIVATE", reason: actionReason })
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Reactivar</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction(
                                {
                                  action: "DISABLE_TEMP",
                                  reason: actionReason || "Desactivación temporal administrativa",
                                },
                                "¿Desactivar temporalmente el acceso operativo de este comercio?"
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 font-bold text-white hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                            <span>Desactivar temp.</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction(
                                {
                                  action: "SUSPEND",
                                  reason: actionReason || "Suspensión administrativa",
                                },
                                "¿Suspender inmediatamente el acceso de los usuarios de este comercio?"
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Suspender</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction(
                                {
                                  action: "CANCEL_SUBSCRIPTION",
                                  reason:
                                    actionReason || "Cancelación administrativa de suscripción",
                                },
                                "¿Cancelar la suscripción financiera de este comercio?"
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2 font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Cancelar suscripción</span>
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction(
                                {
                                  action: "ARCHIVE",
                                  reason: actionReason || "Archivado administrativo",
                                },
                                "¿Archivar este comercio? Sus usuarios no podrán iniciar sesión."
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-700 px-3 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>Archivar</span>
                          </button>
                        </div>
                      </div>

                      {/* Cambiar plan */}
                      <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                        <p className="flex items-center gap-1.5 font-bold text-slate-800">
                          <Layers className="h-3.5 w-3.5 text-fuchsia-600" />
                          <span>Cambiar plan</span>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={newPlanCode}
                            onChange={(e) => setNewPlanCode(e.target.value)}
                            className="rounded-xl border border-slate-300 px-3 py-2"
                          >
                            {plans.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={newBillingCycle}
                            onChange={(e) =>
                              setNewBillingCycle(e.target.value as "MONTHLY" | "ANNUAL")
                            }
                            className="rounded-xl border border-slate-300 px-3 py-2"
                          >
                            <option value="MONTHLY">Mensual</option>
                            <option value="ANNUAL">Anual</option>
                          </select>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void runAction({
                                action: "CHANGE_PLAN",
                                planCode: newPlanCode,
                                billingCycle: newBillingCycle,
                                reason: actionReason,
                              })
                            }
                            className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                          >
                            Aplicar plan
                          </button>
                        </div>
                      </div>

                      {/* Vencimiento y período de gracia */}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                          <p className="flex items-center gap-1.5 font-bold text-slate-800">
                            <CalendarClock className="h-3.5 w-3.5 text-sky-600" />
                            <span>Modificar vencimiento</span>
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="date"
                              value={newExpiration}
                              onChange={(e) => setNewExpiration(e.target.value)}
                              className="flex-1 rounded-xl border border-slate-300 px-3 py-2"
                            />
                            <button
                              type="button"
                              disabled={actionBusy || !newExpiration}
                              onClick={() =>
                                void runAction({
                                  action: "UPDATE_EXPIRATION",
                                  currentPeriodEnd: `${newExpiration}T23:59:59.000Z`,
                                  reason: actionReason,
                                })
                              }
                              className="rounded-xl bg-sky-600 px-3 py-2 font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                            >
                              Guardar
                            </button>
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                          <p className="flex items-center gap-1.5 font-bold text-slate-800">
                            <Clock className="h-3.5 w-3.5 text-orange-600" />
                            <span>Conceder período de gracia</span>
                          </p>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={graceDays}
                              onChange={(e) => setGraceDays(Number(e.target.value) || 5)}
                              className="w-20 rounded-xl border border-slate-300 px-3 py-2"
                            />
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void runAction({
                                  action: "GRANT_GRACE",
                                  graceDays,
                                  reason: actionReason,
                                })
                              }
                              className="flex-1 rounded-xl bg-orange-500 px-3 py-2 font-bold text-white hover:bg-orange-600 disabled:opacity-50 cursor-pointer"
                            >
                              +{graceDays} días gracia
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {detailTab === "users" && (
                    <div className="space-y-2">
                      {detail.tenant.users.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                        >
                          <div>
                            <p className="font-bold text-slate-900">{u.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {u.email || u.username}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {u.role}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                u.isActive
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {u.isActive ? "Activo" : "Inactivo"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {detailTab === "billing" && (
                    <div className="space-y-5">
                      <div>
                        <h3 className="mb-2 font-bold text-slate-800">
                          Historial de pagos ({detail.tenant.subscriptionPayments.length})
                        </h3>
                        {detail.tenant.subscriptionPayments.length === 0 ? (
                          <p className="rounded-xl bg-slate-50 p-4 text-center text-slate-400">
                            Aún no hay pagos registrados para este comercio.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {detail.tenant.subscriptionPayments.map((p) => (
                              <div
                                key={p.id}
                                className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                              >
                                <div>
                                  <p className="font-bold text-slate-900">
                                    {formatCRC(p.amountCrc)} · {p.planCode} ({p.billingCycle})
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {p.provider} · Ref: {p.reference || "-"} ·{" "}
                                    {formatShortDateCR(p.createdAt)}
                                  </p>
                                </div>
                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                                  {p.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <h3 className="mb-2 font-bold text-slate-800">
                          Cambios de plan ({detail.tenant.planHistory.length})
                        </h3>
                        {detail.tenant.planHistory.length === 0 ? (
                          <p className="rounded-xl bg-slate-50 p-4 text-center text-slate-400">
                            Sin cambios de plan registrados.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {detail.tenant.planHistory.map((h) => (
                              <div
                                key={h.id}
                                className="rounded-xl border border-slate-200 p-3"
                              >
                                <p className="font-bold text-slate-900">
                                  {h.fromPlanCode} → {h.toPlanCode} ({h.billingCycle})
                                </p>
                                <p className="text-[10px] text-slate-500">
                                  {h.changedByName} · {h.reason || "Sin nota"} ·{" "}
                                  {formatDateCR(h.createdAt)}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {detailTab === "audit" && (
                    <div className="space-y-2">
                      {detail.auditLogs.length === 0 ? (
                        <p className="rounded-xl bg-slate-50 p-4 text-center text-slate-400">
                          Aún no hay operaciones administrativas auditadas para este comercio.
                        </p>
                      ) : (
                        detail.auditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="rounded-xl border border-slate-200 p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">
                                {PLATFORM_AUDIT_ACTION_LABELS[log.action] || log.action}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {log.operationId}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-700">{log.summary}</p>
                            <p className="mt-1 text-[10px] text-slate-500">
                              {log.actorName} ({log.actorRole}) · {formatDateCR(log.createdAt)}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

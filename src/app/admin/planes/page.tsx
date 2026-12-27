"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  X,
  AlertTriangle,
} from "lucide-react";
import { formatCRC, formatDateCR } from "@/lib/format";

interface PlanItem {
  id: string;
  code: string;
  name: string;
  tagline: string;
  monthlyPriceCrc: number;
  annualPriceCrc: number;
  maxUsers: number;
  maxProducts: number;
  maxBranches: number;
  maxStorageMb: number;
  trialDays: number;
  graceDays: number;
  promoLabel: string;
  promoDiscountPct: number;
  features: string[];
  isHighlight: boolean;
  isActive: boolean;
  isArchived: boolean;
  tenantsCount: number;
}

interface PlansResponse {
  plans: PlanItem[];
  history: Array<{
    id: string;
    fromPlanCode: string;
    toPlanCode: string;
    billingCycle: string;
    changedByName: string;
    reason: string;
    createdAt: string;
    tenant: { name: string };
  }>;
  availableFeatures: Array<{ key: string; label: string; defaultPlan: string }>;
}

export default function AdminPlanesPage() {
  const [data, setData] = useState<PlansResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [form, setForm] = useState({
    code: "",
    name: "",
    tagline: "",
    monthlyPriceCrc: 15000,
    annualPriceCrc: 150000,
    maxUsers: 4,
    maxProducts: 1000,
    maxBranches: 1,
    maxStorageMb: 256,
    trialDays: 14,
    graceDays: 5,
    promoLabel: "",
    promoDiscountPct: 0,
    isHighlight: false,
    features: [] as string[],
  });

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/plans");
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  function openCreate() {
    setEditingCode(null);
    setForm({
      code: "",
      name: "",
      tagline: "",
      monthlyPriceCrc: 15000,
      annualPriceCrc: 150000,
      maxUsers: 4,
      maxProducts: 1000,
      maxBranches: 1,
      maxStorageMb: 256,
      trialDays: 14,
      graceDays: 5,
      promoLabel: "",
      promoDiscountPct: 0,
      isHighlight: false,
      features: [],
    });
    setModalOpen(true);
  }

  function openEdit(p: PlanItem) {
    setEditingCode(p.code);
    setForm({
      code: p.code,
      name: p.name,
      tagline: p.tagline,
      monthlyPriceCrc: p.monthlyPriceCrc,
      annualPriceCrc: p.annualPriceCrc,
      maxUsers: p.maxUsers,
      maxProducts: p.maxProducts,
      maxBranches: p.maxBranches,
      maxStorageMb: p.maxStorageMb,
      trialDays: p.trialDays,
      graceDays: p.graceDays,
      promoLabel: p.promoLabel,
      promoDiscountPct: p.promoDiscountPct,
      isHighlight: p.isHighlight,
      features: [...p.features],
    });
    setModalOpen(true);
  }

  function toggleFeature(key: string) {
    setForm((prev) => ({
      ...prev,
      features: prev.features.includes(key)
        ? prev.features.filter((f) => f !== key)
        : [...prev.features, key],
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const url = editingCode
        ? `/api/admin/plans/${encodeURIComponent(editingCode)}`
        : "/api/admin/plans";
      const method = editingCode ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "No se pudo guardar." });
      } else {
        setModalOpen(false);
        setMsg({ type: "ok", text: `Plan guardado (${json.operationId}).` });
        await loadPlans();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(plan: PlanItem) {
    if (!window.confirm(`¿Eliminar el plan "${plan.name}"?`)) return;
    setMsg(null);
    const res = await fetch(`/api/admin/plans/${encodeURIComponent(plan.code)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error || "No se pudo eliminar." });
    } else {
      setMsg({ type: "ok", text: `Plan eliminado (${json.operationId}).` });
      await loadPlans();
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Planes y Suscripciones
          </h1>
          <p className="text-xs text-slate-500">
            Configuración dinámica en base de datos de precios, límites, promociones y
            funcionalidades por plan.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo plan</span>
        </button>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${
            msg.type === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {msg.type === "err" && <AlertTriangle className="h-4 w-4" />}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {data.plans.map((p) => (
          <div
            key={p.id}
            className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
              p.isHighlight ? "border-fuchsia-400 ring-1 ring-fuchsia-200" : "border-slate-200"
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-bold text-slate-400">
                    {p.code}
                  </span>
                  <h2 className="text-base font-extrabold text-slate-900">{p.name}</h2>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                  {p.tenantsCount} comercio{p.tenantsCount === 1 ? "" : "s"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">{p.tagline}</p>

              <p className="mt-4 text-2xl font-extrabold text-slate-900">
                {formatCRC(p.monthlyPriceCrc)}
                <span className="text-xs font-normal text-slate-500">/mes</span>
              </p>
              <p className="text-[11px] text-slate-500">
                Anual: {formatCRC(p.annualPriceCrc)} · Prueba: {p.trialDays}d · Gracia:{" "}
                {p.graceDays}d
              </p>

              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] font-semibold text-slate-700">
                <span>Usuarios: {p.maxUsers}</span>
                <span>Productos: {p.maxProducts}</span>
                <span>Sucursales: {p.maxBranches}</span>
                <span>Almacén: {p.maxStorageMb} MB</span>
              </div>

              <p className="mt-3 text-[11px] font-bold text-slate-500">
                {p.features.length} módulo(s) habilitados
              </p>
            </div>

            <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => openEdit(p)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Editar</span>
              </button>
              <button
                type="button"
                disabled={p.tenantsCount > 0}
                onClick={() => void handleDelete(p)}
                title={
                  p.tenantsCount > 0
                    ? "En uso por comercios activos"
                    : "Eliminar plan sin uso"
                }
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Historial de cambios de planes */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Historial Global de Cambios de Plan
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Fecha</th>
                <th className="px-4 py-2.5">Comercio</th>
                <th className="px-4 py-2.5">Cambio</th>
                <th className="px-4 py-2.5">Responsable / Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.history.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    Sin cambios registrados todavía.
                  </td>
                </tr>
              ) : (
                data.history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 text-slate-500">
                      {formatDateCR(h.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      {h.tenant.name}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-700">
                      {h.fromPlanCode} → {h.toPlanCode} ({h.billingCycle})
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {h.changedByName || "Sistema"} · {h.reason}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal crear / editar */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editingCode ? `Editar plan ${editingCode}` : "Crear nuevo plan"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                {!editingCode && (
                  <div>
                    <label className="mb-1 block font-semibold">Código único *</label>
                    <input
                      required
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      placeholder="EJ: PLUS_CR"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono uppercase"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block font-semibold">Nombre *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Precio mensual (₡)</label>
                  <input
                    type="number"
                    required
                    value={form.monthlyPriceCrc}
                    onChange={(e) =>
                      setForm({ ...form, monthlyPriceCrc: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Precio anual (₡)</label>
                  <input
                    type="number"
                    required
                    value={form.annualPriceCrc}
                    onChange={(e) =>
                      setForm({ ...form, annualPriceCrc: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Límite usuarios</label>
                  <input
                    type="number"
                    value={form.maxUsers}
                    onChange={(e) =>
                      setForm({ ...form, maxUsers: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Límite productos</label>
                  <input
                    type="number"
                    value={form.maxProducts}
                    onChange={(e) =>
                      setForm({ ...form, maxProducts: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Límite sucursales</label>
                  <input
                    type="number"
                    value={form.maxBranches}
                    onChange={(e) =>
                      setForm({ ...form, maxBranches: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold">Días de gracia</label>
                  <input
                    type="number"
                    value={form.graceDays}
                    onChange={(e) =>
                      setForm({ ...form, graceDays: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <p className="mb-2 font-bold text-slate-800">
                  Funcionalidades habilitadas en este plan
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.availableFeatures.map((feat) => {
                    const active = form.features.includes(feat.key);
                    return (
                      <button
                        key={feat.key}
                        type="button"
                        onClick={() => toggleFeature(feat.key)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                          active
                            ? "border-fuchsia-400 bg-fuchsia-50 text-fuchsia-950"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                            active ? "bg-fuchsia-600 text-white" : "border border-slate-300"
                          }`}
                        >
                          {active && <Check className="h-3 w-3" />}
                        </span>
                        <span className="font-medium">{feat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-slate-900 px-5 py-2 font-bold text-white cursor-pointer"
                >
                  Guardar plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

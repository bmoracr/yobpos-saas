"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Megaphone, Save, Sliders, Trash2 } from "lucide-react";

interface SettingsData {
  setting: {
    defaultGraceDays: number;
    defaultTrialDays: number;
    autoSuspendOverdue: boolean;
    maintenanceEnabled: boolean;
    maintenanceMessage: string;
    platformVersion: string;
  };
  globalFeatures: Record<string, boolean>;
  announcements: Array<{
    id: string;
    title: string;
    message: string;
    severity: string;
    isActive: boolean;
    targetTenant: { name: string } | null;
  }>;
  featuresCatalog: Array<{ key: string; label: string; requiredPlan: string }>;
  tenants: Array<{ id: string; name: string; overrides: Record<string, boolean> }>;
}

export default function AdminConfiguracionPage() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    defaultGraceDays: 5,
    defaultTrialDays: 14,
    autoSuspendOverdue: true,
    maintenanceEnabled: false,
    maintenanceMessage: "",
    platformVersion: "2.0.0",
  });
  const [globalFlags, setGlobalFlags] = useState<Record<string, boolean>>({});
  const [annForm, setAnnForm] = useState({
    title: "",
    message: "",
    severity: "INFO",
    targetTenantId: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      const json = await res.json();
      if (res.ok && json.setting) {
        setData(json);
        setForm({
          defaultGraceDays: json.setting.defaultGraceDays,
          defaultTrialDays: json.setting.defaultTrialDays,
          autoSuspendOverdue: json.setting.autoSuspendOverdue,
          maintenanceEnabled: json.setting.maintenanceEnabled,
          maintenanceMessage: json.setting.maintenanceMessage || "",
          platformVersion: json.setting.platformVersion || "2.0.0",
        });
        setGlobalFlags(json.globalFeatures || {});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveGlobal() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          defaultGraceDays: Number(form.defaultGraceDays),
          defaultTrialDays: Number(form.defaultTrialDays),
          globalFeatures: globalFlags,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setMsg(`Configuración guardada (${json.operationId}).`);
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...annForm,
          targetTenantId: annForm.targetTenantId || null,
        }),
      });
      if (res.ok) {
        setAnnForm({ title: "", message: "", severity: "INFO", targetTenantId: "" });
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAnnouncement(id: string) {
    await fetch(`/api/admin/announcements?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await load();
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
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Configuración Global
        </h1>
        <p className="text-xs text-slate-500">
          Parámetros globales, políticas de gracia, módulos disponibles, mantenimiento y
          anuncios visibles para los comercios.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      {/* Parámetros y Mantenimiento */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-fuchsia-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Parámetros, Políticas y Mantenimiento
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-semibold">Días de gracia por mora</label>
            <input
              type="number"
              min={0}
              max={60}
              value={form.defaultGraceDays}
              onChange={(e) =>
                setForm({ ...form, defaultGraceDays: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Días de prueba inicial</label>
            <input
              type="number"
              min={0}
              max={90}
              value={form.defaultTrialDays}
              onChange={(e) =>
                setForm({ ...form, defaultTrialDays: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold">Versión de plataforma</label>
            <input
              value={form.platformVersion}
              onChange={(e) =>
                setForm({ ...form, platformVersion: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.autoSuspendOverdue}
              onChange={(e) =>
                setForm({ ...form, autoSuspendOverdue: e.target.checked })
              }
            />
            <span>Suspender automáticamente al vencer el período de gracia</span>
          </label>
          <label className="flex items-center gap-2 font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.maintenanceEnabled}
              onChange={(e) =>
                setForm({ ...form, maintenanceEnabled: e.target.checked })
              }
            />
            <span>Mostrar aviso global de mantenimiento programado</span>
          </label>
          {form.maintenanceEnabled && (
            <input
              value={form.maintenanceMessage}
              onChange={(e) =>
                setForm({ ...form, maintenanceMessage: e.target.value })
              }
              placeholder="Ej: Ventana de mantenimiento el domingo de 2:00 AM a 3:00 AM."
              className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2"
            />
          )}
        </div>

        <div>
          <p className="mb-2 font-bold text-slate-800">
            Funcionalidades globales (desactiva temporalmente un módulo en toda la plataforma)
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.featuresCatalog.map((f) => {
              const enabled = globalFlags[f.key] !== false;
              return (
                <label
                  key={f.key}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer ${
                    enabled
                      ? "border-slate-200 bg-white"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) =>
                      setGlobalFlags({ ...globalFlags, [f.key]: e.target.checked })
                    }
                  />
                  <span className="font-medium">{f.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void saveGlobal()}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 font-bold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          <span>Guardar configuración global</span>
        </button>
      </div>

      {/* Anuncios para comercios */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 text-amber-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Anuncios para Comercios
          </h2>
        </div>

        <form onSubmit={handlePublishAnnouncement} className="grid gap-3 sm:grid-cols-2">
          <input
            required
            placeholder="Título del anuncio"
            value={annForm.title}
            onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
          <select
            value={annForm.targetTenantId}
            onChange={(e) =>
              setAnnForm({ ...annForm, targetTenantId: e.target.value })
            }
            className="rounded-xl border border-slate-300 px-3 py-2"
          >
            <option value="">Todos los comercios</option>
            {data.tenants.map((t) => (
              <option key={t.id} value={t.id}>
                Solo: {t.name}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Mensaje visible en la barra superior de los comercios..."
            value={annForm.message}
            onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
          />
          <div className="flex items-center gap-2">
            <select
              value={annForm.severity}
              onChange={(e) =>
                setAnnForm({ ...annForm, severity: e.target.value })
              }
              className="rounded-xl border border-slate-300 px-3 py-2"
            >
              <option value="INFO">Informativo</option>
              <option value="WARN">Advertencia</option>
              <option value="CRITICAL">Crítico</option>
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-slate-900 px-4 py-2 font-bold text-white cursor-pointer"
            >
              Publicar anuncio
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {data.announcements.map((a) => (
            <div
              key={a.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
            >
              <div>
                <p className="font-bold text-slate-900">
                  {a.title}{" "}
                  <span className="font-normal text-slate-400">
                    ({a.targetTenant ? a.targetTenant.name : "Global"})
                  </span>
                </p>
                <p className="text-slate-600">{a.message}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteAnnouncement(a.id)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Headphones,
  Loader2,
  ShieldAlert,
  LogIn,
  StopCircle,
  Eye,
  Wrench,
} from "lucide-react";
import { formatDateCR } from "@/lib/format";

interface SupportData {
  activeSupport: {
    sessionId: string;
    mode: "READ_ONLY" | "SUPPORT_WRITE";
    targetTenantName: string;
    expiresAt: string;
  } | null;
  maxDurationMinutes: number;
  tenants: Array<{
    id: string;
    name: string;
    email: string;
    operationalStatus: string;
  }>;
  sessions: Array<{
    id: string;
    adminName: string;
    mode: string;
    reason: string;
    status: string;
    startedAt: string;
    expiresAt: string;
    endedAt: string | null;
    targetTenant: { id: string; name: string };
  }>;
}

export default function AdminSoportePage() {
  const router = useRouter();
  const [data, setData] = useState<SupportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [targetTenantId, setTargetTenantId] = useState("");
  const [mode, setMode] = useState<"READ_ONLY" | "SUPPORT_WRITE">("READ_ONLY");
  const [reason, setReason] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadSupport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/support");
      const json = await res.json();
      if (res.ok) {
        setData(json);
        if (!targetTenantId && json.tenants?.[0]) {
          setTargetTenantId(json.tenants[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [targetTenantId]);

  useEffect(() => {
    void loadSupport();
  }, [loadSupport]);

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetTenantId,
          mode,
          reason,
          durationMinutes: Number(durationMinutes),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo iniciar la sesión de soporte.");
        return;
      }
      router.push(json.redirectTo || "/app/dashboard");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleEnd(sessionId?: string) {
    setBusy(true);
    try {
      await fetch("/api/admin/support/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sessionId ? { sessionId } : {}),
      });
      await loadSupport();
      router.refresh();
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">
          Soporte y Asistencia — Acceder como Administrador
        </h1>
        <p className="text-xs text-slate-500">
          Ingresa temporalmente a cualquier comercio sin utilizar las credenciales del
          propietario. Todas las sesiones expiran automáticamente y quedan auditadas.
        </p>
      </div>

      {data.activeSupport && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs">
          <div>
            <p className="font-bold text-amber-950">
              Sesión activa en: {data.activeSupport.targetTenantName} (
              {data.activeSupport.mode})
            </p>
            <p className="text-amber-800">
              Expira: {formatDateCR(data.activeSupport.expiresAt)}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => router.push("/app/dashboard")}
              className="rounded-xl bg-slate-900 px-3 py-2 font-bold text-white cursor-pointer"
            >
              Volver al comercio
            </button>
            <button
              type="button"
              onClick={() => void handleEnd(data.activeSupport!.sessionId)}
              className="rounded-xl bg-red-600 px-3 py-2 font-bold text-white cursor-pointer"
            >
              Finalizar sesión
            </button>
          </div>
        </div>
      )}

      {/* Formulario iniciar soporte */}
      <form
        onSubmit={handleStart}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs"
      >
        <div className="flex items-center gap-2">
          <Headphones className="h-4 w-4 text-fuchsia-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Iniciar nueva intervención temporal
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Comercio a intervenir *
            </label>
            <select
              required
              value={targetTenantId}
              onChange={(e) => setTargetTenantId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            >
              {data.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.operationalStatus})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              Duración máxima (minutos)
            </label>
            <input
              type="number"
              min={10}
              max={data.maxDurationMinutes}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode("READ_ONLY")}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
              mode === "READ_ONLY"
                ? "border-amber-500 bg-amber-50 ring-1 ring-amber-300"
                : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold text-slate-900">Modo Consulta (Solo Lectura)</p>
              <p className="text-[11px] text-slate-600">
                El servidor bloquea cualquier cambio (`POST/PUT/PATCH/DELETE`). Ideal para
                diagnóstico.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode("SUPPORT_WRITE")}
            className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
              mode === "SUPPORT_WRITE"
                ? "border-rose-500 bg-rose-50 ring-1 ring-rose-300"
                : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold text-slate-900">Modo Soporte (Escritura)</p>
              <p className="text-[11px] text-slate-600">
                Permite ajustes autorizados. Bloquea acciones sensibles (.p12, cierre caja,
                suscripción).
              </p>
            </div>
          </button>
        </div>

        <div>
          <label className="mb-1 block font-semibold text-slate-700">
            Motivo del acceso (obligatorio para auditoría) *
          </label>
          <input
            required
            minLength={5}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej: Revisión de configuración de impuestos / Ticket #104"
            className="w-full rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 font-semibold text-red-700">
            <ShieldAlert className="h-4 w-4" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !targetTenantId}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
        >
          <LogIn className="h-4 w-4" />
          <span>Acceder como administrador</span>
        </button>
      </form>

      {/* Historial de sesiones */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            Sesiones de Soporte e Historial ({data.sessions.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Admin</th>
                <th className="px-4 py-2.5">Comercio</th>
                <th className="px-4 py-2.5">Modalidad</th>
                <th className="px-4 py-2.5">Motivo</th>
                <th className="px-4 py-2.5">Estado / Expiración</th>
                <th className="px-4 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.sessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Aún no hay sesiones de soporte registradas.
                  </td>
                </tr>
              ) : (
                data.sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {s.adminName}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      {s.targetTenant.name}
                    </td>
                    <td className="px-4 py-2.5">{s.mode}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.reason}</td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          s.status === "ACTIVE"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {s.status}
                      </span>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {formatDateCR(s.expiresAt)}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {s.status === "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => void handleEnd(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                        >
                          <StopCircle className="h-3 w-3" />
                          Cerrar
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

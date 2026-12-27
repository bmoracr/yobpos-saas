"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Database,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { formatDateCR } from "@/lib/format";

interface DatabasesResponse {
  database: {
    name: string;
    architecture: string;
    sizeBytes: number;
    tablesCount: number;
    tableStats: Array<{ tableName: string; rowEstimate: number; sizeBytes: number }>;
    status: string;
  };
  tenants: Array<{
    id: string;
    name: string;
    businessType: string;
    operationalStatus: string;
    estimatedRecords: number;
    counts: {
      users: number;
      products: number;
      sales: number;
      customers: number;
      cashSessions: number;
      backups: number;
    };
  }>;
  backups: Array<{
    id: string;
    tenantId: string;
    tenantName: string;
    createdByName: string;
    backupType: string;
    status: string;
    sizeBytes: number;
    sha256Checksum: string;
    note: string;
    verifiedAt: string | null;
    createdAt: string;
  }>;
  backupPolicy: {
    autoBackupEnabled: boolean;
    frequency: "DAILY" | "WEEKLY" | "MONTHLY";
    retentionCount: number;
  };
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminBasesDatosPage() {
  const [data, setData] = useState<DatabasesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Reset controlado
  const [resetTenantId, setResetTenantId] = useState("");
  const [resetOp, setResetOp] = useState("CLEAR_TEST_DATA");
  const [confirmName, setConfirmName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [reason, setReason] = useState("");

  // Política
  const [policy, setPolicy] = useState({
    autoBackupEnabled: false,
    frequency: "WEEKLY" as "DAILY" | "WEEKLY" | "MONTHLY",
    retentionCount: 10,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/databases");
      const json = await res.json();
      if (res.ok) {
        setData(json);
        setPolicy(json.backupPolicy);
        if (!resetTenantId && json.tenants?.[0]) {
          setResetTenantId(json.tenants[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [resetTenantId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleBackup(tenantId: string, tenantName: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/databases/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, note: `Respaldo manual de ${tenantName}` }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Error creando respaldo." });
      } else {
        setMsg({
          type: "ok",
          text: `Respaldo creado para "${tenantName}" (${json.operationId}). SHA-256 verificado.`,
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(backupId: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/databases/backups/${backupId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY" }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Error verificando." });
      } else {
        setMsg({
          type: json.verification?.valid ? "ok" : "err",
          text: json.verification?.valid
            ? `Respaldo íntegro (SHA-256 coincide · ${json.operationId}).`
            : "ALERTA: La suma SHA-256 no coincide.",
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore(backupId: string, tenantName: string) {
    const typed = window.prompt(
      `Escriba exactamente el nombre del comercio ("${tenantName}") para restaurar este respaldo:`
    );
    if (!typed) return;
    const pwd = window.prompt("Ingrese su contraseña actual de Propietario:");
    if (!pwd) return;

    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/databases/backups/${backupId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESTORE",
          confirmTenantName: typed,
          confirmPassword: pwd,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Error restaurando respaldo." });
      } else {
        setMsg({
          type: "ok",
          text: `Restaurado correctamente (${json.operationId}). Respaldo previo automático: ${json.preBackupId}.`,
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePolicy() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/databases/backup", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policy),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "No se pudo guardar la política." });
      } else {
        setMsg({ type: "ok", text: `Política guardada (${json.operationId}).` });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleControlledReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTenantId) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/databases/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: resetTenantId,
          operation: resetOp,
          confirmTenantName: confirmName,
          confirmPassword,
          reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: json.error || "Operación rechazada." });
      } else {
        setMsg({
          type: "ok",
          text: `Operación ${resetOp} completada únicamente en el comercio seleccionado (${json.operationId}). Respaldo previo: ${json.preBackupId}.`,
        });
        setConfirmName("");
        setConfirmPassword("");
        setReason("");
        await loadData();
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

  const selectedTenant = data.tenants.find((t) => t.id === resetTenantId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Bases de Datos y Respaldos
          </h1>
          <p className="text-xs text-slate-500">{data.database.architecture}</p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Actualizar</span>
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
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            <AlertTriangle className="h-4 w-4" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Métricas DB */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <HardDrive className="h-3.5 w-3.5 text-fuchsia-600" />
            <span>Tamaño PostgreSQL</span>
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {formatBytes(data.database.sizeBytes)}
          </p>
          <p className="text-[11px] text-slate-400">BD: {data.database.name}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <Database className="h-3.5 w-3.5 text-emerald-600" />
            <span>Tablas monitoreadas</span>
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {data.database.tablesCount}
          </p>
          <p className="text-[11px] text-emerald-700">Estado: Saludable</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Respaldos guardados</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {data.backups.length}
          </p>
          <p className="text-[11px] text-slate-400">Integridad verificada con SHA-256</p>
        </div>
      </div>

      {/* Comercios y respaldo individual */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Aislamiento Multi-Tenant por Comercio (`tenantId`)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Comercio / Tenant ID</th>
                <th className="px-4 py-2.5">Registros</th>
                <th className="px-4 py-2.5">Respaldos</th>
                <th className="px-4 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.tenants.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-bold text-slate-900">{t.name}</p>
                    <p className="font-mono text-[10px] text-slate-400">{t.id}</p>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {t.counts.products} prod · {t.counts.sales} ventas ·{" "}
                    {t.counts.customers} clientes · {t.counts.users} usr
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">
                    {t.counts.backups}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBackup(t.id, t.name)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      Respaldar comercio
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Respaldos existentes */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Respaldos Registrados ({data.backups.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={policy.autoBackupEnabled}
                onChange={(e) =>
                  setPolicy({ ...policy, autoBackupEnabled: e.target.checked })
                }
              />
              <span>Programación automática</span>
            </label>
            <select
              value={policy.frequency}
              onChange={(e) =>
                setPolicy({
                  ...policy,
                  frequency: e.target.value as "DAILY" | "WEEKLY" | "MONTHLY",
                })
              }
              className="rounded-lg border border-slate-300 px-2 py-1"
            >
              <option value="DAILY">Diaria</option>
              <option value="WEEKLY">Semanal</option>
              <option value="MONTHLY">Mensual</option>
            </select>
            <button
              type="button"
              onClick={() => void handleSavePolicy()}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              Guardar política
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Comercio / Fecha</th>
                <th className="px-4 py-2.5">Tipo / Tamaño</th>
                <th className="px-4 py-2.5">SHA-256</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.backups.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    No hay respaldos creados aún.
                  </td>
                </tr>
              ) : (
                data.backups.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-slate-900">{b.tenantName}</p>
                      <p className="text-[10px] text-slate-500">
                        {formatDateCR(b.createdAt)} · {b.createdByName}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      <span className="font-bold">{b.backupType}</span> ·{" "}
                      {formatBytes(b.sizeBytes)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500">
                      {b.sha256Checksum.slice(0, 16)}…
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleVerify(b.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-800 cursor-pointer"
                        >
                          <ShieldCheck className="h-3 w-3" />
                          Verificar
                        </button>
                        <a
                          href={`/api/admin/databases/backups/${b.id}?download=1`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-700"
                        >
                          <Download className="h-3 w-3" />
                          JSON
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleRestore(b.id, b.tenantName)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-1 text-[10px] font-bold text-white cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restaurar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Restablecimiento controlado por comercio */}
      <form
        onSubmit={handleControlledReset}
        className="rounded-2xl border border-red-200 bg-red-50/40 p-5 space-y-4 text-xs"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <h2 className="text-sm font-bold text-red-900">
              Restablecimiento Controlado (Solo Comercio Seleccionado)
            </h2>
            <p className="text-[11px] text-red-800/80">
              Antes de ejecutar cualquier limpieza se genera un{" "}
              <strong>respaldo automático obligatorio</strong>. Nunca afecta a otros comercios
              ni ejecuta reinicios globales.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold text-slate-800">Comercio *</label>
            <select
              value={resetTenantId}
              onChange={(e) => setResetTenantId(e.target.value)}
              className="w-full rounded-xl border border-red-200 bg-white px-3 py-2"
            >
              {data.tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-800">Operación *</label>
            <select
              value={resetOp}
              onChange={(e) => setResetOp(e.target.value)}
              className="w-full rounded-xl border border-red-200 bg-white px-3 py-2"
            >
              <option value="CLEAR_TEST_DATA">Limpiar ventas, cajas y movimientos de prueba</option>
              <option value="RESET_CONFIG">Reinicializar configuración del comercio</option>
              <option value="RESET_MODULE_PRODUCTS">Restablecer módulo Productos y Categorías</option>
              <option value="RESET_MODULE_CUSTOMERS">Restablecer módulo Clientes y Fiado</option>
              <option value="RESET_MODULE_SALES">Restablecer módulo Ventas y Consecutivos</option>
              <option value="PURGE_TENANT">Eliminar comercio definitivamente (debe estar archivado)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-800">
              Escriba exactamente &quot;{selectedTenant?.name || ""}&quot; *
            </label>
            <input
              required
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              className="w-full rounded-xl border border-red-200 bg-white px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-800">
              Contraseña actual de Propietario *
            </label>
            <input
              required
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border border-red-200 bg-white px-3 py-2"
            />
          </div>
        </div>

        <input
          required
          minLength={5}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo obligatorio para el registro de auditoría..."
          className="w-full rounded-xl border border-red-200 bg-white px-3 py-2"
        />

        <button
          type="submit"
          disabled={busy || !resetTenantId}
          className="rounded-xl bg-red-600 px-5 py-2.5 font-bold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
        >
          Ejecutar respaldo previo + operación controlada
        </button>
      </form>
    </div>
  );
}

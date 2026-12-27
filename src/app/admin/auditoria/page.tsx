"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { formatDateCR } from "@/lib/format";
import { PLATFORM_AUDIT_ACTION_LABELS } from "@/lib/platform-rbac";

interface AuditRow {
  id: string;
  operationId: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  targetTenantId: string | null;
  targetTenantName: string;
  entityType: string;
  entityId: string;
  summary: string;
  beforeJson: string;
  afterJson: string;
  result: string;
  severity: string;
  createdAt: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [severity, setSeverity] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (severity) params.set("severity", severity);
      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.logs)) {
        setLogs(json.logs);
      }
    } finally {
      setLoading(false);
    }
  }, [q, severity]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadLogs();
    }, 180);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Auditoría Global y Actividades
          </h1>
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              Registro inmutable (append-only): no se permite modificar ni eliminar entradas.
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Actualizar</span>
          </button>
          <a
            href="/api/admin/audit?format=csv"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV</span>
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por OP ID, usuario, comercio, acción o resumen..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs focus:border-fuchsia-500 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">Severidad: Todas</option>
          <option value="INFO">Info</option>
          <option value="WARN">Advertencia</option>
          <option value="CRITICAL">Crítica</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Fecha / OP</th>
                <th className="px-4 py-3">Responsable</th>
                <th className="px-4 py-3">Acción / Severidad</th>
                <th className="px-4 py-3">Comercio</th>
                <th className="px-4 py-3">Resumen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-fuchsia-600" />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    No hay operaciones administrativas registradas todavía.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() =>
                      setExpandedId(expandedId === log.id ? null : log.id)
                    }
                    className="cursor-pointer hover:bg-slate-50/80"
                  >
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      <p className="font-medium text-slate-700">
                        {formatDateCR(log.createdAt)}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {log.operationId}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-bold text-slate-900">{log.actorName || "Sistema"}</p>
                      <p className="text-[10px] text-slate-500">{log.actorRole}</p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-slate-800">
                        {PLATFORM_AUDIT_ACTION_LABELS[log.action] || log.action}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          log.severity === "CRITICAL"
                            ? "bg-red-100 text-red-700"
                            : log.severity === "WARN"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {log.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top text-slate-700">
                      {log.targetTenantName || "Global"}
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="text-slate-700">{log.summary}</p>
                      {expandedId === log.id && (log.beforeJson || log.afterJson) && (
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {log.beforeJson && (
                            <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 text-[10px] text-slate-200">
                              Antes: {log.beforeJson}
                            </pre>
                          )}
                          {log.afterJson && (
                            <pre className="overflow-x-auto rounded-lg bg-emerald-950 p-2 text-[10px] text-emerald-200">
                              Después: {log.afterJson}
                            </pre>
                          )}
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
    </div>
  );
}

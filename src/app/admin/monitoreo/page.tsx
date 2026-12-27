"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { formatDateCR, formatShortDateCR } from "@/lib/format";

interface MonitoringData {
  health: {
    platformStatus: string;
    dbStatus: string;
    dbLatencyMs: number;
    dbSizeBytes: number;
    errors24h: number;
    errors7d: number;
    backupsCount: number;
    activeSupportCount: number;
    pendingPaymentsCount: number;
    staleShiftsCount: number;
    checkedAt: string;
  };
  alerts: Array<{
    severity: "CRITICAL" | "WARN" | "INFO";
    title: string;
    detail: string;
    href: string;
  }>;
  problemTenants: Array<{
    id: string;
    name: string;
    operationalStatus: string;
    financialStatus: string;
    haciendaStatus: string;
    gatewayError: boolean;
  }>;
  integrations: Array<{
    tenantId: string;
    tenantName: string;
    haciendaMode: string;
    haciendaEnv: string;
    haciendaStatus: string;
    hasP12: boolean;
    lastBackupAt: string | null;
    gateways: Array<{ provider: string; isEnabled: boolean; lastTestStatus: string }>;
  }>;
  recentErrors: Array<{
    id: string;
    tenantName: string;
    eventType: string;
    module: string;
    path: string;
    statusCode: number | null;
    errorMessage: string;
    createdAt: string;
  }>;
}

export default function AdminMonitoreoPage() {
  const [data, setData] = useState<MonitoringData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/monitoring");
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-fuchsia-600" />
      </div>
    );
  }
  if (!data) return null;

  const h = data.health;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Monitoreo del Sistema
          </h1>
          <p className="text-xs text-slate-500">
            Última verificación: {formatDateCR(h.checkedAt)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Comprobar ahora</span>
        </button>
      </div>

      {/* KPIs salud */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <Activity className="h-3.5 w-3.5 text-emerald-600" />
            Estado Plataforma
          </p>
          <p className="mt-1 text-xl font-extrabold text-emerald-700">
            {h.platformStatus}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <Database className="h-3.5 w-3.5 text-sky-600" />
            PostgreSQL Latencia
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {h.dbLatencyMs} ms
          </p>
          <p className="text-[11px] text-slate-400">
            {(h.dbSizeBytes / (1024 * 1024)).toFixed(2)} MB usados
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">Errores (24h / 7d)</p>
          <p
            className={`mt-1 text-xl font-extrabold ${
              h.errors24h > 0 ? "text-red-600" : "text-slate-900"
            }`}
          >
            {h.errors24h} / {h.errors7d}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-500">
            Respaldos / Soporte activo
          </p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">
            {h.backupsCount} / {h.activeSupportCount}
          </p>
        </div>
      </div>

      {/* Alertas */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-bold text-slate-900">
          Alertas Administrativas ({data.alerts.length})
        </h2>
        {data.alerts.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span>Sin alertas críticas ni advertencias activas.</span>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {data.alerts.map((a, i) => (
              <Link
                key={i}
                href={a.href}
                className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs hover:bg-amber-50"
              >
                <AlertTriangle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    a.severity === "CRITICAL" ? "text-red-600" : "text-amber-600"
                  }`}
                />
                <div>
                  <p className="font-bold text-slate-900">{a.title}</p>
                  <p className="text-[11px] text-slate-600">{a.detail}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Integraciones por comercio */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Estado de Integraciones y Último Respaldo
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Comercio</th>
                <th className="px-4 py-2.5">Hacienda v4.4</th>
                <th className="px-4 py-2.5">Pasarelas</th>
                <th className="px-4 py-2.5">Último respaldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.integrations.map((i) => (
                <tr key={i.tenantId}>
                  <td className="px-4 py-2.5 font-bold text-slate-900">
                    {i.tenantName}
                  </td>
                  <td className="px-4 py-2.5">
                    {i.haciendaEnv} · {i.haciendaStatus}{" "}
                    {i.hasP12 ? "(.p12)" : ""}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {i.gateways.length === 0
                      ? "Sin configurar"
                      : i.gateways
                          .map((g) => `${g.provider}:${g.lastTestStatus}`)
                          .join(", ")}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {i.lastBackupAt ? formatShortDateCR(i.lastBackupAt) : "Pendiente"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Errores recientes */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Errores Recientes ({data.recentErrors.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Fecha</th>
                <th className="px-4 py-2.5">Comercio / Módulo</th>
                <th className="px-4 py-2.5">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentErrors.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-8 text-center text-slate-400">
                    Sin errores registrados en los últimos 7 días.
                  </td>
                </tr>
              ) : (
                data.recentErrors.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                      {formatDateCR(e.createdAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-bold text-slate-800">{e.tenantName}</span> ·{" "}
                      <span className="font-mono text-slate-500">{e.module}</span>
                    </td>
                    <td className="px-4 py-2.5 text-red-700">
                      {e.errorMessage || e.path}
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

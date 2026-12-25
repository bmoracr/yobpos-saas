"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Download,
  Crown,
  CheckCircle2,
  Loader2,
  UserCheck,
  Activity,
} from "lucide-react";
import { formatCRC, formatDateCR } from "@/lib/format";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import { PLAN_FEATURES } from "@/lib/features";
import { AUDIT_ACTION_LABELS, type AuditAction } from "@/lib/audit-constants";
import { getRoleLabel } from "@/lib/rbac";

interface AuditData {
  days: number;
  summary: {
    totalEvents: number;
    alertEvents: number;
    warnEvents: number;
    totalShortageCrc: number;
    activeAnomalies: number;
  };
  anomalyAlerts: Array<{
    id: string;
    severity: "WARN" | "ALERT";
    userName: string;
    title: string;
    detail: string;
    amountCrc: number;
  }>;
  userRiskSummary: Array<{
    userId: string;
    userName: string;
    userRole: string;
    totalEvents: number;
    warnCount: number;
    alertCount: number;
    creditNotesCount: number;
    creditNotesAmount: number;
    lossesCount: number;
    lossesAmount: number;
    cashShortagesCount: number;
    cashShortageAmount: number;
  }>;
  users: Array<{
    id: string;
    name: string;
    username: string | null;
    role: string;
  }>;
  logs: Array<{
    id: string;
    userId: string | null;
    userName: string;
    userRole: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    severity: string;
    before: Record<string, unknown> | null;
    after: Record<string, unknown> | null;
    amountCrc: number;
    createdAt: string;
  }>;
}

export default function AuditoriaPage() {
  const { hasFeature, requestUpgrade } = usePlanGate();
  const canViewAudit = hasFeature("FRAUD_AUDIT");

  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [filterUserId, setFilterUserId] = useState("");
  const [filterAction, setFilterAction] = useState("");
  const [filterSeverity, setFilterSeverity] = useState("");
  const [data, setData] = useState<AuditData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAudit = useCallback(async () => {
    if (!canViewAudit) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ days: String(days) });
      if (filterUserId) params.set("userId", filterUserId);
      if (filterAction) params.set("action", filterAction);
      if (filterSeverity) params.set("severity", filterSeverity);
      const res = await fetch(`/api/audit?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "No se pudo cargar la bitácora.");
      } else {
        setData(json);
      }
    } catch {
      setError("Error de conexión al consultar auditoría.");
    } finally {
      setLoading(false);
    }
  }, [canViewAudit, days, filterUserId, filterAction, filterSeverity]);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  function handleExportCsv() {
    const params = new URLSearchParams({ days: String(days), format: "csv" });
    if (filterUserId) params.set("userId", filterUserId);
    if (filterAction) params.set("action", filterAction);
    if (filterSeverity) params.set("severity", filterSeverity);
    window.location.href = `/api/audit?${params.toString()}`;
  }

  if (!canViewAudit) {
    const def = PLAN_FEATURES.FRAUD_AUDIT;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">
                Auditoría Antifraude y Alertas por Usuario
              </h1>
              <LockChip plan="Empresarial" />
            </div>
            <p className="text-xs text-slate-500">
              Bitácora inmutable de movimientos sensibles, detección de anomalías y seguimiento por empleado.
            </p>
          </div>

          <button
            type="button"
            onClick={() => requestUpgrade("FRAUD_AUDIT", "auditoria")}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 cursor-pointer"
          >
            <Crown className="h-4 w-4" />
            <span>Desbloquear Plan Empresarial</span>
          </button>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm space-y-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Exclusivo Dueño · {def.requiredPlanName} ({def.priceText})</span>
              </span>
              <h2 className="text-lg font-extrabold text-slate-900">{def.title}</h2>
              <p className="text-sm text-slate-600">{def.description}</p>
            </div>
            <button
              type="button"
              onClick={() => requestUpgrade("FRAUD_AUDIT", "auditoria")}
              className="shrink-0 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Ver Planes y Proteger Mi Negocio
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {def.benefits.map((b) => (
              <div
                key={b}
                className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{b}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">
              Auditoría Antifraude y Bitácora de Control
            </h1>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
              Solo Dueño
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Rastreo minucioso antes/después de cambios de precios, inventario, devoluciones, retiros, descuentos y cierres de caja.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>Exportar Bitácora CSV</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="flex h-60 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Analizando movimientos y anomalías por usuario...</span>
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-500">Eventos Auditados</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {data.summary.totalEvents}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Últimos {data.days} días</p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 shadow-xs">
              <p className="text-xs font-semibold text-red-800">Alertas Críticas</p>
              <p className="mt-1 text-2xl font-extrabold text-red-900">
                {data.summary.alertEvents}
              </p>
              <p className="mt-1 text-[11px] text-red-700">
                {data.summary.activeAnomalies} anomalías detectadas
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
              <p className="text-xs font-semibold text-amber-800">Advertencias (WARN)</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-900">
                {data.summary.warnEvents}
              </p>
              <p className="mt-1 text-[11px] text-amber-700">
                Mermas, devoluciones, retiros o rebajas
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-slate-500">
                Faltantes Acumulados Caja
              </p>
              <p className="mt-1 text-2xl font-extrabold text-red-700">
                {formatCRC(data.summary.totalShortageCrc)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">Suma de diferencias negativas</p>
            </div>
          </div>

          {/* Alertas de Anomalías */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-red-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Detector de Anomalías y Riesgo Antifraude
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">Análisis automático en vivo</span>
            </div>

            {data.anomalyAlerts.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Sin patrones sospechosos detectados en los últimos {data.days} días.</span>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {data.anomalyAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                      alert.severity === "ALERT"
                        ? "border-red-200 bg-red-50/70"
                        : "border-amber-200 bg-amber-50/70"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold text-slate-900">{alert.title}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white ${
                          alert.severity === "ALERT" ? "bg-red-600" : "bg-amber-500"
                        }`}
                      >
                        {alert.severity}
                      </span>
                    </div>
                    <p className="text-slate-700">{alert.detail}</p>
                    <div className="flex items-center justify-between pt-1 text-[11px] font-semibold text-slate-600">
                      <span>Empleado: {alert.userName}</span>
                      {alert.amountCrc > 0 && (
                        <span className="text-red-700">{formatCRC(alert.amountCrc)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Resumen de Riesgo por Empleado */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserCheck className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Resumen de Control por Empleado
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2">Usuario</th>
                    <th className="py-2 text-right">Eventos</th>
                    <th className="py-2 text-right">Alertas/Warn</th>
                    <th className="py-2 text-right">Notas Crédito</th>
                    <th className="py-2 text-right">Mermas Costo</th>
                    <th className="py-2 text-right">Faltante Caja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.userRiskSummary.map((u) => (
                    <tr key={`${u.userId}-${u.userName}`}>
                      <td className="py-2.5">
                        <p className="font-bold text-slate-900">{u.userName}</p>
                        <p className="text-[11px] text-slate-500">
                          {u.userRole ? getRoleLabel(u.userRole) : "Sistema"}
                        </p>
                      </td>
                      <td className="py-2.5 text-right font-semibold">{u.totalEvents}</td>
                      <td className="py-2.5 text-right">
                        {u.alertCount > 0 && (
                          <span className="mr-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                            {u.alertCount} ALERT
                          </span>
                        )}
                        {u.warnCount > 0 && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            {u.warnCount} WARN
                          </span>
                        )}
                        {u.alertCount === 0 && u.warnCount === 0 && (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        {u.creditNotesCount > 0
                          ? `${u.creditNotesCount} (${formatCRC(u.creditNotesAmount)})`
                          : "0"}
                      </td>
                      <td className="py-2.5 text-right">
                        {u.lossesCount > 0
                          ? `${u.lossesCount} (${formatCRC(u.lossesAmount)})`
                          : "0"}
                      </td>
                      <td className="py-2.5 text-right font-bold text-red-700">
                        {u.cashShortageAmount > 0 ? formatCRC(u.cashShortageAmount) : "₡0"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Filtros + Bitácora detallada */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Registro Cronológico Inmutable (Antes y Después)
                </h2>
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value) as 7 | 30 | 90)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value={7}>Últimos 7 días</option>
                  <option value={30}>Últimos 30 días</option>
                  <option value={90}>Últimos 90 días</option>
                </select>
                <select
                  value={filterUserId}
                  onChange={(e) => setFilterUserId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">Todos los usuarios</option>
                  {data.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterAction}
                  onChange={(e) => setFilterAction(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">Todas las acciones</option>
                  {Object.entries(AUDIT_ACTION_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterSeverity}
                  onChange={(e) => setFilterSeverity(e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="">Toda severidad</option>
                  <option value="ALERT">Solo Críticas (ALERT)</option>
                  <option value="WARN">Advertencias (WARN)</option>
                  <option value="INFO">Informativas (INFO)</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                    <th className="py-2">Fecha</th>
                    <th className="py-2">Usuario</th>
                    <th className="py-2">Acción</th>
                    <th className="py-2">Detalle</th>
                    <th className="py-2 text-right">Impacto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.logs.map((log) => (
                    <tr key={log.id} className="align-top">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                        {formatDateCR(log.createdAt)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-slate-900">{log.userName || "Sistema"}</p>
                        <p className="text-[10px] text-slate-500">
                          {log.userRole ? getRoleLabel(log.userRole) : ""}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            log.severity === "ALERT"
                              ? "bg-red-100 text-red-700"
                              : log.severity === "WARN"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {log.severity === "ALERT" && <AlertTriangle className="h-3 w-3" />}
                          <span>
                            {AUDIT_ACTION_LABELS[log.action as AuditAction] || log.action}
                          </span>
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-slate-800">{log.summary}</p>
                        {(log.before || log.after) && (
                          <div className="mt-1 flex flex-wrap gap-2 font-mono text-[10px] text-slate-500">
                            {log.before && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5">
                                Antes: {JSON.stringify(log.before)}
                              </span>
                            )}
                            {log.after && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-800">
                                Después: {JSON.stringify(log.after)}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 text-right font-bold text-slate-900 whitespace-nowrap">
                        {log.amountCrc !== 0 ? formatCRC(log.amountCrc) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

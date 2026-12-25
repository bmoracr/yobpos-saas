"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Save, UserPlus, Shield, Loader2, FileCheck2, Palette, Check, ArrowRight } from "lucide-react";
import { BUSINESS_TYPES_CR, ID_TYPES_CR, getHaciendaModeLabel } from "@/lib/constants";
import { STORE_COLOR_PRESETS } from "@/lib/brand";
import { StoreBadge } from "@/components/StoreBadge";
import { LogoUploader } from "@/components/LogoUploader";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";
import {
  AssignableRole,
  ROLE_META,
  canRole,
  getRoleLabel,
  getRoleMeta,
} from "@/lib/rbac";
import type { TenantDTO } from "@/types/pos";

interface TeamUserRow {
  id: string;
  name: string;
  username?: string | null;
  email: string | null;
  role: string;
  isActive: boolean;
  hasPin?: boolean;
}

export default function ConfiguracionPage() {
  const { userRole: contextRole, hasFeature, requestUpgrade } = usePlanGate();
  const canMultiBranch = hasFeature("MULTI_BRANCH");
  const [tenant, setTenant] = useState<TenantDTO | null>(null);
  const [users, setUsers] = useState<TeamUserRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [effectiveRole, setEffectiveRole] = useState<string>(contextRole);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Nuevo miembro de equipo
  const [newName, setNewName] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newRole, setNewRole] = useState<AssignableRole>("CASHIER");
  const [userError, setUserError] = useState("");

  const canEditBusiness = canRole(effectiveRole, "SETTINGS_MANAGE");
  const canManageUsers = canRole(effectiveRole, "USERS_MANAGE");
  const canAssignManager = canEditBusiness;

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, meRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/auth/me"),
      ]);
      const [setData, meData] = await Promise.all([setRes.json(), meRes.json()]);
      setTenant(setData.tenant || null);

      const role = meData.user?.role || "CASHIER";
      setEffectiveRole(role);
      setCurrentUserId(meData.user?.id || "");

      if (canRole(role, "USERS_MANAGE")) {
        const usersRes = await fetch("/api/users");
        if (usersRes.ok) {
          const usersData = await usersRes.json();
          setUsers(usersData.users || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  async function handleSaveTenant(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...tenant,
          usdExchangeRate: Number(tenant.usdExchangeRate) || 515,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar la configuración.");
      } else {
        setTenant(data.tenant);
        setMessage("Identidad, datos fiscales y parámetros Hacienda v4.4 actualizados.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setUserError("");
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName,
        username: newUsername,
        email: newEmail,
        password: newPassword,
        pin: newPin,
        role: newRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setUserError(data.error || "No se pudo crear el usuario.");
      return;
    }
    setNewName("");
    setNewUsername("");
    setNewEmail("");
    setNewPassword("");
    setNewPin("");
    await loadConfig();
  }

  async function handleToggleUser(u: TeamUserRow) {
    setUserError("");
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setUserError(data.error || "No se pudo actualizar el usuario.");
      return;
    }
    await loadConfig();
  }

  async function handleRoleChange(u: TeamUserRow, nextRole: AssignableRole) {
    setUserError("");
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setUserError(data.error || "No se pudo cambiar el rol.");
      return;
    }
    await loadConfig();
  }

  if (loading || !tenant) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando configuración...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          {canEditBusiness
            ? "Configuración del Comercio y Hacienda v4.4"
            : "Equipo y Mantenimiento de Usuarios"}
        </h1>
        <p className="text-xs text-slate-500">
          {canEditBusiness
            ? "Personaliza la identidad de tu tienda, datos tributarios, SINPE Móvil, tipo de cambio y equipo de trabajo."
            : "Administra cajeros y encargados de inventario asignando permisos específicos para cada área."}
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {canEditBusiness ? (
          <form
            onSubmit={handleSaveTenant}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7"
          >
          {/* Identidad de tu Comercio */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Identidad de tu Comercio
                </h2>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
                <StoreBadge
                  name={tenant.name}
                  brandColor={tenant.brandColor}
                  logoInitials={tenant.logoInitials}
                  logoUrl={tenant.logoUrl}
                  size="sm"
                />
                <span className="text-xs font-bold text-slate-800">{tenant.name}</span>
              </div>
            </div>

            <LogoUploader
              storeName={tenant.name}
              brandColor={tenant.brandColor}
              logoInitials={tenant.logoInitials}
              logoUrl={tenant.logoUrl}
              onChangeLogoUrl={(nextUrl) => setTenant({ ...tenant, logoUrl: nextUrl })}
            />

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Color principal de tu tienda
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {STORE_COLOR_PRESETS.map((preset) => {
                  const selected = tenant.brandColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      onClick={() => setTenant({ ...tenant, brandColor: preset.hex })}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
                        selected ? "ring-2 ring-slate-900 ring-offset-2" : "opacity-85 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && <Check className="h-4 w-4 text-white" />}
                    </button>
                  );
                })}
                <input
                  type="color"
                  value={tenant.brandColor || "#059669"}
                  onChange={(e) => setTenant({ ...tenant, brandColor: e.target.value })}
                  title="Elegir color personalizado"
                  className="h-8 w-10 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Iniciales (hasta 3)
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={tenant.logoInitials}
                  onChange={(e) =>
                    setTenant({ ...tenant, logoInitials: e.target.value.toUpperCase() })
                  }
                  placeholder="Ej: LE"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold uppercase text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  O pega una URL externa de logotipo (opcional)
                </label>
                <input
                  type="text"
                  value={tenant.logoUrl.startsWith("data:") ? "" : tenant.logoUrl}
                  onChange={(e) => setTenant({ ...tenant, logoUrl: e.target.value })}
                  placeholder={
                    tenant.logoUrl.startsWith("data:")
                      ? "Logo cargado desde tu dispositivo (puedes pegar URL si prefieres)"
                      : "https://micomercio.cr/logo.png"
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <h2 className="text-sm font-bold text-slate-900">
            Datos Generales y Emisor Tributario
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre comercial
              </label>
              <input
                type="text"
                required
                value={tenant.name}
                onChange={(e) => setTenant({ ...tenant, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Razón social (Hacienda)
              </label>
              <input
                type="text"
                required
                value={tenant.legalName}
                onChange={(e) => setTenant({ ...tenant, legalName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Giro
              </label>
              <select
                value={tenant.businessType}
                onChange={(e) => setTenant({ ...tenant, businessType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {BUSINESS_TYPES_CR.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tipo Cédula
              </label>
              <select
                value={tenant.idType}
                onChange={(e) => setTenant({ ...tenant, idType: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {ID_TYPES_CR.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Número Cédula
              </label>
              <input
                type="text"
                value={tenant.taxId}
                onChange={(e) => setTenant({ ...tenant, taxId: e.target.value })}
                placeholder="Ej: 3101123456"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cód. Actividad Económica
              </label>
              <input
                type="text"
                required
                value={tenant.economicActivity}
                onChange={(e) =>
                  setTenant({ ...tenant, economicActivity: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Teléfono SINPE Móvil
              </label>
              <input
                type="text"
                value={tenant.sinpePhone}
                onChange={(e) => setTenant({ ...tenant, sinpePhone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tipo de cambio USD (₡)
              </label>
              <input
                type="number"
                min="300"
                max="1200"
                step="0.5"
                value={tenant.usdExchangeRate}
                onChange={(e) =>
                  setTenant({
                    ...tenant,
                    usdExchangeRate: parseFloat(e.target.value) || 515,
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Sucursal (3 dígitos)
                </label>
                {!canMultiBranch && <LockChip plan="Empresarial" />}
              </div>
              <input
                type="text"
                maxLength={3}
                readOnly={!canMultiBranch}
                onClick={() => {
                  if (!canMultiBranch) {
                    requestUpgrade("MULTI_BRANCH", "configuracion");
                  }
                }}
                value={tenant.branchCode}
                onChange={(e) => {
                  if (!canMultiBranch) {
                    requestUpgrade("MULTI_BRANCH", "configuracion");
                    return;
                  }
                  setTenant({ ...tenant, branchCode: e.target.value });
                }}
                className={`w-full rounded-xl border px-3 py-2 font-mono text-sm ${
                  !canMultiBranch
                    ? "cursor-pointer border-indigo-200 bg-indigo-50/40 text-slate-600"
                    : "border-slate-300"
                }`}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between gap-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Terminal (5 dígitos)
                </label>
                {!canMultiBranch && <LockChip plan="Empresarial" />}
              </div>
              <input
                type="text"
                maxLength={5}
                readOnly={!canMultiBranch}
                onClick={() => {
                  if (!canMultiBranch) {
                    requestUpgrade("MULTI_BRANCH", "configuracion");
                  }
                }}
                value={tenant.terminalCode}
                onChange={(e) => {
                  if (!canMultiBranch) {
                    requestUpgrade("MULTI_BRANCH", "configuracion");
                    return;
                  }
                  setTenant({ ...tenant, terminalCode: e.target.value });
                }}
                className={`w-full rounded-xl border px-3 py-2 font-mono text-sm ${
                  !canMultiBranch
                    ? "cursor-pointer border-indigo-200 bg-indigo-50/40 text-slate-600"
                    : "border-slate-300"
                }`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Modalidad Hacienda v4.4
              </label>
              <select
                value={tenant.haciendaMode}
                onChange={(e) => setTenant({ ...tenant, haciendaMode: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="LOCAL_SIMULATION">Facturación Interna (sin envío a ATV)</option>
                <option value="SANDBOX">Pruebas ATV (Sandbox)</option>
                <option value="PRODUCTION">Producción Hacienda CR</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Dirección del local
            </label>
            <input
              type="text"
              value={tenant.address}
              onChange={(e) => setTenant({ ...tenant, address: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Pie de tiquete térmico y digital
            </label>
            <input
              type="text"
              value={tenant.receiptFooter}
              onChange={(e) => setTenant({ ...tenant, receiptFooter: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Guardar Configuración</span>
          </button>
        </form>
        ) : (
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-sky-600" />
              <h2 className="text-base font-bold text-slate-900">
                Permisos por Rol en {tenant.name}
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Las integraciones con Hacienda, pasarelas de pago, suscripción y datos
              tributarios corresponden exclusivamente al Dueño del Negocio. Como
              Supervisor puedes administrar Cajeros y Encargados de Inventario.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["OWNER", "MANAGER", "INVENTORY", "CASHIER"] as const).map((r) => {
                const meta = getRoleMeta(r);
                return (
                  <div
                    key={r}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5"
                  >
                    <span className="inline-block rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                      {meta.label}
                    </span>
                    <p className="text-slate-600 leading-relaxed">{meta.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Hacienda Info & Equipo */}
        <div className="space-y-5 lg:col-span-5">
          {canEditBusiness && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5 space-y-2">
              <div className="flex items-center gap-2 text-sky-900">
                <FileCheck2 className="h-5 w-5 text-sky-600" />
                <h3 className="text-sm font-bold">
                  Estado de Facturación Electrónica v4.4
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-sky-900">
                Modalidad actual: <strong>{getHaciendaModeLabel(tenant.haciendaMode)}</strong>.
                Cada comprobante genera clave numérica de 50 dígitos, consecutivo de 20 dígitos
                y XML v4.4 con códigos CABYS y MedioPago <code>06</code> (SINPE Móvil).
              </p>
              <p className="text-[11px] text-sky-800">
                Para activar el envío directo en <strong>Pruebas ATV</strong> o{" "}
                <strong>Producción Hacienda CR</strong>, sube tu llave criptográfica{" "}
                <code>.p12</code>, PIN y credenciales ATV desde el centro de integraciones.
              </p>
              <Link
                href="/app/integraciones"
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-800"
              >
                <span>Ir al Centro de Integraciones</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">Equipo y Roles del Negocio</h3>
            </div>

            <div className="divide-y divide-slate-100">
              {users.map((u) => {
                const canModifyRow =
                  canManageUsers &&
                  u.id !== currentUserId &&
                  u.role !== "OWNER" &&
                  u.role !== "SUPER_ADMIN" &&
                  (canAssignManager ||
                    (u.role !== "MANAGER" && u.role !== "ACCOUNTANT"));

                return (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                        <span>{u.name}</span>
                        {u.hasPin && (
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                            PIN ✓
                          </span>
                        )}
                      </p>
                      <p className="text-slate-500">
                        {[u.username ? `@${u.username}` : null, u.email]
                          .filter(Boolean)
                          .join(" · ")}{" "}
                        ·{" "}
                        <span className="font-semibold text-slate-700">
                          {getRoleLabel(u.role)}
                        </span>
                      </p>
                    </div>
                    {canModifyRow && (
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Rol de ${u.name}`}
                          value={u.role}
                          onChange={(e) =>
                            handleRoleChange(u, e.target.value as AssignableRole)
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          <option value="CASHIER">Cajero</option>
                          <option value="INVENTORY">Inventario</option>
                          {canAssignManager && (
                            <>
                              <option value="MANAGER">Supervisor</option>
                              <option value="ACCOUNTANT">Contador</option>
                            </>
                          )}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleToggleUser(u)}
                          className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                            u.isActive
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {u.isActive ? "Activo" : "Inactivo"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {canManageUsers && (
              <form
                onSubmit={handleCreateUser}
                className="space-y-3 border-t border-slate-100 pt-4"
              >
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <UserPlus className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Agregar Miembro al Equipo</span>
                </p>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nombre completo"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Usuario de acceso (ej: sofia.caja)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Correo electrónico (opcional si usas usuario)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Contraseña (6+)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    maxLength={4}
                    inputMode="numeric"
                    value={newPin}
                    onChange={(e) =>
                      setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="PIN rápido 4 díg. (opc.)"
                    className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as AssignableRole)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="CASHIER">{ROLE_META.CASHIER.label}</option>
                  <option value="INVENTORY">{ROLE_META.INVENTORY.label}</option>
                  {canAssignManager && (
                    <>
                      <option value="MANAGER">{ROLE_META.MANAGER.label}</option>
                      <option value="ACCOUNTANT">
                        {ROLE_META.ACCOUNTANT.label} (Gratis · Solo lectura fiscal)
                      </option>
                    </>
                  )}
                </select>
                {userError && (
                  <p className="text-xs font-semibold text-red-600">{userError}</p>
                )}
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Crear Usuario
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

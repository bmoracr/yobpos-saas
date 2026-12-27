"use client";

import { PlanGateProvider } from "@/components/PlanGateProvider";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Receipt,
  Landmark,
  ClipboardCheck,
  CreditCard,
  Settings,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  Plug,
  BarChart3,
  ShieldAlert,
  Users,
  ArrowRight,
  FileSpreadsheet,
  ShieldCheck,
  BookUser,
  FileUp,
  KeyRound,
} from "lucide-react";
import { PLATFORM_BRAND } from "@/lib/brand";
import { getHaciendaModeLabel } from "@/lib/constants";
import { StoreBadge } from "@/components/StoreBadge";
import {
  canAccessRoute,
  canRole,
  getDefaultRouteForRole,
  getRoleMeta,
  getRouteRequiredRoleHint,
} from "@/lib/rbac";

interface AppShellProps {
  children: React.ReactNode;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  tenant: {
    id: string;
    name: string;
    businessType: string;
    haciendaMode: string;
    sinpePhone: string;
    brandColor: string;
    logoInitials: string;
    logoUrl: string;
  };
  subscription: {
    planCode: string;
    status: string;
  } | null;
  hasOpenShift: boolean;
  supportContext?: {
    sessionId: string;
    mode: "READ_ONLY" | "SUPPORT_WRITE";
    adminName: string;
    targetTenantName: string;
    expiresAt: string;
    reason: string;
  } | null;
  announcements?: Array<{
    id: string;
    title: string;
    message: string;
    severity: string;
  }>;
  maintenanceNotice?: string;
}

const NAV_ITEMS = [
  { href: "/app/pos", label: "Caja POS", icon: ShoppingCart, highlight: true },
  { href: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/productos", label: "Productos e Inventario", icon: Package },
  { href: "/app/ventas", label: "Ventas y Facturas", icon: Receipt },
  { href: "/app/clientes", label: "Clientes y Fiado", icon: BookUser },
  { href: "/app/compras", label: "Compras XML", icon: FileUp },
  { href: "/app/caja", label: "Mi Caja", icon: Landmark },
  { href: "/app/cortes", label: "Cajas y Cortes", icon: ClipboardCheck },
  { href: "/app/reportes", label: "Reportes (P&L / IVA)", icon: FileSpreadsheet },
  { href: "/app/auditoria", label: "Auditoría Antifraude", icon: ShieldCheck },
  { href: "/app/integraciones", label: "Integraciones", icon: Plug },
  { href: "/app/suscripcion", label: "Suscripción", icon: CreditCard },
  { href: "/app/pagos", label: "Pagos y Facturación", icon: Receipt },
  { href: "/app/configuracion", label: "Configuración", icon: Settings },
];

export function AppShell({
  children,
  user,
  tenant,
  subscription,
  hasOpenShift,
  supportContext = null,
  announcements = [],
  maintenanceNotice = "",
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinValue, setPinValue] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [endingSupport, setEndingSupport] = useState(false);

  async function handleEndSupport() {
    setEndingSupport(true);
    try {
      await fetch("/api/admin/support/end", { method: "POST" });
      router.push("/admin/soporte");
      router.refresh();
    } finally {
      setEndingSupport(false);
    }
  }

  async function handlePinSubmit(targetPin?: string) {
    const code = (targetPin ?? pinValue).replace(/\D/g, "");
    if (code.length !== 4) {
      setPinError("Ingresa tu PIN de 4 dígitos.");
      return;
    }
    setPinBusy(true);
    setPinError("");
    try {
      const res = await fetch("/api/auth/pin-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: code }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPinError(json.error || "PIN incorrecto.");
        setPinValue("");
        return;
      }
      setPinModalOpen(false);
      setPinValue("");
      router.push(json.defaultRoute || "/app/pos");
      router.refresh();
    } catch {
      setPinError("Error de conexión al cambiar de operador.");
    } finally {
      setPinBusy(false);
    }
  }

  const roleMeta = getRoleMeta(user.role);
  const canOperatePos = canRole(user.role, "POS_OPERATE");
  const canEditSettings = canRole(user.role, "SETTINGS_MANAGE");
  const defaultHome = getDefaultRouteForRole(user.role);
  const isRouteAllowed = canAccessRoute(user.role, pathname);

  const visibleNavItems = NAV_ITEMS.filter((item) =>
    canAccessRoute(user.role, item.href)
  ).map((item) => {
    if (item.href === "/app/configuracion" && !canEditSettings) {
      return { ...item, label: "Equipo y Usuarios", icon: Users };
    }
    return item;
  });

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const businessLabel =
    tenant.businessType === "ROPA"
      ? "Tienda de Ropa"
      : tenant.businessType === "ABARROTES"
        ? "Abarrotes"
        : tenant.businessType === "PULPERIA"
          ? "Pulpería"
          : "Comercio";

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-100">
      <div>
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
          <Link href={defaultHome} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-xs font-extrabold text-emerald-400 ring-1 ring-emerald-500/30">
              {PLATFORM_BRAND.shortCode}
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white">
                {PLATFORM_BRAND.name}
              </p>
              <p className="text-[11px] text-emerald-400">Costa Rica</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <StoreBadge
              name={tenant.name}
              brandColor={tenant.brandColor}
              logoInitials={tenant.logoInitials}
              logoUrl={tenant.logoUrl}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{tenant.name}</p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                  {businessLabel}
                </span>
                {subscription && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      subscription.status === "ACTIVE"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {subscription.planCode}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <nav className="space-y-1 p-3">
          {visibleNavItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-600 text-white shadow-sm"
                    : item.highlight
                      ? "bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {user.role === "SUPER_ADMIN" && (
          <div className="px-3 pb-2">
            <Link
              href="/admin"
              className="flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <BarChart3 className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Panel Dueño (Analítica)</span>
            </Link>
          </div>
        )}
      </div>

      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 rounded-xl bg-slate-800/70 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Hacienda v4.4</span>
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
              {getHaciendaModeLabel(tenant.haciendaMode)}
            </span>
          </div>
          {tenant.sinpePhone && (
            <p className="mt-1.5 text-slate-300">
              SINPE: <strong className="text-white">{tenant.sinpePhone}</strong>
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <span
              className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.label}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Cerrar sesión"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-red-400 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Sidebar Desktop */}
      <aside className="hidden w-64 shrink-0 lg:block print:hidden">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {supportContext && (
          <div
            className={`sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs font-semibold text-white print:hidden ${
              supportContext.mode === "SUPPORT_WRITE"
                ? "bg-gradient-to-r from-rose-700 to-fuchsia-700"
                : "bg-gradient-to-r from-amber-600 to-orange-600"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                {supportContext.mode === "SUPPORT_WRITE"
                  ? "Modo Soporte (Escritura)"
                  : "Modo Consulta (Solo Lectura)"}
              </span>
              <span>
                Comercio intervenido: <strong>{supportContext.targetTenantName}</strong> ·
                Admin: {supportContext.adminName} · Expira:{" "}
                {new Date(supportContext.expiresAt).toLocaleTimeString("es-CR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
            <button
              type="button"
              onClick={handleEndSupport}
              disabled={endingSupport}
              className="rounded-lg bg-white px-3 py-1 text-[11px] font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
            >
              {endingSupport ? "Cerrando..." : "Finalizar soporte"}
            </button>
          </div>
        )}

        {maintenanceNotice && (
          <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 print:hidden">
            <strong>Mantenimiento programado:</strong> {maintenanceNotice}
          </div>
        )}

        {announcements.length > 0 && (
          <div className="space-y-1 border-b border-sky-200 bg-sky-50 px-4 py-2 print:hidden">
            {announcements.map((a) => (
              <p
                key={a.id}
                className={`text-xs ${
                  a.severity === "CRITICAL"
                    ? "font-bold text-red-700"
                    : a.severity === "WARN"
                      ? "font-semibold text-amber-800"
                      : "text-sky-900"
                }`}
              >
                <strong>{a.title}:</strong> {a.message}
              </p>
            ))}
          </div>
        )}

        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 lg:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-slate-800">
              {tenant.name}
            </span>
            <span className="hidden text-xs text-slate-400 sm:inline">
              · {businessLabel} · Costa Rica
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {user.role !== "SUPER_ADMIN" && (
              <button
                type="button"
                onClick={() => {
                  setPinValue("");
                  setPinError("");
                  setPinModalOpen(true);
                }}
                title="Cambio rápido de operador por PIN"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">Cambiar PIN</span>
              </button>
            )}
            {canOperatePos ? (
              <>
                <Link
                  href="/app/caja"
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                    hasOpenShift
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                  }`}
                >
                  {hasOpenShift ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Mi Caja Abierta</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Sin Caja Abierta</span>
                    </>
                  )}
                </Link>
                <Link
                  href="/app/pos"
                  className="hidden rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 sm:inline-flex"
                >
                  Ir a Caja POS
                </Link>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-800 ring-1 ring-violet-200">
                <span>{roleMeta.label}</span>
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <PlanGateProvider
            planCode={subscription?.planCode || "EMPRENDEDOR"}
            userRole={user.role}
          >
            {isRouteAllowed ? (
              children
            ) : (
              <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  Acceso restringido para tu rol
                </h2>
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  Tu perfil actual:{" "}
                  <span className="text-slate-800">{roleMeta.label}</span>
                </p>
                <p className="mt-3 text-sm text-slate-600">
                  {getRouteRequiredRoleHint(pathname)}
                </p>
                <Link
                  href={defaultHome}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  <span>Ir a mi área de trabajo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </PlanGateProvider>
        </main>
      </div>

      {/* Modal Cambio Rápido de Operador por PIN */}
      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:hidden"
          onClick={() => setPinModalOpen(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  Cambio Rápido por PIN
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex justify-center gap-2.5 py-2">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl border text-xl font-extrabold ${
                    pinValue.length > idx
                      ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-300"
                  }`}
                >
                  {pinValue.length > idx ? "•" : ""}
                </span>
              ))}
            </div>

            {pinError && (
              <p className="text-center text-xs font-semibold text-red-600">
                {pinError}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"].map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={pinBusy}
                  onClick={() => {
                    if (key === "C") {
                      setPinValue("");
                      setPinError("");
                    } else if (key === "OK") {
                      void handlePinSubmit();
                    } else if (pinValue.length < 4) {
                      const next = pinValue + key;
                      setPinValue(next);
                      setPinError("");
                      if (next.length === 4) {
                        void handlePinSubmit(next);
                      }
                    }
                  }}
                  className={`rounded-xl py-3 text-sm font-bold transition cursor-pointer ${
                    key === "OK"
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : key === "C"
                        ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        : "border border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

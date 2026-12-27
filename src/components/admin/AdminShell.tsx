"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Layers,
  Headphones,
  Database,
  Activity,
  ScrollText,
  ShieldCheck,
  Sliders,
  Menu,
  X,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { YobLogo } from "@/components/YobLogo";
import {
  canPlatformRole,
  PLATFORM_ROLE_META,
  type PlatformPermission,
  type PlatformRole,
} from "@/lib/platform-rbac";

interface AdminShellProps {
  children: React.ReactNode;
  user: {
    id: string;
    name: string;
    email: string;
    platformRole: PlatformRole;
  };
}

interface AdminNavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permission: PlatformPermission;
  phaseBadge?: string;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    href: "/admin",
    label: "Dashboard general",
    icon: LayoutDashboard,
    permission: "PLATFORM_DASHBOARD_VIEW",
  },
  {
    href: "/admin/comercios",
    label: "Gestión de comercios",
    icon: Building2,
    permission: "TENANTS_VIEW",
  },
  {
    href: "/admin/finanzas",
    label: "Finanzas y pagos",
    icon: CreditCard,
    permission: "FINANCE_VIEW",
    phaseBadge: "F2",
  },
  {
    href: "/admin/planes",
    label: "Planes y suscripciones",
    icon: Layers,
    permission: "PLANS_VIEW",
    phaseBadge: "F2",
  },
  {
    href: "/admin/soporte",
    label: "Soporte y asistencia",
    icon: Headphones,
    permission: "SUPPORT_READ",
    phaseBadge: "F3",
  },
  {
    href: "/admin/bases-datos",
    label: "Bases de datos y respaldos",
    icon: Database,
    permission: "DATABASE_VIEW",
    phaseBadge: "F4",
  },
  {
    href: "/admin/monitoreo",
    label: "Monitoreo del sistema",
    icon: Activity,
    permission: "MONITORING_VIEW",
    phaseBadge: "F5",
  },
  {
    href: "/admin/auditoria",
    label: "Auditoría y actividades",
    icon: ScrollText,
    permission: "AUDIT_GLOBAL_VIEW",
  },
  {
    href: "/admin/administradores",
    label: "Administradores y permisos",
    icon: ShieldCheck,
    permission: "ADMINS_MANAGE",
    phaseBadge: "F5",
  },
  {
    href: "/admin/configuracion",
    label: "Configuración global",
    icon: Sliders,
    permission: "PLATFORM_SETTINGS_MANAGE",
    phaseBadge: "F6",
  },
];

export function AdminShell({ children, user }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const roleMeta = PLATFORM_ROLE_META[user.platformRole];
  const visibleItems = ADMIN_NAV_ITEMS.filter((item) =>
    canPlatformRole(user.platformRole, item.permission)
  );

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0f0720] text-slate-100">
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Brand header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className="group flex flex-col gap-1"
          >
            <YobLogo size="sm" variant="dark" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-fuchsia-300/80">
              Centro de Control Global
            </span>
          </Link>
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-gradient-to-r from-fuchsia-600/85 to-violet-600/85 text-white shadow-sm"
                    : "text-slate-300/85 hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.phaseBadge && !active && (
                  <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white/60">
                    {item.phaseBadge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer / Profile */}
      <div className="border-t border-white/10 p-3.5 space-y-3">
        <Link
          href="/app/pos"
          className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.09]"
        >
          <ExternalLink className="h-3.5 w-3.5 text-fuchsia-300" />
          <span>Ir al POS principal</span>
        </Link>

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-white">{user.name}</p>
            <p className="truncate text-[10px] text-slate-400">{user.email}</p>
            <span
              className={`mt-1 inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${roleMeta.badgeClass}`}
            >
              {roleMeta.shortLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-red-400 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Abrir menú"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">
                Super Admin · YOB.POS
              </p>
              <p className="hidden truncate text-[11px] text-slate-500 sm:block">
                Administración global multi-comercio con aislamiento por comercio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 sm:inline-block">
              Fase 1 activa
            </span>
            <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white">
              {roleMeta.shortLabel}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}

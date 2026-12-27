"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, ShieldCheck, X } from "lucide-react";
import { PLATFORM_ROLES, type PlatformRole } from "@/lib/platform-rbac";

interface AdminsData {
  admins: Array<{
    id: string;
    name: string;
    email: string | null;
    role: string;
    effectivePlatformRole: PlatformRole;
    isActive: boolean;
    tenant: { name: string };
  }>;
  rolesMeta: Record<PlatformRole, { label: string; description: string; badgeClass: string }>;
  rolesPermissions: Record<PlatformRole, string[]>;
}

export default function AdminAdministradoresPage() {
  const [data, setData] = useState<AdminsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    platformRole: "TECH_SUPPORT" as PlatformRole,
    confirmPassword: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/admins");
      const json = await res.json();
      if (res.ok) setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error || "No se pudo guardar." });
    } else {
      setModalOpen(false);
      setForm({
        name: "",
        email: "",
        password: "",
        platformRole: "TECH_SUPPORT",
        confirmPassword: "",
      });
      setMsg({ type: "ok", text: `Administrador actualizado (${json.operationId}).` });
      await load();
    }
  }

  async function handleChangeRole(id: string, platformRole: PlatformRole) {
    const pwd = window.prompt("Confirme su contraseña de Propietario:");
    if (!pwd) return;
    setMsg(null);
    const res = await fetch(`/api/admin/admins/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platformRole, confirmPassword: pwd }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error || "No se pudo cambiar el rol." });
    } else {
      setMsg({ type: "ok", text: `Rol actualizado (${json.operationId}).` });
      await load();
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
            Administradores y Permisos
          </h1>
          <p className="text-xs text-slate-500">
            Equipo interno de plataforma con autenticación reforzada para cambios críticos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo administrador</span>
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            msg.type === "ok"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Tabla administradores */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Nombre / Correo</th>
              <th className="px-4 py-3">Rol de Plataforma</th>
              <th className="px-4 py-3">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.admins.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-3">
                  <p className="font-bold text-slate-900">{a.name}</p>
                  <p className="text-[11px] text-slate-500">{a.email}</p>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={a.effectivePlatformRole}
                    onChange={(e) =>
                      void handleChangeRole(a.id, e.target.value as PlatformRole)
                    }
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    {PLATFORM_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {data.rolesMeta[r].label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      a.isActive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-700"
                    }`}
                  >
                    {a.isActive ? "Activo" : "Inactivo"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Matriz de roles */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {PLATFORM_ROLES.map((r) => (
          <div
            key={r}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-fuchsia-600" />
              <h3 className="text-sm font-bold text-slate-900">
                {data.rolesMeta[r].label}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {data.rolesMeta[r].description}
            </p>
            <p className="mt-2 text-[10px] font-bold text-slate-400">
              {data.rolesPermissions[r].length} permisos asignados
            </p>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Agregar administrador
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3 text-xs">
              <input
                required
                placeholder="Nombre completo"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                required
                type="email"
                placeholder="Correo electrónico"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <input
                required
                type="password"
                minLength={8}
                placeholder="Contraseña (mín. 8 caracteres)"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <select
                value={form.platformRole}
                onChange={(e) =>
                  setForm({ ...form, platformRole: e.target.value as PlatformRole })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              >
                {PLATFORM_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {data.rolesMeta[r].label}
                  </option>
                ))}
              </select>
              <input
                required
                type="password"
                placeholder="Tu contraseña actual de Propietario *"
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm({ ...form, confirmPassword: e.target.value })
                }
                className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-900 py-2.5 font-bold text-white cursor-pointer"
              >
                Crear / Asignar rol
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

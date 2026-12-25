"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ArrowLeft } from "lucide-react";
import { DemoLoginButtons } from "@/components/DemoLoginButtons";
import { PLATFORM_BRAND } from "@/lib/brand";
import { getDefaultRouteForRole } from "@/lib/rbac";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDemo, setShowDemo] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo iniciar sesión.");
        setLoading(false);
        return;
      }
      router.push(getDefaultRouteForRole(data.user?.role));
      router.refresh();
    } catch {
      setError("Error de red al intentar ingresar.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver al inicio</span>
        </Link>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-xs font-extrabold text-emerald-400">
              {PLATFORM_BRAND.shortCode}
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Ingresar a {PLATFORM_BRAND.name}
              </h1>
              <p className="text-xs text-slate-500">
                Acceso para dueños, supervisores, inventario y caja
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Usuario o correo electrónico
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="ej: sofia.caja o tu@comercio.cr"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contraseña
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Iniciar sesión</span>
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            ¿Comercio nuevo?{" "}
            <Link href="/registro" className="font-semibold text-emerald-700 hover:underline">
              Crea tu cuenta gratis (14 días)
            </Link>
          </p>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <button
              type="button"
              onClick={() => setShowDemo((prev) => !prev)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              ¿Quieres explorar antes de registrarte?{" "}
              <span className="font-semibold text-emerald-700 underline">
                Ver demo interactiva
              </span>
            </button>
            {showDemo && (
              <div className="mt-3 text-left">
                <DemoLoginButtons compact />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

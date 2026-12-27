"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Store, Shirt, Loader2, Play, X, ArrowRight } from "lucide-react";

interface DemoLoginButtonsProps {
  compact?: boolean;
  variant?: "light" | "dark";
}

export function DemoLoginButtons({ compact = false, variant = "light" }: DemoLoginButtonsProps) {
  const router = useRouter();
  const [loadingTenant, setLoadingTenant] = useState<"pulperia" | "ropa" | null>(null);
  const [error, setError] = useState("");
  const isDark = variant === "dark";

  async function handleDemo(tenant: "pulperia" | "ropa") {
    setError("");
    setLoadingTenant(tenant);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenant }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo abrir la demostración.");
        setLoadingTenant(null);
        return;
      }
      router.push(data.redirectTo || "/app/pos");
      router.refresh();
    } catch {
      setError("Error de conexión al abrir la demostración.");
      setLoadingTenant(null);
    }
  }

  return (
    <div className="space-y-2">
      <div className={`grid gap-3 ${compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
        <button
          type="button"
          onClick={() => handleDemo("pulperia")}
          disabled={loadingTenant !== null}
          className={
            isDark
              ? "flex items-center justify-between gap-2.5 rounded-2xl border border-amber-400/25 bg-white/[0.04] px-4 py-3.5 text-left text-sm font-semibold text-white backdrop-blur-md transition hover:border-amber-300/50 hover:bg-amber-400/10 disabled:opacity-60 cursor-pointer"
              : "flex items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left text-sm font-semibold text-emerald-950 transition hover:border-emerald-400 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
          }
        >
          <div className="flex items-center gap-2.5">
            {loadingTenant === "pulperia" ? (
              <Loader2 className={`h-4 w-4 animate-spin ${isDark ? "text-amber-300" : "text-emerald-700"}`} />
            ) : (
              <Store className={`h-4 w-4 ${isDark ? "text-amber-300" : "text-emerald-700"}`} />
            )}
            <div>
              <p className="font-bold leading-tight">Pulpería y Abarrotes</p>
              <p className={`text-[11px] font-normal ${isDark ? "text-amber-100/75" : "text-emerald-800"}`}>
                Canasta 1%, granel y SINPE
              </p>
            </div>
          </div>
          <ArrowRight className={`h-4 w-4 shrink-0 ${isDark ? "text-amber-300" : "text-emerald-700"}`} />
        </button>

        <button
          type="button"
          onClick={() => handleDemo("ropa")}
          disabled={loadingTenant !== null}
          className={
            isDark
              ? "flex items-center justify-between gap-2.5 rounded-2xl border border-fuchsia-400/25 bg-white/[0.04] px-4 py-3.5 text-left text-sm font-semibold text-white backdrop-blur-md transition hover:border-fuchsia-300/50 hover:bg-fuchsia-400/10 disabled:opacity-60 cursor-pointer"
              : "flex items-center justify-between gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left text-sm font-semibold text-indigo-950 transition hover:border-indigo-400 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
          }
        >
          <div className="flex items-center gap-2.5">
            {loadingTenant === "ropa" ? (
              <Loader2 className={`h-4 w-4 animate-spin ${isDark ? "text-fuchsia-300" : "text-indigo-700"}`} />
            ) : (
              <Shirt className={`h-4 w-4 ${isDark ? "text-fuchsia-300" : "text-indigo-700"}`} />
            )}
            <div>
              <p className="font-bold leading-tight">Tienda de Ropa / Boutique</p>
              <p className={`text-[11px] font-normal ${isDark ? "text-fuchsia-100/75" : "text-indigo-800"}`}>
                Tallas, colores y cambios
              </p>
            </div>
          </div>
          <ArrowRight className={`h-4 w-4 shrink-0 ${isDark ? "text-fuchsia-300" : "text-indigo-700"}`} />
        </button>
      </div>
      {error && <p className={`text-xs font-medium ${isDark ? "text-rose-300" : "text-red-600"}`}>{error}</p>}
    </div>
  );
}

export function DemoModalButton({ variant = "light" }: { variant?: "light" | "dark" }) {
  const [open, setOpen] = useState(false);
  const isDark = variant === "dark";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          isDark
            ? "inline-flex items-center justify-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] px-6 py-3.5 text-sm font-semibold text-white/90 backdrop-blur-md transition hover:border-fuchsia-400/45 hover:bg-white/[0.11] cursor-pointer"
            : "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 cursor-pointer"
        }
      >
        {isDark ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-fuchsia-500/25 text-fuchsia-300">
            <Play className="h-3 w-3 fill-current" />
          </span>
        ) : (
          <Play className="h-4 w-4 text-emerald-600" />
        )}
        <span>Ver demo interactiva</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recorrido guiado YOB.POS"
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 text-left ${
            isDark ? "bg-[#05020b]/80 backdrop-blur-md" : "bg-slate-950/60"
          }`}
        >
          <div
            className={
              isDark
                ? "w-full max-w-lg rounded-3xl border border-white/15 bg-[#120824]/95 p-6 text-white shadow-[0_0_80px_-20px_rgba(192,132,252,0.5)]"
                : "w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            }
          >
            <div
              className={`flex items-start justify-between border-b pb-3 ${
                isDark ? "border-white/10" : "border-slate-100"
              }`}
            >
              <div>
                <span
                  className={
                    isDark
                      ? "rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-200"
                      : "rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700"
                  }
                >
                  Recorrido Guiado YOB.POS
                </span>
                <h3 className={`mt-1.5 text-lg font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
                  Elige el giro de negocio que quieres explorar
                </h3>
                <p className={`text-xs ${isDark ? "text-white/65" : "text-slate-500"}`}>
                  Ingresa al instante con catálogo, inventario y caja listos para probar.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar ventana"
                onClick={() => setOpen(false)}
                className={
                  isDark
                    ? "rounded-lg p-1 text-white/55 hover:bg-white/10 hover:text-white cursor-pointer"
                    : "rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                }
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <DemoLoginButtons variant={variant} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

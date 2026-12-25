"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Store, Shirt, Loader2, Play, X, ArrowRight } from "lucide-react";

interface DemoLoginButtonsProps {
  compact?: boolean;
}

export function DemoLoginButtons({ compact = false }: DemoLoginButtonsProps) {
  const router = useRouter();
  const [loadingTenant, setLoadingTenant] = useState<"pulperia" | "ropa" | null>(null);
  const [error, setError] = useState("");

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
          className="flex items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left text-sm font-semibold text-emerald-950 transition hover:border-emerald-400 hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            {loadingTenant === "pulperia" ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
            ) : (
              <Store className="h-4 w-4 text-emerald-700" />
            )}
            <div>
              <p className="font-bold leading-tight">Pulpería y Abarrotes</p>
              <p className="text-[11px] font-normal text-emerald-800">
                Canasta 1%, granel y SINPE
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-emerald-700 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => handleDemo("ropa")}
          disabled={loadingTenant !== null}
          className="flex items-center justify-between gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-left text-sm font-semibold text-indigo-950 transition hover:border-indigo-400 hover:bg-indigo-100 disabled:opacity-60 cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            {loadingTenant === "ropa" ? (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
            ) : (
              <Shirt className="h-4 w-4 text-indigo-700" />
            )}
            <div>
              <p className="font-bold leading-tight">Tienda de Ropa / Boutique</p>
              <p className="text-[11px] font-normal text-indigo-800">
                Tallas, colores y cambios
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-indigo-700 shrink-0" />
        </button>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function DemoModalButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 cursor-pointer"
      >
        <Play className="h-4 w-4 text-emerald-600" />
        <span>Ver demo interactiva</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 text-left">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Recorrido Guiado YOB.POS
                </span>
                <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                  Elige el giro de negocio que quieres explorar
                </h3>
                <p className="text-xs text-slate-500">
                  Ingresa al instante con catálogo, inventario y caja listos para probar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <DemoLoginButtons />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

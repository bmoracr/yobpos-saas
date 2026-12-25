"use client";

import { useState } from "react";
import { Search, X, Check } from "lucide-react";
import { searchCabys, type CabysEntry } from "@/lib/cabys-cr";

interface CabysPickerProps {
  currentCode: string;
  onSelect: (entry: CabysEntry) => void;
}

export function CabysPicker({ currentCode, onSelect }: CabysPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const results = searchCabys(query);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
      >
        <Search className="h-3.5 w-3.5 text-emerald-600" />
        <span>Buscar en Catálogo CABYS</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Buscador CABYS Costa Rica (Hacienda / BCCR)
                </h3>
                <p className="text-xs text-slate-500">
                  Al seleccionar un código se asigna automáticamente la tarifa de IVA oficial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-slate-100 p-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por producto, categoría o código (ej: arroz, camiseta, leche, 2316...)"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-4 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {results.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No se encontraron códigos CABYS para &ldquo;{query}&rdquo;. Puede digitar el código de 13 dígitos manualmente.
                </p>
              ) : (
                results.map((entry) => {
                  const selected = entry.code === currentCode;
                  return (
                    <button
                      key={entry.code}
                      type="button"
                      onClick={() => {
                        onSelect(entry);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition hover:bg-emerald-50/60 cursor-pointer ${
                        selected ? "bg-emerald-50" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-800">
                            {entry.code}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {entry.categoryHint}
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-700">{entry.description}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            entry.ivaRate === 1
                              ? "bg-emerald-100 text-emerald-800"
                              : entry.ivaRate === 13
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          IVA {entry.ivaRate}%
                        </span>
                        {selected && <Check className="h-4 w-4 text-emerald-600" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

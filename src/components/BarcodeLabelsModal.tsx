"use client";

import { useMemo, useState } from "react";
import { X, Printer, Barcode, Check } from "lucide-react";
import { formatCRC } from "@/lib/format";
import { buildCode39Bars } from "@/lib/barcode";
import type { ProductDTO } from "@/types/pos";

interface LabelOption {
  key: string;
  name: string;
  sublabel: string;
  code: string;
  price: number;
}

interface BarcodeLabelsModalProps {
  products: ProductDTO[];
  onClose: () => void;
}

function Code39Svg({ value }: { value: string }) {
  const { bars, width, value: clean } = useMemo(
    () => buildCode39Bars(value),
    [value]
  );

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${width} 42`}
        className="h-10 w-full max-w-[180px]"
        preserveAspectRatio="none"
      >
        <rect x={0} y={0} width={width} height={42} fill="#ffffff" />
        {bars.map((bar, i) => (
          <rect key={i} x={bar.x} y={2} width={bar.w} height={38} fill="#0f172a" />
        ))}
      </svg>
      <span className="mt-0.5 font-mono text-[9px] font-semibold tracking-wider text-slate-700">
        {clean}
      </span>
    </div>
  );
}

export function BarcodeLabelsModal({
  products,
  onClose,
}: BarcodeLabelsModalProps) {
  const options = useMemo<LabelOption[]>(() => {
    const rows: LabelOption[] = [];
    for (const p of products) {
      if (p.hasVariants && p.variants.length > 0) {
        for (const v of p.variants) {
          rows.push({
            key: `v-${v.id}`,
            name: p.name,
            sublabel: `Talla ${v.size} · ${v.color}`,
            code: v.barcode || v.sku || p.sku,
            price: v.priceOverride || p.price,
          });
        }
      } else {
        rows.push({
          key: `p-${p.id}`,
          name: p.name,
          sublabel: p.sku,
          code: p.barcode || p.sku,
          price: p.price,
        });
      }
    }
    return rows;
  }, [products]);

  const [selectedQty, setSelectedQty] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const opt of options.slice(0, 6)) {
      init[opt.key] = 2;
    }
    return init;
  });
  const [showPrice, setShowPrice] = useState(true);
  const [showSublabel, setShowSublabel] = useState(true);

  const printableLabels = useMemo(() => {
    const out: Array<LabelOption & { copyIdx: number }> = [];
    for (const opt of options) {
      const qty = Math.max(0, Math.min(40, selectedQty[opt.key] || 0));
      for (let i = 0; i < qty; i++) {
        out.push({ ...opt, copyIdx: i });
      }
    }
    return out;
  }, [options, selectedQty]);

  function toggleItem(key: string) {
    setSelectedQty((prev) => ({
      ...prev,
      [key]: prev[key] > 0 ? 0 : 2,
    }));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 print:static print:bg-white print:p-0">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl print:max-h-none print:rounded-none print:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-slate-900 p-2 text-emerald-400">
              <Barcode className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Etiquetas de Código de Barras Imprimibles
              </h3>
              <p className="text-xs text-slate-500">
                Ideal para boutiques, ropa sin código o productos empacados localmente (Code-39).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-hidden p-5 lg:grid-cols-12 print:block print:p-0">
          {/* Selector */}
          <div className="flex flex-col space-y-3 overflow-hidden lg:col-span-5 print:hidden">
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(e) => setShowPrice(e.target.checked)}
                />
                <span>Mostrar precio</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSublabel}
                  onChange={(e) => setShowSublabel(e.target.checked)}
                />
                <span>Mostrar talla/SKU</span>
              </label>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {options.map((opt) => {
                const qty = selectedQty[opt.key] || 0;
                const active = qty > 0;
                return (
                  <div
                    key={opt.key}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      active
                        ? "border-emerald-300 bg-emerald-50/60"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(opt.key)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          active
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">{opt.name}</p>
                        <p className="truncate text-[10px] text-slate-500">
                          {opt.sublabel} · {formatCRC(opt.price)}
                        </p>
                      </div>
                    </button>

                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={qty}
                      onChange={(e) =>
                        setSelectedQty((prev) => ({
                          ...prev,
                          [opt.key]: Math.max(0, Math.min(40, Number(e.target.value) || 0)),
                        }))
                      }
                      aria-label={`Cantidad etiquetas ${opt.name}`}
                      className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-bold"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Vista previa imprimible */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-4 lg:col-span-7 print:border-0 print:bg-white print:p-2">
            <div className="mb-3 flex items-center justify-between text-xs print:hidden">
              <span className="font-bold text-slate-700">
                Vista previa ({printableLabels.length} etiqueta
                {printableLabels.length === 1 ? "" : "s"})
              </span>
              <button
                type="button"
                disabled={printableLabels.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimir Etiquetas</span>
              </button>
            </div>

            {printableLabels.length === 0 ? (
              <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
                Selecciona al menos un producto para generar sus etiquetas.
              </div>
            ) : (
              <div className="grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto sm:grid-cols-3 print:grid-cols-3 print:gap-2 print:overflow-visible">
                {printableLabels.map((lbl) => (
                  <div
                    key={`${lbl.key}-${lbl.copyIdx}`}
                    className="flex flex-col items-center justify-between rounded-xl border border-dashed border-slate-300 bg-white px-2.5 py-2 text-center print:break-inside-avoid print:border-slate-400"
                  >
                    <p className="line-clamp-1 text-[10px] font-bold text-slate-900">
                      {lbl.name}
                    </p>
                    {showSublabel && (
                      <p className="text-[9px] text-slate-500">{lbl.sublabel}</p>
                    )}
                    <div className="my-1 w-full">
                      <Code39Svg value={lbl.code} />
                    </div>
                    {showPrice && (
                      <p className="text-xs font-extrabold text-slate-900">
                        {formatCRC(lbl.price)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

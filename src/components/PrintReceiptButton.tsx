"use client";

import { Printer } from "lucide-react";

export function PrintReceiptButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer print:hidden"
    >
      <Printer className="h-4 w-4" />
      <span>Imprimir o Guardar PDF</span>
    </button>
  );
}

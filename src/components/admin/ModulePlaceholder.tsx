import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck } from "lucide-react";

interface ModulePlaceholderProps {
  title: string;
  phase: string;
  description: string;
  capabilities: string[];
}

export function ModulePlaceholder({
  title,
  phase,
  description,
  capabilities,
}: ModulePlaceholderProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
          <Clock className="h-3.5 w-3.5" />
          <span>Programado en {phase}</span>
        </div>

        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          {description}
        </p>

        <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50 p-5">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Capacidades incluidas en esta fase</span>
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {capabilities.map((cap) => (
              <li
                key={cap}
                className="flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-xs font-medium text-slate-700 ring-1 ring-slate-200/70"
              >
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-fuchsia-500" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/admin/comercios"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <span>Ir a Gestión de Comercios</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/admin/auditoria"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span>Ver Auditoría Global</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

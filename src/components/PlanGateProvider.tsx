"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Crown, Lock, Sparkles, X } from "lucide-react";
import {
  FeatureKey,
  PLAN_FEATURES,
  PlanCode,
  hasPlanFeature,
  normalizePlanCode,
} from "@/lib/features";
import { getSaasPlan } from "@/lib/constants";
import { AppRole, canRole, normalizeRole } from "@/lib/rbac";

interface PlanGateContextValue {
  planCode: PlanCode;
  userRole: AppRole;
  hasFeature: (feature: FeatureKey) => boolean;
  requestUpgrade: (feature: FeatureKey, moduleName?: string) => void;
}

const PlanGateContext = createContext<PlanGateContextValue>({
  planCode: "EMPRENDEDOR",
  userRole: "CASHIER",
  hasFeature: () => false,
  requestUpgrade: () => {},
});

export function usePlanGate() {
  return useContext(PlanGateContext);
}

export function LockChip({
  plan,
  className = "",
}: {
  plan: "Pro" | "Empresarial";
  className?: string;
}) {
  const isEnterprise = plan === "Empresarial";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
        isEnterprise
          ? "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200"
          : "bg-amber-100 text-amber-800 ring-1 ring-amber-200"
      } ${className}`}
    >
      <Lock className="h-2.5 w-2.5" />
      <span>{plan}</span>
    </span>
  );
}

export function PlanGateProvider({
  planCode: rawPlanCode,
  userRole,
  children,
}: {
  planCode?: string | null;
  userRole?: string | null;
  children: React.ReactNode;
}) {
  const planCode = normalizePlanCode(rawPlanCode);
  const normalizedRole = normalizeRole(userRole);
  const canManageSubscription = canRole(normalizedRole, "SUBSCRIPTION_MANAGE");
  const currentPlanInfo = getSaasPlan(planCode);
  const [activeFeature, setActiveFeature] = useState<FeatureKey | null>(null);

  const hasFeature = useCallback(
    (feature: FeatureKey) => hasPlanFeature(planCode, feature, userRole),
    [planCode, userRole]
  );

  const requestUpgrade = useCallback(
    (feature: FeatureKey, moduleName = "app") => {
      setActiveFeature(feature);
      const def = PLAN_FEATURES[feature];
      const currentPath =
        typeof window !== "undefined" ? window.location.pathname : "/app";

      void fetch("/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          events: [
            {
              eventType: "FEATURE_LOCKED",
              module: moduleName,
              elementId: `locked:${feature}`,
              path: currentPath,
              status: "SUCCESS",
              metadata: {
                feature,
                requiredPlan: def.requiredPlan,
                currentPlan: planCode,
              },
            },
          ],
        }),
      }).catch(() => {});
    },
    [planCode]
  );

  const value = useMemo(
    () => ({
      planCode,
      userRole: normalizedRole,
      hasFeature,
      requestUpgrade,
    }),
    [planCode, normalizedRole, hasFeature, requestUpgrade]
  );

  const activeDef = activeFeature ? PLAN_FEATURES[activeFeature] : null;
  const isEnterprise = activeDef?.requiredPlan === "EMPRESARIAL";

  return (
    <PlanGateContext.Provider value={value}>
      {children}

      {activeDef && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveFeature(null)}
        >
          <div
            className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-6 py-5 text-white ${
                isEnterprise
                  ? "bg-gradient-to-r from-indigo-700 via-slate-900 to-indigo-900"
                  : "bg-gradient-to-r from-emerald-700 via-slate-900 to-emerald-900"
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveFeature(null)}
                aria-label="Cerrar ventana"
                className="absolute right-4 top-4 rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                  <Crown className="h-3.5 w-3.5 text-amber-300" />
                  <span>Requiere {activeDef.requiredPlanName}</span>
                </span>
                <span className="rounded-full bg-black/25 px-2.5 py-1 text-xs font-medium text-emerald-200">
                  {activeDef.priceText}
                </span>
              </div>

              <h3 className="mt-3 text-xl font-bold leading-snug">
                {activeDef.title}
              </h3>
              <p className="mt-1.5 text-sm text-slate-200">
                {activeDef.description}
              </p>
            </div>

            <div className="space-y-4 p-6">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500">Tu suscripción actual:</span>
                <span className="font-bold text-slate-800">
                  {currentPlanInfo.name}
                </span>
              </div>

              <div>
                <p className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span>Qué desbloqueas al actualizar</span>
                </p>
                <ul className="space-y-2">
                  {activeDef.benefits.map((benefit) => (
                    <li
                      key={benefit}
                      className="flex items-start gap-2.5 text-sm text-slate-700"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {!canManageSubscription && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
                  Esta función requiere el{" "}
                  <strong>{activeDef.requiredPlanName}</strong> ({activeDef.priceText}).
                  Solicita al <strong>Dueño del Negocio</strong> activarla desde su
                  módulo de Suscripción.
                </div>
              )}

              <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  onClick={() => setActiveFeature(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  {canManageSubscription ? "Seguir explorando" : "Entendido"}
                </button>
                {canManageSubscription && (
                  <Link
                    href={`/app/suscripcion?highlight=${activeDef.requiredPlan}`}
                    onClick={() => setActiveFeature(null)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <span>Desbloquear en {activeDef.requiredPlanName}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </PlanGateContext.Provider>
  );
}

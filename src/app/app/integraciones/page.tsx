"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FileCheck2,
  CreditCard,
  ShieldCheck,
  Upload,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  Copy,
  Check,
  Search,
  Smartphone,
  Lock,
  Activity,
} from "lucide-react";
import { ID_TYPES_CR, getHaciendaModeLabel } from "@/lib/constants";
import { searchEconomicActivities } from "@/lib/activities-cr";
import { LockChip, usePlanGate } from "@/components/PlanGateProvider";

interface HaciendaDiagnosticCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface HaciendaState {
  fiscal: {
    legalName: string;
    idType: string;
    taxId: string;
    economicActivity: string;
    branchCode: string;
    terminalCode: string;
  };
  hacienda: {
    environment: "LOCAL_SIMULATION" | "SANDBOX" | "PRODUCTION";
    atvUsername: string;
    hasAtvPassword: boolean;
    p12FileName: string;
    p12SizeBytes: number;
    p12UploadedAt: string | null;
    hasP12: boolean;
    hasP12Pin: boolean;
    lastTestAt: string | null;
    lastTestStatus: string;
    lastTestMessage: string;
  };
}

interface PaymentGatewayItem {
  provider: "TILOPAY" | "ONVOPAY" | "SINPE";
  isEnabled: boolean;
  environment: "SANDBOX" | "PRODUCTION";
  publicKey: string;
  apiUser: string;
  extraMeta: {
    bankName?: string;
    iban?: string;
  };
  hasSecretKey: boolean;
  hasWebhookSecret: boolean;
  webhookUrl: string;
  lastTestAt: string | null;
  lastTestStatus: string;
  lastTestMessage: string;
}

export default function IntegracionesPage() {
  const { hasFeature, requestUpgrade } = usePlanGate();
  const canPaymentGateways = hasFeature("PAYMENT_GATEWAYS");
  const canMultiBranch = hasFeature("MULTI_BRANCH");
  const p12InputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<"hacienda" | "payments">("hacienda");
  const [loading, setLoading] = useState(true);

  // Hacienda state
  const [haciendaData, setHaciendaData] = useState<HaciendaState | null>(null);
  const [atvPasswordInput, setAtvPasswordInput] = useState("");
  const [p12PinInput, setP12PinInput] = useState("");
  const [activityQuery, setActivityQuery] = useState("");
  const [showActivityList, setShowActivityList] = useState(false);
  const [savingHacienda, setSavingHacienda] = useState(false);
  const [uploadingCert, setUploadingCert] = useState(false);
  const [testingHacienda, setTestingHacienda] = useState(false);
  const [haciendaMessage, setHaciendaMessage] = useState("");
  const [haciendaError, setHaciendaError] = useState("");
  const [haciendaChecks, setHaciendaChecks] = useState<HaciendaDiagnosticCheck[]>([]);

  // Payment Gateways state
  const [gateways, setGateways] = useState<PaymentGatewayItem[]>([]);
  const [secretInputs, setSecretInputs] = useState<
    Record<string, { secretKey: string; webhookSecret: string }>
  >({
    TILOPAY: { secretKey: "", webhookSecret: "" },
    ONVOPAY: { secretKey: "", webhookSecret: "" },
    SINPE: { secretKey: "", webhookSecret: "" },
  });
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [gatewayFeedback, setGatewayFeedback] = useState<
    Record<
      string,
      {
        status: "ok" | "error";
        message: string;
        checks?: Array<{ label: string; ok: boolean; detail: string }>;
      }
    >
  >({});
  const [copiedWebhook, setCopiedWebhook] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, pRes] = await Promise.all([
        fetch("/api/integrations/hacienda"),
        fetch("/api/integrations/payments"),
      ]);
      if (hRes.ok) {
        const hJson = await hRes.json();
        setHaciendaData(hJson);
      }
      if (pRes.ok) {
        const pJson = await pRes.json();
        setGateways(pJson.gateways || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredActivities = useMemo(
    () => searchEconomicActivities(activityQuery),
    [activityQuery]
  );

  async function handleSaveHacienda(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!haciendaData) return;
    setSavingHacienda(true);
    setHaciendaMessage("");
    setHaciendaError("");
    try {
      const res = await fetch("/api/integrations/hacienda", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...haciendaData.fiscal,
          environment: haciendaData.hacienda.environment,
          atvUsername: haciendaData.hacienda.atvUsername,
          atvPassword: atvPasswordInput,
          p12Pin: p12PinInput,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setHaciendaError(json.error || "No se pudo guardar la configuración de Hacienda.");
      } else {
        setHaciendaData(json);
        setAtvPasswordInput("");
        setP12PinInput("");
        setHaciendaMessage("Configuración fiscal y credenciales cifradas guardadas.");
      }
    } finally {
      setSavingHacienda(false);
    }
  }

  async function handleUploadP12(file: File) {
    setUploadingCert(true);
    setHaciendaError("");
    setHaciendaMessage("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (p12PinInput.trim()) {
        formData.append("pin", p12PinInput.trim());
      }
      const res = await fetch("/api/integrations/hacienda/certificate", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setHaciendaError(json.error || "No se pudo cargar la llave criptográfica.");
      } else {
        setHaciendaData((prev) =>
          prev
            ? {
                ...prev,
                hacienda: {
                  ...prev.hacienda,
                  hasP12: true,
                  p12FileName: json.p12FileName,
                  p12SizeBytes: json.p12SizeBytes,
                  p12UploadedAt: json.p12UploadedAt,
                  hasP12Pin: json.hasP12Pin,
                },
              }
            : prev
        );
        setP12PinInput("");
        setHaciendaMessage(`Llave criptográfica "${json.p12FileName}" cifrada y guardada.`);
      }
    } finally {
      setUploadingCert(false);
    }
  }

  async function handleDeleteP12() {
    setUploadingCert(true);
    setHaciendaError("");
    try {
      const res = await fetch("/api/integrations/hacienda/certificate", {
        method: "DELETE",
      });
      if (res.ok) {
        setHaciendaData((prev) =>
          prev
            ? {
                ...prev,
                hacienda: {
                  ...prev.hacienda,
                  hasP12: false,
                  hasP12Pin: false,
                  p12FileName: "",
                  p12SizeBytes: 0,
                  p12UploadedAt: null,
                },
              }
            : prev
        );
        setHaciendaMessage("Certificado eliminado de la bóveda.");
      }
    } finally {
      setUploadingCert(false);
    }
  }

  async function handleTestHacienda() {
    setTestingHacienda(true);
    setHaciendaError("");
    setHaciendaMessage("");
    try {
      const res = await fetch("/api/integrations/hacienda/test", { method: "POST" });
      const json = await res.json();
      setHaciendaChecks(json.checks || []);
      if (json.status === "VERIFIED") {
        setHaciendaMessage(json.message);
      } else {
        setHaciendaError(json.message);
      }
      setHaciendaData((prev) =>
        prev
          ? {
              ...prev,
              hacienda: {
                ...prev.hacienda,
                lastTestStatus: json.status,
                lastTestMessage: json.message,
                lastTestAt: json.testedAt,
              },
            }
          : prev
      );
    } finally {
      setTestingHacienda(false);
    }
  }

  function updateGatewayField(
    provider: PaymentGatewayItem["provider"],
    patch: Partial<PaymentGatewayItem>
  ) {
    setGateways((prev) =>
      prev.map((g) => (g.provider === provider ? { ...g, ...patch } : g))
    );
  }

  async function handleSaveGateway(gateway: PaymentGatewayItem) {
    if (
      (gateway.provider === "TILOPAY" || gateway.provider === "ONVOPAY") &&
      !canPaymentGateways
    ) {
      requestUpgrade("PAYMENT_GATEWAYS", "integraciones");
      return;
    }
    setSavingProvider(gateway.provider);
    try {
      const secrets = secretInputs[gateway.provider] || {
        secretKey: "",
        webhookSecret: "",
      };
      const res = await fetch("/api/integrations/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: gateway.provider,
          isEnabled: gateway.isEnabled,
          environment: gateway.environment,
          publicKey: gateway.publicKey,
          apiUser: gateway.apiUser,
          extraMeta: gateway.extraMeta,
          secretKey: secrets.secretKey,
          webhookSecret: secrets.webhookSecret,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setGatewayFeedback((prev) => ({
          ...prev,
          [gateway.provider]: {
            status: "error",
            message: json.error || "No se pudo guardar.",
          },
        }));
      } else {
        setGateways((prev) =>
          prev.map((g) => (g.provider === gateway.provider ? json.gateway : g))
        );
        setSecretInputs((prev) => ({
          ...prev,
          [gateway.provider]: { secretKey: "", webhookSecret: "" },
        }));
        setGatewayFeedback((prev) => ({
          ...prev,
          [gateway.provider]: {
            status: "ok",
            message: "Configuración guardada y cifrada correctamente.",
          },
        }));
      }
    } finally {
      setSavingProvider(null);
    }
  }

  async function handleTestGateway(provider: PaymentGatewayItem["provider"]) {
    if (
      (provider === "TILOPAY" || provider === "ONVOPAY") &&
      !canPaymentGateways
    ) {
      requestUpgrade("PAYMENT_GATEWAYS", "integraciones");
      return;
    }
    setTestingProvider(provider);
    try {
      const res = await fetch("/api/integrations/payments/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = await res.json();
      setGatewayFeedback((prev) => ({
        ...prev,
        [provider]: {
          status: json.status === "VERIFIED" ? "ok" : "error",
          message: json.message,
          checks: json.checks,
        },
      }));
      setGateways((prev) =>
        prev.map((g) =>
          g.provider === provider
            ? {
                ...g,
                lastTestStatus: json.status,
                lastTestMessage: json.message,
              }
            : g
        )
      );
    } finally {
      setTestingProvider(null);
    }
  }

  async function handleCopyWebhook(provider: string, relativePath: string) {
    const fullUrl = `${window.location.origin}${relativePath}`;
    await navigator.clipboard.writeText(fullUrl);
    setCopiedWebhook(provider);
    setTimeout(() => setCopiedWebhook(null), 2000);
  }

  if (loading || !haciendaData) {
    return (
      <div className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span>Cargando centro de integraciones...</span>
      </div>
    );
  }

  const sinpeGateway = gateways.find((g) => g.provider === "SINPE");
  const tilopayGateway = gateways.find((g) => g.provider === "TILOPAY");
  const onvoGateway = gateways.find((g) => g.provider === "ONVOPAY");

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Centro de Integraciones Autogestionables
          </h1>
          <p className="text-xs text-slate-500">
            Conecta tu llave criptográfica de Hacienda v4.4 y configura tus propios métodos y pasarelas de cobro en Costa Rica.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab("hacienda")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "hacienda"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileCheck2 className="h-4 w-4 text-emerald-600" />
            <span>Hacienda CR v4.4</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("payments")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition cursor-pointer ${
              tab === "payments"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <CreditCard className="h-4 w-4 text-sky-600" />
            <span>Pasarelas y SINPE Móvil</span>
          </button>
        </div>
      </div>

      {tab === "hacienda" ? (
        <div className="space-y-5">
          {/* Banner de estado Hacienda */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">Estado Actual</p>
                <p className="text-base font-extrabold text-slate-900">
                  {getHaciendaModeLabel(haciendaData.hacienda.environment)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                  haciendaData.hacienda.hasP12
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                <Lock className="h-3 w-3" />
                {haciendaData.hacienda.hasP12
                  ? `Llave cifrada: ${haciendaData.hacienda.p12FileName}`
                  : "Sin llave .p12 cargada"}
              </span>

              {haciendaData.hacienda.lastTestStatus === "VERIFIED" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verificado
                </span>
              )}
            </div>
          </div>

          {haciendaMessage && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              {haciendaMessage}
            </div>
          )}
          {haciendaError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
              {haciendaError}
            </div>
          )}

          <form onSubmit={handleSaveHacienda} className="grid gap-6 lg:grid-cols-12">
            {/* Paso 1 y 2 */}
            <div className="space-y-5 lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  1. Ambiente de Emisión y Datos del Contribuyente
                </h2>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      code: "LOCAL_SIMULATION" as const,
                      title: "Facturación Interna",
                      desc: "Genera XML y tiquetes sin enviar a ATV.",
                    },
                    {
                      code: "SANDBOX" as const,
                      title: "Pruebas ATV",
                      desc: "Conecta con el servidor Sandbox de Hacienda.",
                    },
                    {
                      code: "PRODUCTION" as const,
                      title: "Producción CR",
                      desc: "Emisión fiscal oficial ante Hacienda v4.4.",
                    },
                  ].map((env) => {
                    const active = haciendaData.hacienda.environment === env.code;
                    return (
                      <button
                        key={env.code}
                        type="button"
                        onClick={() =>
                          setHaciendaData({
                            ...haciendaData,
                            hacienda: {
                              ...haciendaData.hacienda,
                              environment: env.code,
                            },
                          })
                        }
                        className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                          active
                            ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <p className="text-xs font-bold text-slate-900">{env.title}</p>
                        <p className="mt-1 text-[11px] text-slate-500">{env.desc}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Razón Social *
                    </label>
                    <input
                      type="text"
                      required
                      value={haciendaData.fiscal.legalName}
                      onChange={(e) =>
                        setHaciendaData({
                          ...haciendaData,
                          fiscal: { ...haciendaData.fiscal, legalName: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tipo Cédula
                      </label>
                      <select
                        value={haciendaData.fiscal.idType}
                        onChange={(e) =>
                          setHaciendaData({
                            ...haciendaData,
                            fiscal: { ...haciendaData.fiscal, idType: e.target.value },
                          })
                        }
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                      >
                        {ID_TYPES_CR.map((t) => (
                          <option key={t.code} value={t.code}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Cédula
                      </label>
                      <input
                        type="text"
                        value={haciendaData.fiscal.taxId}
                        onChange={(e) =>
                          setHaciendaData({
                            ...haciendaData,
                            fiscal: { ...haciendaData.fiscal, taxId: e.target.value },
                          })
                        }
                        placeholder="3101123456"
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Buscador de Actividad Económica CR */}
                <div className="relative">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Código de Actividad Económica (6 dígitos) *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={haciendaData.fiscal.economicActivity}
                      onChange={(e) =>
                        setHaciendaData({
                          ...haciendaData,
                          fiscal: {
                            ...haciendaData.fiscal,
                            economicActivity: e.target.value,
                          },
                        })
                      }
                      className="w-32 rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => setShowActivityList((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Buscar actividad CIIU CR</span>
                    </button>
                  </div>

                  {showActivityList && (
                    <div className="mt-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                      <input
                        type="text"
                        value={activityQuery}
                        onChange={(e) => setActivityQuery(e.target.value)}
                        placeholder="Filtrar por pulpería, ropa, calzado, 4711..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <div className="max-h-44 divide-y divide-slate-200 overflow-y-auto rounded-xl bg-white border border-slate-200">
                        {filteredActivities.map((act) => (
                          <button
                            key={act.code}
                            type="button"
                            onClick={() => {
                              setHaciendaData({
                                ...haciendaData,
                                fiscal: {
                                  ...haciendaData.fiscal,
                                  economicActivity: act.code,
                                },
                              });
                              setShowActivityList(false);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-emerald-50 cursor-pointer"
                          >
                            <span className="text-slate-800">{act.label}</span>
                            <span className="shrink-0 font-mono font-bold text-emerald-700">
                              {act.code}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Sucursal (3 dígitos)
                      </label>
                      {!canMultiBranch && <LockChip plan="Empresarial" />}
                    </div>
                    <input
                      type="text"
                      maxLength={3}
                      readOnly={!canMultiBranch}
                      onClick={() => {
                        if (!canMultiBranch) {
                          requestUpgrade("MULTI_BRANCH", "integraciones");
                        }
                      }}
                      value={haciendaData.fiscal.branchCode}
                      onChange={(e) => {
                        if (!canMultiBranch) {
                          requestUpgrade("MULTI_BRANCH", "integraciones");
                          return;
                        }
                        setHaciendaData({
                          ...haciendaData,
                          fiscal: { ...haciendaData.fiscal, branchCode: e.target.value },
                        });
                      }}
                      className={`w-full rounded-xl border px-3 py-2 font-mono text-sm ${
                        !canMultiBranch
                          ? "cursor-pointer border-indigo-200 bg-indigo-50/40 text-slate-600"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Terminal / Caja (5 dígitos)
                      </label>
                      {!canMultiBranch && <LockChip plan="Empresarial" />}
                    </div>
                    <input
                      type="text"
                      maxLength={5}
                      readOnly={!canMultiBranch}
                      onClick={() => {
                        if (!canMultiBranch) {
                          requestUpgrade("MULTI_BRANCH", "integraciones");
                        }
                      }}
                      value={haciendaData.fiscal.terminalCode}
                      onChange={(e) => {
                        if (!canMultiBranch) {
                          requestUpgrade("MULTI_BRANCH", "integraciones");
                          return;
                        }
                        setHaciendaData({
                          ...haciendaData,
                          fiscal: { ...haciendaData.fiscal, terminalCode: e.target.value },
                        });
                      }}
                      className={`w-full rounded-xl border px-3 py-2 font-mono text-sm ${
                        !canMultiBranch
                          ? "cursor-pointer border-indigo-200 bg-indigo-50/40 text-slate-600"
                          : "border-slate-300"
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Credenciales ATV */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    2. Credenciales API del Portal ATV / Tribu-CR
                  </h2>
                  {haciendaData.hacienda.hasAtvPassword && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                      Contraseña cifrada ✓
                    </span>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Usuario ATV
                    </label>
                    <input
                      type="text"
                      value={haciendaData.hacienda.atvUsername}
                      onChange={(e) =>
                        setHaciendaData({
                          ...haciendaData,
                          hacienda: {
                            ...haciendaData.hacienda,
                            atvUsername: e.target.value,
                          },
                        })
                      }
                      placeholder="cpf-01-...@stag.comprobanteselectronicos.go.cr"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Contraseña ATV
                    </label>
                    <input
                      type="password"
                      value={atvPasswordInput}
                      onChange={(e) => setAtvPasswordInput(e.target.value)}
                      placeholder={
                        haciendaData.hacienda.hasAtvPassword
                          ? "•••••••• (dejar vacío para conservar)"
                          : "Contraseña generada en ATV"
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Paso 3 y 4: Certificado .p12 + Diagnóstico */}
            <div className="space-y-5 lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    3. Llave Criptográfica (.p12) y PIN
                  </h2>
                  {haciendaData.hacienda.hasP12Pin && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                      PIN guardado ✓
                    </span>
                  )}
                </div>

                <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-4 text-center space-y-2.5">
                  <input
                    ref={p12InputRef}
                    type="file"
                    accept=".p12,.pfx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadP12(f);
                      e.target.value = "";
                    }}
                  />
                  <p className="text-xs font-bold text-slate-800">
                    {haciendaData.hacienda.hasP12
                      ? `Cargada: ${haciendaData.hacienda.p12FileName} (${haciendaData.hacienda.p12SizeBytes} bytes)`
                      : "Sube tu llave criptográfica .p12 descargada desde ATV"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Se almacena cifrada con AES-256-GCM y nunca vuelve a exponerse en pantalla.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={uploadingCert}
                      onClick={() => p12InputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {uploadingCert
                          ? "Cifrando..."
                          : haciendaData.hacienda.hasP12
                            ? "Reemplazar .p12"
                            : "Seleccionar archivo .p12"}
                      </span>
                    </button>
                    {haciendaData.hacienda.hasP12 && (
                      <button
                        type="button"
                        disabled={uploadingCert}
                        onClick={handleDeleteP12}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Quitar</span>
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    PIN de 4 dígitos de la llave
                  </label>
                  <input
                    type="password"
                    maxLength={4}
                    inputMode="numeric"
                    value={p12PinInput}
                    onChange={(e) => setP12PinInput(e.target.value)}
                    placeholder={
                      haciendaData.hacienda.hasP12Pin
                        ? "•••• (dejar vacío para conservar)"
                        : "Ej: 1234"
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              {/* Guardar y Probar */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  4. Guardar y Validar Conexión
                </h2>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    disabled={savingHacienda}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {savingHacienda && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Guardar Configuración</span>
                  </button>

                  <button
                    type="button"
                    disabled={testingHacienda}
                    onClick={handleTestHacienda}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                  >
                    {testingHacienda ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Activity className="h-3.5 w-3.5 text-sky-600" />
                    )}
                    <span>Probar Conexión</span>
                  </button>
                </div>

                {haciendaChecks.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    {haciendaChecks.map((chk) => (
                      <div
                        key={chk.id}
                        className={`flex items-start gap-2 rounded-xl p-2.5 text-xs ${
                          chk.ok
                            ? "bg-emerald-50 text-emerald-900"
                            : "bg-red-50 text-red-900"
                        }`}
                      >
                        {chk.ok ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        )}
                        <div>
                          <p className="font-bold">{chk.label}</p>
                          <p className="text-[11px] opacity-90">{chk.detail}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </form>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Card 1: SINPE Móvil */}
          {sinpeGateway && (
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-xl bg-sky-50 p-2 text-sky-600">
                      <Smartphone className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">SINPE Móvil CR</h2>
                      <p className="text-[11px] text-slate-500">
                        Se muestra en caja y Vista Cliente
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sinpeGateway.isEnabled}
                      onChange={(e) =>
                        updateGatewayField("SINPE", { isEnabled: e.target.checked })
                      }
                      className="rounded text-emerald-600"
                    />
                    <span>Activo</span>
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Número SINPE Móvil (8 dígitos) *
                  </label>
                  <input
                    type="text"
                    value={sinpeGateway.publicKey}
                    onChange={(e) =>
                      updateGatewayField("SINPE", { publicKey: e.target.value })
                    }
                    placeholder="8888-1234"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre del titular / comercio *
                  </label>
                  <input
                    type="text"
                    value={sinpeGateway.apiUser}
                    onChange={(e) =>
                      updateGatewayField("SINPE", { apiUser: e.target.value })
                    }
                    placeholder="Pulpería La Esquina S.R.L."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Banco
                    </label>
                    <input
                      type="text"
                      value={sinpeGateway.extraMeta.bankName || ""}
                      onChange={(e) =>
                        updateGatewayField("SINPE", {
                          extraMeta: {
                            ...sinpeGateway.extraMeta,
                            bankName: e.target.value,
                          },
                        })
                      }
                      placeholder="BN / BCR / BAC"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Cuenta IBAN (opc.)
                    </label>
                    <input
                      type="text"
                      value={sinpeGateway.extraMeta.iban || ""}
                      onChange={(e) =>
                        updateGatewayField("SINPE", {
                          extraMeta: {
                            ...sinpeGateway.extraMeta,
                            iban: e.target.value,
                          },
                        })
                      }
                      placeholder="CR..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-3">
                {gatewayFeedback.SINPE && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      gatewayFeedback.SINPE.status === "ok"
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {gatewayFeedback.SINPE.message}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingProvider === "SINPE"}
                    onClick={() => handleSaveGateway(sinpeGateway)}
                    className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    {savingProvider === "SINPE" ? "Guardando..." : "Guardar"}
                  </button>
                  <button
                    type="button"
                    disabled={testingProvider === "SINPE"}
                    onClick={() => handleTestGateway("SINPE")}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Validar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Card 2: Tilopay */}
          {tilopayGateway && (
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm font-bold text-slate-900">
                        Tilopay (Costa Rica)
                      </h2>
                      {!canPaymentGateways && <LockChip plan="Pro" />}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Links de pago, tarjetas y suscripciones
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tilopayGateway.isEnabled}
                      onChange={(e) => {
                        if (!canPaymentGateways) {
                          requestUpgrade("PAYMENT_GATEWAYS", "integraciones");
                          return;
                        }
                        updateGatewayField("TILOPAY", { isEnabled: e.target.checked });
                      }}
                      className="rounded text-emerald-600"
                    />
                    <span>Activo</span>
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Ambiente
                  </label>
                  <select
                    value={tilopayGateway.environment}
                    onChange={(e) =>
                      updateGatewayField("TILOPAY", {
                        environment: e.target.value as "SANDBOX" | "PRODUCTION",
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="SANDBOX">Pruebas (Sandbox)</option>
                    <option value="PRODUCTION">Producción</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    API Key
                  </label>
                  <input
                    type="text"
                    value={tilopayGateway.publicKey}
                    onChange={(e) =>
                      updateGatewayField("TILOPAY", { publicKey: e.target.value })
                    }
                    placeholder="Key de comercio Tilopay"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Usuario API
                  </label>
                  <input
                    type="text"
                    value={tilopayGateway.apiUser}
                    onChange={(e) =>
                      updateGatewayField("TILOPAY", { apiUser: e.target.value })
                    }
                    placeholder="Usuario API Tilopay"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Contraseña API
                    </label>
                    {tilopayGateway.hasSecretKey && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        Cifrada ✓
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={secretInputs.TILOPAY?.secretKey || ""}
                    onChange={(e) =>
                      setSecretInputs((prev) => ({
                        ...prev,
                        TILOPAY: { ...prev.TILOPAY, secretKey: e.target.value },
                      }))
                    }
                    placeholder={
                      tilopayGateway.hasSecretKey
                        ? "•••••••• (dejar vacío para conservar)"
                        : "Contraseña API Tilopay"
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="rounded-xl bg-slate-50 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">URL de Webhook</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyWebhook("TILOPAY", tilopayGateway.webhookUrl)
                      }
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 cursor-pointer"
                    >
                      {copiedWebhook === "TILOPAY" ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedWebhook === "TILOPAY" ? "Copiado" : "Copiar"}</span>
                    </button>
                  </div>
                  <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                    {tilopayGateway.webhookUrl}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-3">
                {gatewayFeedback.TILOPAY && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      gatewayFeedback.TILOPAY.status === "ok"
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {gatewayFeedback.TILOPAY.message}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingProvider === "TILOPAY"}
                    onClick={() => handleSaveGateway(tilopayGateway)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                      canPaymentGateways
                        ? "bg-slate-900 text-white hover:bg-slate-800"
                        : "border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    <span>
                      {savingProvider === "TILOPAY" ? "Guardando..." : "Guardar"}
                    </span>
                    {!canPaymentGateways && <LockChip plan="Pro" />}
                  </button>
                  <button
                    type="button"
                    disabled={testingProvider === "TILOPAY"}
                    onClick={() => handleTestGateway("TILOPAY")}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Verificar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Card 3: OnvoPay */}
          {onvoGateway && (
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm font-bold text-slate-900">
                        OnvoPay (Tarjetas y Credix)
                      </h2>
                      {!canPaymentGateways && <LockChip plan="Pro" />}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Cobros con tarjeta y financiamiento local
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onvoGateway.isEnabled}
                      onChange={(e) => {
                        if (!canPaymentGateways) {
                          requestUpgrade("PAYMENT_GATEWAYS", "integraciones");
                          return;
                        }
                        updateGatewayField("ONVOPAY", { isEnabled: e.target.checked });
                      }}
                      className="rounded text-emerald-600"
                    />
                    <span>Activo</span>
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Ambiente
                  </label>
                  <select
                    value={onvoGateway.environment}
                    onChange={(e) =>
                      updateGatewayField("ONVOPAY", {
                        environment: e.target.value as "SANDBOX" | "PRODUCTION",
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="SANDBOX">Pruebas (Sandbox)</option>
                    <option value="PRODUCTION">Producción</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Llave Pública (Public Key)
                  </label>
                  <input
                    type="text"
                    value={onvoGateway.publicKey}
                    onChange={(e) =>
                      updateGatewayField("ONVOPAY", { publicKey: e.target.value })
                    }
                    placeholder="onvo_test_publishable_key_..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Llave Secreta (Secret Key)
                    </label>
                    {onvoGateway.hasSecretKey && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        Cifrada ✓
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={secretInputs.ONVOPAY?.secretKey || ""}
                    onChange={(e) =>
                      setSecretInputs((prev) => ({
                        ...prev,
                        ONVOPAY: { ...prev.ONVOPAY, secretKey: e.target.value },
                      }))
                    }
                    placeholder={
                      onvoGateway.hasSecretKey
                        ? "•••••••• (dejar vacío para conservar)"
                        : "onvo_test_secret_key_..."
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Secreto de Webhook (opcional)
                    </label>
                    {onvoGateway.hasWebhookSecret && (
                      <span className="text-[10px] font-bold text-emerald-700">
                        Cifrado ✓
                      </span>
                    )}
                  </div>
                  <input
                    type="password"
                    value={secretInputs.ONVOPAY?.webhookSecret || ""}
                    onChange={(e) =>
                      setSecretInputs((prev) => ({
                        ...prev,
                        ONVOPAY: { ...prev.ONVOPAY, webhookSecret: e.target.value },
                      }))
                    }
                    placeholder={
                      onvoGateway.hasWebhookSecret
                        ? "•••••••• (dejar vacío para conservar)"
                        : "whsec_..."
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="rounded-xl bg-slate-50 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-600">URL de Webhook</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyWebhook("ONVOPAY", onvoGateway.webhookUrl)
                      }
                      className="inline-flex items-center gap-1 font-bold text-emerald-700 cursor-pointer"
                    >
                      {copiedWebhook === "ONVOPAY" ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedWebhook === "ONVOPAY" ? "Copiado" : "Copiar"}</span>
                    </button>
                  </div>
                  <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                    {onvoGateway.webhookUrl}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-slate-100 pt-3">
                {gatewayFeedback.ONVOPAY && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      gatewayFeedback.ONVOPAY.status === "ok"
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-red-50 text-red-700"
                    }`}
                  >
                    {gatewayFeedback.ONVOPAY.message}
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingProvider === "ONVOPAY"}
                    onClick={() => handleSaveGateway(onvoGateway)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                      canPaymentGateways
                        ? "bg-slate-900 text-white hover:bg-slate-800"
                        : "border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    <span>
                      {savingProvider === "ONVOPAY" ? "Guardando..." : "Guardar"}
                    </span>
                    {!canPaymentGateways && <LockChip plan="Pro" />}
                  </button>
                  <button
                    type="button"
                    disabled={testingProvider === "ONVOPAY"}
                    onClick={() => handleTestGateway("ONVOPAY")}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Verificar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

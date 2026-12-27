"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Loader2,
  ArrowLeft,
  ArrowRight,
  Check,
  Store,
  ShoppingBasket,
  Shirt,
  Briefcase,
  Sparkles,
  Receipt,
  Monitor,
  Smartphone,
} from "lucide-react";
import { SAAS_PLANS } from "@/lib/constants";
import { PLATFORM_BRAND, STORE_COLOR_PRESETS, getStoreInitials } from "@/lib/brand";
import { formatCRC } from "@/lib/format";
import { StoreBadge } from "@/components/StoreBadge";
import { LogoUploader } from "@/components/LogoUploader";
import { GoogleAuthButton } from "@/components/GoogleAuthButton";
import { getGoogleErrorMessage } from "@/lib/google-oauth";

type BusinessTypeCode = "PULPERIA" | "ABARROTES" | "ROPA" | "GENERAL";

const BUSINESS_CARDS: Array<{
  code: BusinessTypeCode;
  title: string;
  subtitle: string;
  icon: typeof Store;
  samples: Array<{ name: string; price: number; tag: string }>;
}> = [
  {
    code: "PULPERIA",
    title: "Pulpería / Minisúper",
    subtitle: "Canasta 1%, granel (kg) y cobro rápido",
    icon: Store,
    samples: [
      { name: "Arroz Blanco 1.8kg", price: 2100, tag: "IVA 1%" },
      { name: "Queso Fresco (kg)", price: 4600, tag: "Granel" },
      { name: "Refresco 600ml", price: 950, tag: "IVA 13%" },
    ],
  },
  {
    code: "ABARROTES",
    title: "Tienda de Abarrotes",
    subtitle: "Escáner de barras, lácteos y bebidas",
    icon: ShoppingBasket,
    samples: [
      { name: "Café Molido 500g", price: 3200, tag: "IVA 1%" },
      { name: "Leche 1L", price: 1050, tag: "IVA 1%" },
      { name: "Refresco 600ml", price: 950, tag: "IVA 13%" },
    ],
  },
  {
    code: "ROPA",
    title: "Tienda de Ropa / Boutique",
    subtitle: "Variantes por talla, color y cambios",
    icon: Shirt,
    samples: [
      { name: "Camiseta Algodón", price: 12000, tag: "S · M · L" },
      { name: "Jeans Slim Fit", price: 24500, tag: "Talla 30/32" },
      { name: "Gorra Casual", price: 8500, tag: "IVA 13%" },
    ],
  },
  {
    code: "GENERAL",
    title: "Comercio General",
    subtitle: "Catálogo flexible y multi-tarifa IVA",
    icon: Briefcase,
    samples: [
      { name: "Artículo Estándar", price: 5000, tag: "IVA 13%" },
      { name: "Canasta Básica", price: 1500, tag: "IVA 1%" },
      { name: "Venta por Peso", price: 3000, tag: "kg" },
    ],
  },
];

function RegistroWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPlan = searchParams.get("plan") || "EMPRENDEDOR";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [previewTab, setPreviewTab] = useState<"pos" | "receipt">("pos");

  // Paso 1: Giro y plan
  const [businessType, setBusinessType] = useState<BusinessTypeCode>("PULPERIA");
  const [planCode, setPlanCode] = useState<"EMPRENDEDOR" | "PROFESIONAL" | "EMPRESARIAL">(
    ["EMPRENDEDOR", "PROFESIONAL", "EMPRESARIAL"].includes(initialPlan)
      ? (initialPlan as "EMPRENDEDOR" | "PROFESIONAL" | "EMPRESARIAL")
      : "EMPRENDEDOR"
  );
  const [billingCycle, setBillingCycle] = useState<"MONTHLY" | "ANNUAL">("MONTHLY");
  const [seedStarterCatalog, setSeedStarterCatalog] = useState(true);

  // Paso 2: Logo e identidad
  const [businessName, setBusinessName] = useState("");
  const [brandColor, setBrandColor] = useState("#059669");
  const [logoInitials, setLogoInitials] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [sinpePhone, setSinpePhone] = useState("");
  const [taxId, setTaxId] = useState("");

  // Paso 3: Cuenta y apertura
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [openInitialRegister, setOpenInitialRegister] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [googlePending, setGooglePending] = useState<{
    email: string;
    name: string;
    picture: string;
  } | null>(null);

  const googleErrorParam = searchParams.get("googleError");
  const googleErrorMsg = getGoogleErrorMessage(googleErrorParam);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/google/pending")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.pending?.email) {
          setGooglePending(data.pending);
          setEmail(data.pending.email);
          setOwnerName((prev) => prev || data.pending.name || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleClearGoogle() {
    await fetch("/api/auth/google/pending", { method: "DELETE" }).catch(() => {});
    setGooglePending(null);
    setEmail("");
    setPassword("");
  }

  const activeBiz =
    BUSINESS_CARDS.find((b) => b.code === businessType) ?? BUSINESS_CARDS[0];
  const activePlan =
    SAAS_PLANS.find((p) => p.code === planCode) ?? SAAS_PLANS[0];
  const displayStoreName = businessName.trim() || "Mi Comercio CR";
  const displayInitials = getStoreInitials(displayStoreName, logoInitials);

  function goToStep(next: 1 | 2 | 3) {
    setError("");
    if (next === 3 && businessName.trim().length < 2) {
      setError("Escribe el nombre comercial de tu negocio para continuar.");
      return;
    }
    setStep(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (businessName.trim().length < 2) {
      setError("Ingresa el nombre comercial del negocio.");
      setStep(2);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: businessName.trim(),
          businessType,
          taxId: taxId.trim(),
          sinpePhone: sinpePhone.trim(),
          brandColor,
          logoInitials: logoInitials.trim(),
          logoUrl,
          ownerName: ownerName.trim(),
          email: googlePending ? googlePending.email : email.trim(),
          password: googlePending ? "" : password,
          useGoogle: Boolean(googlePending),
          planCode,
          billingCycle,
          seedStarterCatalog,
          openInitialRegister,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo crear tu comercio.");
        setLoading(false);
        return;
      }
      router.push(data.redirectTo || "/app/dashboard?bienvenida=1");
      router.refresh();
    } catch {
      setError("Error de conexión al crear el comercio.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Volver a {PLATFORM_BRAND.name}</span>
        </Link>

        <p className="text-xs text-slate-600">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-bold text-emerald-700 hover:underline">
            Inicia sesión aquí
          </Link>
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Columna Izquierda: Wizard interactivo 3 pasos */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              <span>Configuración automática en 3 pasos · 14 días gratis</span>
            </div>
            <h1 className="mt-2.5 text-2xl font-extrabold text-slate-900">
              Activa tu tienda en {PLATFORM_BRAND.name}
            </h1>

            {googlePending ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
                <div className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Cuenta de Google (Gmail) verificada:{" "}
                    <strong>{googlePending.email}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleClearGoogle()}
                  className="font-bold text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                >
                  Cambiar cuenta
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <GoogleAuthButton
                  mode="register"
                  plan={planCode}
                  label="Registrarse rápido con Google (Gmail)"
                />
                {googleErrorMsg && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {googleErrorMsg}
                  </p>
                )}
              </div>
            )}

            {/* Indicador de pasos */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { num: 1, label: "1. Giro y plan" },
                { num: 2, label: "2. Logo y marca" },
                { num: 3, label: "3. Tu usuario" },
              ].map((item) => {
                const active = step === item.num;
                const done = step > item.num;
                return (
                  <button
                    key={item.num}
                    type="button"
                    onClick={() => {
                      if (item.num < step) setStep(item.num as 1 | 2 | 3);
                    }}
                    className={`rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
                      active
                        ? "bg-slate-900 text-white"
                        : done
                          ? "bg-emerald-50 text-emerald-800 cursor-pointer"
                          : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Elige el tipo de negocio (1 clic)
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {BUSINESS_CARDS.map((card) => {
                      const Icon = card.icon;
                      const selected = businessType === card.code;
                      return (
                        <button
                          key={card.code}
                          type="button"
                          onClick={() => setBusinessType(card.code)}
                          className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                            selected
                              ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <div
                            className={`rounded-xl p-2 ${
                              selected
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900">{card.title}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {card.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Selecciona tu plan
                    </label>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setBillingCycle("MONTHLY")}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          billingCycle === "MONTHLY" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                        }`}
                      >
                        Mensual
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle("ANNUAL")}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          billingCycle === "ANNUAL" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-500"
                        }`}
                      >
                        Anual (2 meses gratis)
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-3">
                    {SAAS_PLANS.map((plan) => {
                      const selected = planCode === plan.code;
                      const price =
                        billingCycle === "ANNUAL"
                          ? plan.annualPriceCrc
                          : plan.monthlyPriceCrc;
                      return (
                        <button
                          key={plan.code}
                          type="button"
                          onClick={() => setPlanCode(plan.code)}
                          className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                            selected
                              ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-500/20"
                              : "border-slate-200 hover:border-slate-300"
                          }`}
                        >
                          <p className="text-xs font-bold text-slate-900">{plan.name}</p>
                          <p className="mt-1 text-sm font-extrabold text-emerald-700">
                            {formatCRC(price)}
                            <span className="text-[10px] font-normal text-slate-500">
                              /{billingCycle === "ANNUAL" ? "año" : "mes"}
                            </span>
                          </p>
                          <p className="mt-1 text-[10px] text-slate-500">
                            {plan.maxUsers} usuarios · {plan.maxRegisters}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={seedStarterCatalog}
                    onChange={(e) => setSeedStarterCatalog(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600"
                  />
                  <span>
                    <strong className="text-slate-900">
                      Precargar productos iniciales de ejemplo según mi giro
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      Te permite probar la caja en 1 clic al entrar; puedes editarlos o borrarlos luego.
                    </span>
                  </span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <span>Continuar a Logo y Marca</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre comercial de tu tienda *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Ej: Pulpería La Amistad / Boutique Brisa"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Logotipo de tu empresa
                  </label>
                  <LogoUploader
                    storeName={displayStoreName}
                    brandColor={brandColor}
                    logoInitials={logoInitials}
                    logoUrl={logoUrl}
                    onChangeLogoUrl={setLogoUrl}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Color principal
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {STORE_COLOR_PRESETS.map((preset) => {
                        const selected =
                          brandColor.toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            key={preset.hex}
                            type="button"
                            title={preset.name}
                            onClick={() => setBrandColor(preset.hex)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg transition cursor-pointer ${
                              selected
                                ? "ring-2 ring-slate-900 ring-offset-2"
                                : "opacity-85 hover:opacity-100"
                            }`}
                            style={{ backgroundColor: preset.hex }}
                          >
                            {selected && <Check className="h-4 w-4 text-white" />}
                          </button>
                        );
                      })}
                      <input
                        type="color"
                        value={brandColor}
                        onChange={(e) => setBrandColor(e.target.value)}
                        title="Color personalizado"
                        className="h-8 w-9 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Iniciales del comercio (si no subes logo)
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={logoInitials}
                      onChange={(e) => setLogoInitials(e.target.value.toUpperCase())}
                      placeholder={displayInitials}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-bold uppercase"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Teléfono SINPE Móvil (opcional)
                    </label>
                    <input
                      type="text"
                      value={sinpePhone}
                      onChange={(e) => setSinpePhone(e.target.value)}
                      placeholder="8888-0000"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Cédula física o jurídica (opcional)
                    </label>
                    <input
                      type="text"
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                      placeholder="Puedes completarla luego en Ajustes"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    ← Atrás
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <span>Continuar a Tu Usuario</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900">
                  Configurando <strong>{displayStoreName}</strong> ({activeBiz.title}) ·{" "}
                  <strong>{activePlan.name}</strong> (14 días de prueba gratis).
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Tu nombre completo (Administrador) *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="María Fernanda Mora"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                {googlePending ? (
                  <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                    <label className="block text-xs font-semibold text-emerald-900">
                      Correo Gmail verificado por Google
                    </label>
                    <input
                      type="email"
                      readOnly
                      value={googlePending.email}
                      className="w-full rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
                    />
                    <p className="text-[11px] text-emerald-800">
                      No necesitas crear contraseña: tu acceso quedará protegido directamente con tu cuenta de Google (Gmail).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <GoogleAuthButton
                      mode="register"
                      plan={planCode}
                      label="Continuar con Google (Gmail)"
                    />
                    <div className="flex items-center gap-3">
                      <div className="h-px flex-1 bg-slate-200" />
                      <span className="text-[11px] font-medium text-slate-400">
                        o crea una contraseña manual
                      </span>
                      <div className="h-px flex-1 bg-slate-200" />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Correo electrónico *
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="dueno@minegocio.cr"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Contraseña (mín. 6 caracteres) *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <label className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={openInitialRegister}
                    onChange={(e) => setOpenInitialRegister(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600"
                  />
                  <span>
                    <strong className="text-slate-900">
                      Abrir mi primera caja automáticamente al entrar
                    </strong>
                    <span className="block text-[11px] text-slate-500">
                      Así podrás ir directo al punto de venta y probar tu primera venta sin pasos extra.
                    </span>
                  </span>
                </label>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    ← Atrás
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Crear y abrir mi negocio →</span>
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}
          </form>
        </div>

        {/* Columna Derecha: Vista Previa Interactiva en Vivo */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 rounded-3xl border border-slate-200 bg-slate-900 p-5 text-white shadow-xl">
            <div className="mb-4 flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Vista previa en vivo
              </span>
              <div className="inline-flex rounded-xl bg-slate-800 p-1 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPreviewTab("pos")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 cursor-pointer ${
                    previewTab === "pos" ? "bg-emerald-600 text-white" : "text-slate-300"
                  }`}
                >
                  <Monitor className="h-3 w-3" />
                  <span>Tu Panel POS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab("receipt")}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 cursor-pointer ${
                    previewTab === "receipt" ? "bg-emerald-600 text-white" : "text-slate-300"
                  }`}
                >
                  <Receipt className="h-3 w-3" />
                  <span>Tiquete Cliente</span>
                </button>
              </div>
            </div>

            {previewTab === "pos" ? (
              <div className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-50 text-slate-900">
                <div
                  className="flex items-center justify-between px-4 py-3 text-white"
                  style={{ backgroundColor: brandColor }}
                >
                  <div className="flex items-center gap-2.5">
                    <StoreBadge
                      name={displayStoreName}
                      brandColor={brandColor}
                      logoInitials={logoInitials}
                      logoUrl={logoUrl}
                      size="sm"
                    />
                    <div>
                      <p className="text-xs font-extrabold leading-tight">
                        {displayStoreName}
                      </p>
                      <p className="text-[10px] text-white/80">{activeBiz.title}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold">
                    Caja Abierta
                  </span>
                </div>

                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    {activeBiz.samples.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-xl border border-slate-200 bg-white p-2.5"
                      >
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
                          {item.tag}
                        </span>
                        <p className="mt-1.5 line-clamp-2 text-[11px] font-bold text-slate-900">
                          {item.name}
                        </p>
                        <p className="mt-1 text-xs font-extrabold text-emerald-700">
                          {formatCRC(item.price)}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-white p-3 border border-slate-200 text-xs">
                    <span className="text-slate-500">Cobro sugerido</span>
                    <span className="font-bold text-slate-900">
                      Efectivo · SINPE{sinpePhone ? ` (${sinpePhone})` : ""} · Tarjeta
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl bg-white text-slate-900 shadow-inner">
                <div className="h-2.5 w-full" style={{ backgroundColor: brandColor }} />
                <div className="p-5 space-y-3">
                  <div className="flex items-center gap-3 border-b border-dashed border-slate-200 pb-3">
                    <StoreBadge
                      name={displayStoreName}
                      brandColor={brandColor}
                      logoInitials={logoInitials}
                      logoUrl={logoUrl}
                      size="md"
                    />
                    <div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {displayStoreName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {taxId ? `Cédula: ${taxId}` : "Comprobante Electrónico v4.4"}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {activeBiz.samples.slice(0, 2).map((s) => (
                      <div key={s.name} className="flex justify-between">
                        <span className="text-slate-700">1 × {s.name}</span>
                        <span className="font-bold">{formatCRC(s.price)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
                    <span className="text-xs font-bold text-slate-700">TOTAL</span>
                    <span
                      className="text-xl font-extrabold"
                      style={{ color: brandColor }}
                    >
                      {formatCRC(
                        activeBiz.samples[0].price + activeBiz.samples[1].price
                      )}
                    </span>
                  </div>

                  {sinpePhone && (
                    <div className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-900">
                      <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                      <span>SINPE Móvil: {sinpePhone}</span>
                    </div>
                  )}

                  <p className="text-center text-[10px] text-slate-400">
                    Comprobante digital listo para enviar por WhatsApp
                  </p>
                </div>
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-slate-400">
              Todo es personalizable en cualquier momento desde Configuración.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RegistroPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:py-10">
      <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Cargando asistente...</div>}>
        <RegistroWizard />
      </Suspense>
    </div>
  );
}

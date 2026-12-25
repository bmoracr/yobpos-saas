import Link from "next/link";
import {
  Check,
  FileCheck2,
  Smartphone,
  Scale,
  Landmark,
  ArrowRight,
  ShieldCheck,
  Palette,
  MessageCircle,
  BarChart3,
} from "lucide-react";
import { DemoModalButton } from "@/components/DemoLoginButtons";
import { PLATFORM_BRAND } from "@/lib/brand";
import { SAAS_PLANS } from "@/lib/constants";
import { formatCRC } from "@/lib/format";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-xs font-extrabold text-emerald-400">
              {PLATFORM_BRAND.shortCode}
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                {PLATFORM_BRAND.name}
              </span>
              <span className="ml-2 hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 sm:inline-block">
                Costa Rica v4.4
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-semibold text-slate-600 md:flex">
            <a href="#experiencias" className="hover:text-slate-900">
              Experiencias
            </a>
            <a href="#funciones" className="hover:text-slate-900">
              Funciones
            </a>
            <a href="#planes" className="hover:text-slate-900">
              Planes
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/registro"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
            >
              Empezar gratis
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="border-b border-slate-100 bg-gradient-to-b from-slate-50 via-white to-white py-16 sm:py-24">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Diseñado para pulperías, abarrotes y tiendas de ropa en Costa Rica</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Tu negocio vende más rápido y cumple con{" "}
            <span className="text-emerald-600">Hacienda v4.4</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg">
            <strong>{PLATFORM_BRAND.name}</strong> une caja rápida, códigos{" "}
            <strong>CABYS</strong>, cobro con <strong>SINPE Móvil</strong>, fiado/apartados,
            recepción XML de proveedores y comprobantes digitales para que tú, tus cajeros y
            tu contador trabajen sin fricción.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-slate-700">
            <span className="rounded-full bg-slate-100 px-3 py-1">₡0 instalación</span>
            <span className="rounded-full bg-slate-100 px-3 py-1">Comprobantes ilimitados</span>
            <span className="rounded-full bg-slate-100 px-3 py-1">SINPE Móvil mensual o anual</span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-800">1 Acceso Contador gratis</span>
          </div>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/registro"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-7 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/20 transition hover:bg-emerald-700"
            >
              <span>Comenzar 14 días gratis</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <DemoModalButton />
          </div>

          <p className="mt-4 text-xs text-slate-500">
            Autogestión inmediata · Sin esperar instalaciones ni llamadas de soporte
          </p>
        </div>
      </section>

      {/* Empieza en 3 clics */}
      <section id="como-empezar" className="border-b border-slate-100 bg-emerald-600 py-8 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Alta 100% automática
              </p>
              <h2 className="mt-1 text-xl font-extrabold">
                Empieza en 3 clics, sin esperar soporte
              </h2>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 lg:flex-1 lg:max-w-3xl">
              <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                <p className="text-xs font-extrabold">1. Elige tu giro y plan</p>
                <p className="mt-0.5 text-[11px] text-emerald-50">
                  Pulpería, abarrotes o ropa con catálogo inicial listo.
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                <p className="text-xs font-extrabold">2. Sube tu logo y color</p>
                <p className="mt-0.5 text-[11px] text-emerald-50">
                  Vista previa en vivo de tu caja y tiquete de compra.
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 p-3.5 backdrop-blur-xs">
                <p className="text-xs font-extrabold">3. Entra y cobra hoy</p>
                <p className="mt-0.5 text-[11px] text-emerald-50">
                  Tu panel y primera caja quedan abiertos al instante.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Experiencias */}
      <section id="experiencias" className="border-b border-slate-100 bg-white py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-600">
              Una plataforma, tres experiencias cuidadas
            </span>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
              Pensado para quien dirige, quien cobra y quien compra
            </h2>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
              <div className="mb-3 inline-flex rounded-xl bg-slate-900 p-2.5 text-white">
                <BarChart3 className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                1. Control total del dueño
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Supervisa ventas del día, métodos de pago, permisos de cajeros, alertas de
                stock mínimo y arqueos de caja sin estar físicamente en el local.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
              <div className="mb-3 inline-flex rounded-xl bg-emerald-600 p-2.5 text-white">
                <Palette className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                2. Identidad propia para cada comercio
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Cada negocio personaliza su color de marca, logotipo o iniciales, número
                SINPE Móvil y mensajes en el tiquete para proyectar una imagen profesional.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
              <div className="mb-3 inline-flex rounded-xl bg-sky-600 p-2.5 text-white">
                <MessageCircle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                3. Mejor experiencia para tus clientes
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Pantalla de cobro clara con vuelto exacto y SINPE a la vista, más envío del
                comprobante digital por WhatsApp en un clic.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="funciones" className="py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Herramientas hechas para el mostrador costarricense
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Cobra con lector de código de barras o pantalla táctil desde cualquier navegador.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 inline-flex rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Hacienda v4.4 + CABYS</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Tiquete Electrónico, Factura Electrónica y Notas de Crédito XML v4.4 con
                catálogo CABYS e IVA 1% canasta básica y 13%.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 inline-flex rounded-xl bg-sky-50 p-2.5 text-sky-600">
                <Smartphone className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">SINPE Móvil y Dólares</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Acepta pagos mixtos entre Efectivo (₡/$ con vuelto automático), SINPE Móvil
                código 06, Tarjeta y Transferencia.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 inline-flex rounded-xl bg-amber-50 p-2.5 text-amber-600">
                <Scale className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Granel y Tallas/Colores</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Vende queso o verduras por kilogramo en pulperías, o controla camisas, jeans
                y calzado por talla y color con SKU propio.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 inline-flex rounded-xl bg-violet-50 p-2.5 text-violet-600">
                <Landmark className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Corte de Caja en Segundos</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Apertura con fondo inicial, entradas y salidas de efectivo, arqueo contra el
                contado y resumen por método de pago.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="planes" className="border-t border-slate-100 bg-slate-50 py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-10 text-center">
            <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
              Planes mensuales claros en colones
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Paga con tarjeta vía <strong>Tilopay</strong> u <strong>OnvoPay</strong>, o por{" "}
              <strong>SINPE Móvil mensual o anual</strong> sin ataduras.{" "}
              <strong>₡0 instalación · Comprobantes ilimitados · Contador gratis.</strong>
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {SAAS_PLANS.map((plan) => (
              <div
                key={plan.code}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-6 ${
                  plan.highlight
                    ? "border-emerald-500 ring-2 ring-emerald-500/20 shadow-lg"
                    : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        Más popular
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{plan.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold text-slate-900">
                      {formatCRC(plan.monthlyPriceCrc)}
                    </span>
                    <span className="text-sm text-slate-500">/mes</span>
                  </div>
                  <p className="mt-1 text-xs text-emerald-700">
                    Anual: {formatCRC(plan.annualPriceCrc)} (2 meses gratis)
                  </p>

                  <ul className="mt-6 space-y-2.5">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-sm text-slate-700">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/registro?plan=${plan.code}`}
                  className={`mt-6 block rounded-xl px-4 py-2.5 text-center text-sm font-semibold transition ${
                    plan.highlight
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  Comenzar 14 días gratis
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        © 2026 {PLATFORM_BRAND.name} · Costa Rica · Facturación Electrónica v4.4 · CABYS · SINPE Móvil
      </footer>
    </div>
  );
}

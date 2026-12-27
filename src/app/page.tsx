import Link from "next/link";
import { Plus_Jakarta_Sans, Instrument_Serif } from "next/font/google";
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
  Sparkles,
  Users,
  Wallet,
  Receipt,
  CreditCard,
  Store,
  Lock,
  Layers,
  CheckCircle2,
  Clock,
  Mail,
} from "lucide-react";
import { DemoModalButton } from "@/components/DemoLoginButtons";
import { YobLogo, YobLogoMark } from "@/components/YobLogo";
import { PLATFORM_BRAND } from "@/lib/brand";
import { SAAS_PLANS } from "@/lib/constants";
import { formatCRC } from "@/lib/format";

const landingSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-landing-sans",
  display: "swap",
});

const landingSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-editorial",
  display: "swap",
});

const PILLARS = [
  {
    number: "01",
    eyebrow: "FACTURACIÓN CR",
    title: "Hacienda v4.4 + CABYS",
    description:
      "Tiquete Electrónico, Factura Electrónica y Notas de Crédito XML v4.4 con catálogo CABYS, IVA 1% canasta básica y 13% automático.",
    icon: FileCheck2,
    accent: "text-fuchsia-300 border-fuchsia-400/30 bg-fuchsia-500/10",
  },
  {
    number: "02",
    eyebrow: "CONTROL Y AUDITORÍA",
    title: "Cajas Independientes y Cortes",
    description:
      "Cada cajero opera su propia sesión financiera. Supervisores y administradores abren cajas y auditan cortes cerrados sin mezclar saldos.",
    icon: Landmark,
    accent: "text-violet-300 border-violet-400/30 bg-violet-500/10",
  },
  {
    number: "03",
    eyebrow: "CUENTAS POR COBRAR",
    title: "Clientes, Fiado e Inventario",
    description:
      "Límites de crédito, suspensión de saldo, estado de cuenta y abonos o cancelaciones desde caja, descontando inventario con trazabilidad Kardex.",
    icon: Wallet,
    accent: "text-amber-300 border-amber-400/30 bg-amber-500/10",
  },
  {
    number: "04",
    eyebrow: "MOSTRADOR ÁGIL",
    title: "SINPE Móvil, Granel y Tallas",
    description:
      "Pagos mixtos en Efectivo (₡/$ con vuelto exacto), SINPE código 06 y Tarjeta. Vende por kilo/gramo o controla tallas y colores por SKU.",
    icon: Smartphone,
    accent: "text-sky-300 border-sky-400/30 bg-sky-500/10",
  },
];

const EXPERIENCES = [
  {
    number: "01",
    title: "Control total del dueño y supervisor",
    description:
      "Supervisa ventas del día, cajas abiertas por usuario, cortes históricos, alertas de stock mínimo y auditoría antifraude sin estar en el local.",
    tags: ["Cajas independientes", "Cortes cerrados", "Auditoría"],
    icon: BarChart3,
    gradient: "from-[#1e0d3a] via-[#130826] to-[#2e1050]",
  },
  {
    number: "02",
    title: "Identidad propia para cada comercio",
    description:
      "Personaliza tu color de marca, logotipo o iniciales, número SINPE Móvil y mensajes en el tiquete para proyectar una imagen inolvidable.",
    tags: ["Logo propio", "Paleta de color", "Tiquete CR"],
    icon: Palette,
    gradient: "from-[#3a1f16] via-[#1d0d1d] to-[#2e1240]",
  },
  {
    number: "03",
    title: "Mejor experiencia para tus clientes",
    description:
      "Pantalla de cobro transparente con vuelto exacto y SINPE a la vista, más envío inmediato del comprobante digital por WhatsApp en un clic.",
    tags: ["WhatsApp 1 clic", "Vuelto exacto", "SINPE 06"],
    icon: MessageCircle,
    gradient: "from-[#1a1342] via-[#110824] to-[#321242]",
  },
];

const PROCESS_STEPS = [
  {
    number: "01",
    title: "Elige tu giro y plan",
    description: "Pulpería, abarrotes o boutique con catálogo inicial listo para vender.",
    icon: Store,
  },
  {
    number: "02",
    title: "Personaliza logo y color",
    description: "Vista previa en vivo de tu pantalla de cobro y tiquete térmico 80mm.",
    icon: Palette,
  },
  {
    number: "03",
    title: "Crea cuenta con Gmail",
    description: "Accede al instante con tu cuenta Google o correo sin trámites largos.",
    icon: Mail,
  },
  {
    number: "04",
    title: "Abre cajas y cobra hoy",
    description: "Asigna turnos individuales, recibe SINPE y controla inventario al momento.",
    icon: Sparkles,
  },
];

export default function LandingPage() {
  return (
    <div
      className={`${landingSans.variable} ${landingSerif.variable} min-h-screen overflow-x-clip bg-[#080412] font-[family-name:var(--font-landing-sans)] text-white antialiased selection:bg-fuchsia-500/35 selection:text-white`}
    >
      {/* Header Flotante Glassmorphism */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#080412]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="#inicio" className="group flex items-center">
            <YobLogo size="md" showBadge />
          </Link>

          <nav className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1.5 text-xs font-medium text-white/75 backdrop-blur-xl lg:flex">
            <a
              href="#inicio"
              className="rounded-full bg-white/10 px-3.5 py-1.5 text-white transition"
            >
              Inicio
            </a>
            <a
              href="#funciones"
              className="rounded-full px-3.5 py-1.5 transition hover:bg-white/[0.06] hover:text-white"
            >
              Funciones
            </a>
            <a
              href="#experiencias"
              className="rounded-full px-3.5 py-1.5 transition hover:bg-white/[0.06] hover:text-white"
            >
              Experiencias
            </a>
            <a
              href="#proceso"
              className="rounded-full px-3.5 py-1.5 transition hover:bg-white/[0.06] hover:text-white"
            >
              Proceso
            </a>
            <a
              href="#planes"
              className="rounded-full px-3.5 py-1.5 transition hover:bg-white/[0.06] hover:text-white"
            >
              Planes
            </a>
          </nav>

          {/* Dual Pill Auth Switch (Estilo ALERA) */}
          <div className="flex items-center rounded-full border border-white/15 bg-white/[0.05] p-1 backdrop-blur-md">
            <Link
              href="/registro"
              className="rounded-full bg-gradient-to-r from-fuchsia-100 via-white to-violet-100 px-3.5 py-1.5 text-xs font-bold text-[#120826] shadow-sm transition hover:brightness-105 sm:px-4 sm:text-[13px]"
            >
              Crear cuenta
            </Link>
            <Link
              href="/login"
              className="rounded-full px-3.5 py-1.5 text-xs font-semibold text-white/85 transition hover:text-white sm:px-4 sm:text-[13px]"
            >
              Ingresar
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Cósmico */}
      <section id="inicio" className="relative overflow-hidden pb-16 pt-14 sm:pb-24 sm:pt-20">
        {/* Ambient cosmic glows (Warm Amber Left + Electric Violet Right) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-32 top-8 h-[460px] w-[460px] rounded-full bg-orange-500/20 blur-[130px] animate-yob-glow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 top-0 h-[520px] w-[520px] rounded-full bg-violet-600/25 blur-[140px] animate-yob-glow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-44 h-[380px] w-[680px] -translate-x-1/2 rounded-full bg-fuchsia-600/15 blur-[130px]"
        />
        <div
          aria-hidden="true"
          className="yob-cosmic-dots pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_72%)]"
        />
        {/* Decorative light arcs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-64 hidden h-72 w-72 rounded-full border border-amber-400/20 bg-gradient-to-tr from-amber-500/10 to-transparent blur-[1px] lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-64 hidden h-72 w-72 rounded-full border border-fuchsia-400/25 bg-gradient-to-tl from-violet-500/15 to-transparent blur-[1px] lg:block"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          {/* Headline Stack */}
          <div className="mx-auto max-w-4xl text-center">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-4 py-1.5 text-xs font-medium text-white/90 shadow-[0_0_24px_-8px_rgba(217,70,239,0.55)] backdrop-blur-md">
              <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
              <span>Hacienda v4.4 · CABYS · SINPE Móvil · Acceso con Gmail</span>
            </div>

            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight sm:text-6xl lg:text-[66px]">
              <span className="bg-gradient-to-b from-white via-white to-white/60 bg-clip-text text-transparent">
                Tu punto de venta en la nube
              </span>
              <br className="hidden sm:block" />
              <span className="bg-gradient-to-b from-white via-white to-white/60 bg-clip-text text-transparent">
                {" "}hecho para{" "}
              </span>
              <span className="yob-font-editorial font-normal italic tracking-normal text-fuchsia-300">
                vender sin fricción.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/65 sm:text-lg">
              Diseñado para pulperías, abarrotes y tiendas de ropa en Costa Rica. Une caja
              rápida, códigos <strong className="font-semibold text-white/90">CABYS</strong>,{" "}
              <strong className="font-semibold text-white/90">SINPE Móvil</strong>, cajas
              independientes por usuario, cortes administrativos y fiado integrado con inventario.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="mt-9 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
              <Link
                href="/registro"
                className="group relative inline-flex items-center justify-center rounded-full bg-gradient-to-r from-fuchsia-500 via-violet-500 to-amber-400 p-[1.5px] shadow-[0_0_45px_-8px_rgba(217,70,239,0.75)] transition hover:scale-[1.02] hover:shadow-[0_0_55px_-4px_rgba(217,70,239,0.9)]"
              >
                <span className="inline-flex items-center gap-2 rounded-full bg-[#120724] px-7 py-3.5 text-sm font-bold text-white transition group-hover:bg-[#190a32]">
                  <span>Comenzar 14 días gratis</span>
                  <ArrowRight className="h-4 w-4 text-fuchsia-300 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
              <DemoModalButton variant="dark" />
            </div>

            <p className="mt-4 text-xs text-white/45">
              Registro instantáneo con Gmail o correo · ₡0 instalación · Sin llamadas de soporte
            </p>
          </div>

          {/* Centerpiece 3D Sculpture + Giant Wordmark + Floating Glass Chips */}
          <div className="relative mx-auto mt-8 flex max-w-5xl items-center justify-center sm:mt-10">
            <span
              aria-hidden="true"
              className="pointer-events-none select-none text-center text-[19vw] font-extrabold leading-none tracking-tighter text-white/[0.06] sm:text-[150px] lg:text-[184px]"
            >
              {PLATFORM_BRAND.name}
            </span>

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <img
                src="/landing-sculpture.jpg"
                alt="Escultura 3D iridiscente YOB.POS"
                className="h-56 w-56 object-contain mix-blend-screen contrast-110 animate-yob-float [mask-image:radial-gradient(closest-side,black_52%,transparent_98%)] sm:h-72 sm:w-72 lg:h-80 lg:w-80"
              />
            </div>

            {/* Floating dark-glass chips (desktop) */}
            <div className="absolute left-0 top-6 hidden rounded-2xl border border-white/12 bg-[#140a28]/75 px-4 py-3 backdrop-blur-xl lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-fuchsia-300">
                Normativa CR
              </p>
              <p className="mt-0.5 text-sm font-bold text-white">Hacienda v4.4</p>
              <p className="text-[11px] text-white/55">XML + CABYS automático</p>
            </div>

            <div className="absolute right-0 top-1/2 hidden -translate-y-1/2 rounded-2xl border border-white/12 bg-[#140a28]/75 px-4 py-3 backdrop-blur-xl lg:block">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-300">
                Multi-usuario
              </p>
              <p className="mt-0.5 text-sm font-bold text-white">Cajas por usuario</p>
              <p className="text-[11px] text-white/55">Sesiones independientes</p>
            </div>

            <div className="absolute bottom-3 left-6 hidden rounded-2xl border border-fuchsia-400/25 bg-[#190c30]/80 px-4 py-2.5 backdrop-blur-xl lg:flex lg:items-center lg:gap-2">
              <CheckCircle2 className="h-4 w-4 text-fuchsia-300" />
              <span className="text-xs font-semibold text-white/90">1 Acceso Contador Gratis</span>
            </div>
          </div>

          {/* Trust / Capabilities Strip */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-y border-white/[0.07] py-5 text-xs font-semibold tracking-wide text-white/55 sm:text-sm">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-fuchsia-300/80" />
              ₡0 instalación
            </span>
            <span className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-violet-300/80" />
              Comprobantes ilimitados
            </span>
            <span className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-amber-300/80" />
              SINPE Móvil código 06
            </span>
            <span className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-fuchsia-300/80" />
              Acceso con Gmail
            </span>
            <span className="flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-300/80" />
              1 Contador Gratis
            </span>
          </div>

          {/* Two Glowing Live-Preview Cards (Ref. Mufi) */}
          <div className="mt-12 grid gap-6 lg:grid-cols-2">
            {/* Left Card: Warm Amber Glow — Caja POS Rápida */}
            <div className="group relative overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-br from-[#23120c]/90 via-[#120816]/95 to-[#0b0514]/95 p-6 shadow-[0_0_70px_-28px_rgba(251,146,60,0.55)] backdrop-blur-xl sm:p-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-12 -top-12 h-48 w-48 rounded-full bg-orange-500/20 blur-3xl transition duration-500 group-hover:bg-orange-500/30"
              />
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                      Caja POS Rápida
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-white">Turno activo en mostrador</h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-pulse" />
                    En vivo
                  </span>
                </div>

                <div className="mt-5 space-y-2.5 rounded-2xl border border-white/10 bg-black/35 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-white">Arroz 99% granel · 2 kg</p>
                      <p className="text-[11px] text-white/45">CABYS · IVA 1% canasta básica</p>
                    </div>
                    <span className="font-bold text-white">₡2,950</span>
                  </div>
                  <div className="h-px bg-white/[0.08]" />
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-white">Camisa Lino M · Arena</p>
                      <p className="text-[11px] text-white/45">Variante · IVA 13% general</p>
                    </div>
                    <span className="font-bold text-white">₡15,500</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-white/80">
                      SINPE ₡10,000
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-white/80">
                      Efectivo ₡10,000
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wider text-white/45">
                      Total · Vuelto ₡1,550
                    </p>
                    <p className="text-xl font-extrabold text-white">₡18,450</p>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-2.5 pl-4">
                  <span className="text-xs font-medium text-white/70">
                    Tiquete Electrónico listo para WhatsApp
                  </span>
                  <Link
                    href="/registro"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 via-orange-400 to-amber-500 px-4 py-2 text-xs font-extrabold text-[#1c0c04] shadow-[0_0_24px_-4px_rgba(251,146,60,0.8)] transition hover:brightness-110"
                  >
                    <span>Cobrar v4.4</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Card: Electric Violet Glow — Cajas Independientes & Cortes */}
            <div className="group relative overflow-hidden rounded-3xl border border-violet-400/30 bg-gradient-to-br from-[#200d3e]/90 via-[#120726]/95 to-[#0b0416]/95 p-6 shadow-[0_0_70px_-28px_rgba(168,85,247,0.65)] backdrop-blur-xl sm:p-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-fuchsia-500/20 blur-3xl transition duration-500 group-hover:bg-fuchsia-500/30"
              />
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-fuchsia-300">
                      Cajas Independientes &amp; Cortes
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-white">Supervisión multi-usuario</h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-1 text-[11px] font-semibold text-fuchsia-200">
                    <Lock className="h-3 w-3" />
                    Auditado
                  </span>
                </div>

                <div className="mt-5 space-y-2.5">
                  <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/35 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-500/20 font-bold text-violet-200">
                        C1
                      </span>
                      <div>
                        <p className="font-semibold text-white">Cajero 1 · Caja individual</p>
                        <p className="text-[10px] text-white/45">Abierta por Supervisor</p>
                      </div>
                    </div>
                    <span className="font-bold text-violet-200">₡142,800</span>
                  </div>

                  <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/35 px-4 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-fuchsia-500/20 font-bold text-fuchsia-200">
                        C2
                      </span>
                      <div>
                        <p className="font-semibold text-white">Cajero 2 · Caja individual</p>
                        <p className="text-[10px] text-white/45">Saldos 100% separados</p>
                      </div>
                    </div>
                    <span className="font-bold text-fuchsia-200">₡98,500</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-fuchsia-400/20 bg-gradient-to-r from-violet-500/15 via-fuchsia-500/15 to-transparent p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <CreditCard className="h-4 w-4 text-fuchsia-300 shrink-0" />
                    <span className="text-white/90">
                      Abono de fiado <strong className="text-white">+₡15,000</strong> → Caja 1
                    </span>
                  </div>
                  <span className="inline-flex w-fit items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Check className="h-3 w-3" />
                    XML v4.4 Aceptado
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between text-[11px] text-white/55">
                  <span className="flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-violet-300" />
                    Cortes históricos inmutables
                  </span>
                  <span className="font-semibold text-fuchsia-200">Sin mezclar movimientos</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pilares Verticales Numerados 01–04 (Ref. IOCO) */}
      <section id="funciones" className="relative py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">
                Arquitectura modular
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Herramientas hechas para el{" "}
                <span className="yob-font-editorial font-normal italic text-fuchsia-300">
                  mostrador costarricense.
                </span>
              </h2>
            </div>
            <p className="max-w-md text-sm text-white/60">
              Cobra con lector de código de barras o pantalla táctil desde cualquier navegador,
              con control real de caja, inventario y Hacienda.
            </p>
          </div>

          <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02] backdrop-blur-md">
            <div className="grid divide-y divide-white/10 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.number}
                    className="group relative flex flex-col justify-between p-7 transition duration-300 hover:bg-white/[0.04]"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold tracking-[0.2em] text-white/45">
                          {pillar.number}
                        </span>
                        <span className="h-0.5 w-6 bg-fuchsia-400/60 transition-all group-hover:w-10 group-hover:bg-fuchsia-300" />
                      </div>

                      <div
                        className={`mt-9 inline-flex h-14 w-14 items-center justify-center rounded-full border ${pillar.accent} transition group-hover:scale-105`}
                      >
                        <Icon className="h-6 w-6" />
                      </div>

                      <h3 className="mt-7 text-lg font-bold leading-snug text-white">
                        {pillar.title}
                      </h3>
                      <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-fuchsia-300/80">
                        {pillar.eyebrow}
                      </p>
                      <p className="mt-4 text-sm leading-relaxed text-white/60">
                        {pillar.description}
                      </p>
                    </div>

                    <Link
                      href="/registro"
                      className="mt-8 inline-flex items-center gap-1.5 text-xs font-semibold text-white/70 transition group-hover:text-fuchsia-200"
                    >
                      <span>Explorar</span>
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Experiencias Showcase Cards (Ref. LIVA) */}
      <section id="experiencias" className="relative py-16 sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-1/3 h-80 w-80 rounded-full bg-violet-600/15 blur-[120px]"
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-12 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">
                Una plataforma, tres experiencias
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-normal text-white sm:text-4xl">
                Pensado para quien dirige,{" "}
                <span className="yob-font-editorial font-normal italic text-fuchsia-300">
                  cobra y compra.
                </span>
              </h2>
            </div>
            <Link
              href="/registro"
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/75 transition hover:text-fuchsia-200"
            >
              <span>Probar gratis 14 días</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {EXPERIENCES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.number}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] backdrop-blur-md transition duration-300 hover:border-fuchsia-400/35 hover:bg-white/[0.05]"
                >
                  {/* Stylized Mini-UI Header */}
                  <div
                    className={`relative flex h-44 flex-col justify-between bg-gradient-to-br ${item.gradient} p-5`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-white/80 backdrop-blur">
                        EXP · {item.number}
                      </span>
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white backdrop-blur">
                        <Icon className="h-5 w-5" />
                      </div>
                    </div>

                    {/* Distinct Mini-UI Preview per Experience */}
                    {item.number === "01" && (
                      <div className="rounded-2xl border border-white/15 bg-black/40 p-3 backdrop-blur-md">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold text-white/80">Resumen del turno</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-fuchsia-500/20 px-2 py-0.5 font-bold text-fuchsia-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-fuchsia-300" />
                            3 cajas activas
                          </span>
                        </div>
                        <div className="mt-2.5 flex items-end gap-1.5 h-9">
                          <div className="h-4 flex-1 rounded-sm bg-violet-500/35" />
                          <div className="h-6 flex-1 rounded-sm bg-violet-500/50" />
                          <div className="h-5 flex-1 rounded-sm bg-fuchsia-500/45" />
                          <div className="h-8 flex-1 rounded-sm bg-gradient-to-t from-violet-500 to-fuchsia-400" />
                          <div className="h-7 flex-1 rounded-sm bg-fuchsia-400/75" />
                          <div className="h-9 flex-1 rounded-sm bg-gradient-to-t from-fuchsia-500 to-amber-300" />
                        </div>
                      </div>
                    )}

                    {item.number === "02" && (
                      <div className="rounded-2xl border border-white/15 bg-black/40 p-3 backdrop-blur-md">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <YobLogoMark size={24} />
                            <div>
                              <p className="text-[10px] font-bold text-white leading-tight">
                                Tu Comercio CR
                              </p>
                              <p className="text-[9px] text-white/50">Tiquete térmico 80mm</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="h-4 w-4 rounded-full bg-fuchsia-500 ring-2 ring-white/25" />
                            <span className="h-4 w-4 rounded-full bg-amber-400 ring-1 ring-white/20" />
                            <span className="h-4 w-4 rounded-full bg-violet-500 ring-1 ring-white/20" />
                            <span className="h-4 w-4 rounded-full bg-emerald-400 ring-1 ring-white/20" />
                          </div>
                        </div>
                      </div>
                    )}

                    {item.number === "03" && (
                      <div className="rounded-2xl border border-white/15 bg-black/40 p-3 backdrop-blur-md">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                            <MessageCircle className="h-3 w-3" />
                            Comprobante enviado
                          </span>
                          <span className="text-white/45">WhatsApp</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[10px]">
                          <span className="font-medium text-white/80">SINPE ₡18,450</span>
                          <span className="font-bold text-amber-200">Vuelto ₡1,550</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div>
                      <span className="text-[11px] font-bold tracking-[0.2em] text-fuchsia-300/80">
                        {item.number}
                      </span>
                      <h3 className="mt-1.5 text-xl font-bold text-white">{item.title}</h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-white/60">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-6 flex items-end justify-between gap-3 pt-4 border-t border-white/[0.08]">
                      <div className="flex flex-wrap gap-1.5">
                        {item.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-medium text-white/70"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <Link
                        href="/registro"
                        aria-label={`Comenzar con ${item.title}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/80 transition group-hover:border-fuchsia-400/60 group-hover:bg-fuchsia-500/20 group-hover:text-white"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Connected Process Timeline 01 → 04 (Ref. LIVA) */}
      <section id="proceso" className="py-12 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#160b2c]/85 via-[#0f061f]/95 to-[#1b0c31]/85 p-8 sm:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-fuchsia-600/15 blur-[110px]"
            />

            <div className="relative">
              <div className="max-w-xl">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">
                  Alta 100% automática
                </p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Empieza en minutos,{" "}
                  <span className="yob-font-editorial font-normal italic text-fuchsia-300">
                    sin esperar soporte.
                  </span>
                </h2>
              </div>

              <div className="relative mt-12">
                {/* Horizontal glowing connector line (desktop) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-10 right-10 top-7 hidden h-px bg-gradient-to-r from-fuchsia-500/20 via-fuchsia-400/60 to-amber-400/50 lg:block"
                />

                <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                  {PROCESS_STEPS.map((step) => {
                    const Icon = step.icon;
                    return (
                      <div key={step.number} className="relative flex flex-col">
                        <div className="flex h-14 w-14 items-center justify-center rounded-full border border-fuchsia-400/40 bg-[#180b2f] text-fuchsia-200 shadow-[0_0_28px_-6px_rgba(217,70,239,0.7)]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="mt-5 flex items-baseline gap-2.5">
                          <span className="text-xs font-extrabold tracking-widest text-fuchsia-300">
                            {step.number}
                          </span>
                          <h3 className="text-base font-bold text-white">{step.title}</h3>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-white/60">
                          {step.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section (SAAS_PLANS preserved) */}
      <section id="planes" className="relative py-16 sm:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-24 h-80 w-[640px] -translate-x-1/2 rounded-full bg-violet-600/18 blur-[130px]"
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">
              Inversión transparente
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Planes mensuales claros{" "}
              <span className="yob-font-editorial font-normal italic text-fuchsia-300">
                en colones.
              </span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-white/60">
              Paga con tarjeta vía <strong className="text-white/90">Tilopay</strong> u{" "}
              <strong className="text-white/90">OnvoPay</strong>, o por{" "}
              <strong className="text-white/90">SINPE Móvil mensual o anual</strong> sin ataduras.{" "}
              <strong className="text-fuchsia-200">
                ₡0 instalación · Comprobantes ilimitados · Contador gratis.
              </strong>
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {SAAS_PLANS.map((plan) => (
              <div
                key={plan.code}
                className={`relative flex flex-col justify-between rounded-3xl p-7 backdrop-blur-xl transition ${
                  plan.highlight
                    ? "border border-fuchsia-400/60 bg-gradient-to-b from-[#210f3d]/90 via-[#140826]/95 to-[#120722]/95 shadow-[0_0_70px_-18px_rgba(217,70,239,0.55)]"
                    : "border border-white/10 bg-white/[0.03] hover:border-white/20"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                    {plan.highlight && (
                      <span className="rounded-full bg-gradient-to-r from-fuchsia-500 to-violet-500 px-3 py-0.5 text-[11px] font-bold text-white shadow-sm">
                        Más popular
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-white/55">{plan.tagline}</p>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-4xl font-extrabold tracking-tight text-white">
                      {formatCRC(plan.monthlyPriceCrc)}
                    </span>
                    <span className="text-sm text-white/50">/mes</span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-fuchsia-300">
                    Anual: {formatCRC(plan.annualPriceCrc)} (2 meses gratis)
                  </p>

                  <div className="my-6 h-px bg-white/10" />

                  <ul className="space-y-3">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-white/80">
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            plan.highlight
                              ? "bg-fuchsia-500/25 text-fuchsia-300"
                              : "bg-white/10 text-white/80"
                          }`}
                        >
                          <Check className="h-3 w-3" />
                        </span>
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/registro?plan=${plan.code}`}
                  className={`mt-8 block rounded-full px-5 py-3 text-center text-sm font-bold transition ${
                    plan.highlight
                      ? "bg-gradient-to-r from-fuchsia-500 via-violet-500 to-indigo-500 text-white shadow-[0_0_30px_-8px_rgba(217,70,239,0.8)] hover:brightness-110"
                      : "border border-white/15 bg-white/[0.06] text-white hover:border-fuchsia-400/45 hover:bg-white/[0.12]"
                  }`}
                >
                  Comenzar 14 días gratis
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing Editorial CTA Banner with Cosmic Portal (Ref. LIVA) */}
      <section className="py-12 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-br from-[#1b0c34]/85 via-[#100622]/95 to-[#1f0e32]/85 p-6 backdrop-blur-xl sm:p-10">
            <div className="grid items-center gap-8 md:grid-cols-12">
              <div className="md:col-span-5">
                <div className="relative mx-auto max-w-xs overflow-hidden rounded-3xl border border-fuchsia-300/25 bg-[#0b0416] shadow-[0_0_60px_-15px_rgba(217,70,239,0.45)] md:mx-0">
                  <img
                    src="/landing-portal.jpg"
                    alt="Portal cósmico hacia el futuro de tu comercio"
                    className="aspect-[3/4] w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0416]/55 via-transparent to-transparent"
                  />
                </div>
              </div>

              <div className="text-center md:col-span-7 md:text-left">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">
                  ¿Listo para comenzar?
                </p>
                <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
                  Lleva tu negocio a{" "}
                  <span className="yob-font-editorial font-normal italic text-fuchsia-300">
                    otro nivel hoy.
                  </span>
                </h2>
                <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-white/65 sm:text-base md:mx-0">
                  Activa tu cuenta en menos de dos minutos con tu correo o Gmail. Disfruta 14 días
                  gratis con Hacienda v4.4, cajas independientes por usuario y soporte pensado para
                  Costa Rica.
                </p>

                <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row md:justify-start">
                  <Link
                    href="/registro"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-fuchsia-400 via-fuchsia-500 to-violet-500 px-7 py-3.5 text-sm font-bold text-white shadow-[0_0_35px_-6px_rgba(217,70,239,0.75)] transition hover:brightness-110"
                  >
                    <span>Crear cuenta gratis</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-7 py-3.5 text-sm font-semibold text-white/90 transition hover:border-white/30 hover:bg-white/[0.1]"
                  >
                    <span>Iniciar sesión</span>
                  </Link>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-white/50 md:justify-start">
                  <span className="flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-fuchsia-300/80" />
                    Multi-sucursal y roles
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Scale className="h-3.5 w-3.5 text-amber-300/80" />
                    Granel, tallas y SKU
                  </span>
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-violet-300/80" />
                    Datos aislados en la nube
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer Oscuro */}
      <footer className="border-t border-white/[0.08] bg-[#06030d] py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="group flex flex-col gap-1.5">
              <YobLogo size="md" />
              <p className="text-xs text-white/45">
                Punto de venta en la nube para Costa Rica
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-white/55">
              <a href="#funciones" className="transition hover:text-white">
                Funciones
              </a>
              <a href="#experiencias" className="transition hover:text-white">
                Experiencias
              </a>
              <a href="#proceso" className="transition hover:text-white">
                Proceso
              </a>
              <a href="#planes" className="transition hover:text-white">
                Planes
              </a>
              <Link href="/login" className="transition hover:text-white">
                Ingresar
              </Link>
              <Link href="/registro" className="transition hover:text-fuchsia-200">
                Crear cuenta
              </Link>
            </div>
          </div>

          <div className="mt-8 border-t border-white/[0.06] pt-6 text-center text-xs text-white/40 sm:text-left">
            © 2026 {PLATFORM_BRAND.name} · Costa Rica · Facturación Electrónica v4.4 · CABYS · SINPE Móvil
          </div>
        </div>
      </footer>
    </div>
  );
}

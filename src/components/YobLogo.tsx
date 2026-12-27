import { useId } from "react";

interface YobLogoMarkProps {
  size?: number;
  className?: string;
}

export function YobLogoMark({ size = 38, className = "" }: YobLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `yob-bg-${uid}`;
  const borderId = `yob-border-${uid}`;
  const armLeftId = `yob-arm-l-${uid}`;
  const armRightId = `yob-arm-r-${uid}`;
  const sparkId = `yob-spark-${uid}`;
  const glowId = `yob-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1e0c3c" />
          <stop offset="55%" stopColor="#120724" />
          <stop offset="100%" stopColor="#090413" />
        </linearGradient>

        <linearGradient id={borderId} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f472b6" stopOpacity="0.95" />
          <stop offset="52%" stopColor="#a855f7" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#fb923c" stopOpacity="0.9" />
        </linearGradient>

        <linearGradient id={armLeftId} x1="12" y1="13" x2="25" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5d0fe" />
          <stop offset="50%" stopColor="#d946ef" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>

        <linearGradient id={armRightId} x1="36" y1="13" x2="24" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="48%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#d946ef" />
        </linearGradient>

        <linearGradient id={sparkId} x1="21" y1="9" x2="27" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f0abfc" />
        </linearGradient>

        <radialGradient id={glowId} cx="50%" cy="32%" r="52%">
          <stop offset="0%" stopColor="#d946ef" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#090413" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Squircle Obsidian-Violet Container */}
      <rect x="1.25" y="1.25" width="45.5" height="45.5" rx="13" fill={`url(#${bgId})`} />
      <rect x="1.25" y="1.25" width="45.5" height="45.5" rx="13" fill={`url(#${glowId})`} />
      <rect
        x="1.25"
        y="1.25"
        width="45.5"
        height="45.5"
        rx="13"
        stroke={`url(#${borderId})`}
        strokeWidth="1.5"
      />

      {/* Subtle inner top glass highlight */}
      <path
        d="M14 5.5H34"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Left ribbon arm & stem forming geometric ascending Y */}
      <path
        d="M13.5 14.5L22.1 27.6C23.3 29.4 24 31.5 24 33.7V36.5"
        stroke={`url(#${armLeftId})`}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Right warm-prism ribbon arm converging into the Y */}
      <path
        d="M34.5 14.5L25.9 27.6C25.1 28.8 24.5 30.2 24.2 31.7"
        stroke={`url(#${armRightId})`}
        strokeWidth="4.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Luminous POS dot / pulse nested between the Y arms */}
      <circle cx="24" cy="14" r="3.2" fill={`url(#${sparkId})`} />
      <circle cx="24" cy="14" r="5.6" stroke="#F0ABFC" strokeOpacity="0.28" strokeWidth="1" />

      {/* Minimal POS base / scanner line */}
      <path
        d="M18.5 39.5H29.5"
        stroke="#FFFFFF"
        strokeOpacity="0.32"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface YobLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  showBadge?: boolean;
  variant?: "dark" | "light";
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 32, text: "text-base", posText: "text-xs", badge: "text-[9px] px-2 py-0.5" },
  md: { icon: 38, text: "text-lg", posText: "text-sm", badge: "text-[10px] px-2.5 py-0.5" },
  lg: { icon: 44, text: "text-xl", posText: "text-base", badge: "text-[11px] px-2.5 py-0.5" },
} as const;

export function YobLogo({
  size = "md",
  showWordmark = true,
  showBadge = false,
  variant = "dark",
  className = "",
}: YobLogoProps) {
  const dims = SIZE_MAP[size];
  const isDark = variant === "dark";

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <YobLogoMark
        size={dims.icon}
        className="shrink-0 drop-shadow-[0_0_16px_rgba(217,70,239,0.4)] transition duration-300 group-hover:scale-105 group-hover:drop-shadow-[0_0_22px_rgba(217,70,239,0.6)]"
      />

      {showWordmark && (
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex items-center leading-none tracking-tight">
            <span
              className={`${dims.text} font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}
            >
              YOB
            </span>
            <span
              aria-hidden="true"
              className="mx-1 inline-block h-1.5 w-1.5 rounded-full bg-gradient-to-tr from-fuchsia-400 to-amber-300 shadow-[0_0_10px_rgba(232,121,249,0.95)]"
            />
            <span
              className={`${dims.posText} font-semibold tracking-[0.1em] ${
                isDark ? "text-fuchsia-100/90" : "text-emerald-700"
              }`}
            >
              POS
            </span>
          </span>

          {showBadge && (
            <span
              className={`hidden rounded-full border font-semibold tracking-wide sm:inline-block ${dims.badge} ${
                isDark
                  ? "border-fuchsia-400/25 bg-fuchsia-500/10 text-fuchsia-200"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700"
              }`}
            >
              Costa Rica v4.4
            </span>
          )}
        </span>
      )}
    </span>
  );
}

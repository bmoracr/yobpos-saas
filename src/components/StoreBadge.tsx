import { getStoreInitials } from "@/lib/brand";

interface StoreBadgeProps {
  name: string;
  brandColor?: string;
  logoInitials?: string;
  logoUrl?: string;
  size?: "sm" | "md" | "lg";
}

export function StoreBadge({
  name,
  brandColor = "#059669",
  logoInitials,
  logoUrl,
  size = "md",
}: StoreBadgeProps) {
  const sizeClass =
    size === "sm"
      ? "h-8 w-8 text-xs rounded-lg"
      : size === "lg"
        ? "h-12 w-12 text-base rounded-2xl"
        : "h-10 w-10 text-sm rounded-xl";

  const initials = getStoreInitials(name, logoInitials);

  if (logoUrl) {
    return (
      <div
        className={`${sizeClass} relative shrink-0 overflow-hidden border border-white/20 bg-white shadow-sm flex items-center justify-center`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoUrl}
          alt={name}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center font-extrabold text-white shadow-sm`}
      style={{ backgroundColor: brandColor || "#059669" }}
    >
      {initials}
    </div>
  );
}

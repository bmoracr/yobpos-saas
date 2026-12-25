export const PLATFORM_BRAND = {
  name: "YOB.POS",
  shortCode: "YP",
  tagline: "Sistema Punto de Venta en la Nube para Costa Rica",
  companyName: "YOB Software",
  supportEmail: "soporte@yobpos.cr",
  domain: "yobpos.cr",
} as const;

export interface StoreColorPreset {
  hex: string;
  name: string;
}

export const STORE_COLOR_PRESETS: StoreColorPreset[] = [
  { hex: "#059669", name: "Esmeralda" },
  { hex: "#0284c7", name: "Azul Pacífico" },
  { hex: "#4f46e5", name: "Índigo Boutique" },
  { hex: "#0f172a", name: "Grafito Elegante" },
  { hex: "#d97706", name: "Ámbar Comercial" },
  { hex: "#be123c", name: "Carmesí Moda" },
];

export function getStoreInitials(name: string, customInitials?: string): string {
  const cleanCustom = (customInitials || "").trim().toUpperCase();
  if (cleanCustom) return cleanCustom.slice(0, 3);
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0]?.slice(0, 2) || "YP").toUpperCase();
}

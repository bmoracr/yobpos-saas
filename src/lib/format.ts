export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCRC(amount: number): string {
  const safe = Number.isFinite(amount) ? round2(amount) : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.001;
  const formatted = new Intl.NumberFormat("es-CR", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(safe);
  return `₡${formatted}`;
}

export function formatUSD(amount: number): string {
  const safe = Number.isFinite(amount) ? round2(amount) : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatDateCR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}

export function formatShortDateCR(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-CR", {
    timeZone: "America/Costa_Rica",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatQty(qty: number, unit: string): string {
  const clean = Math.round(qty * 1000) / 1000;
  return `${clean} ${unit}`;
}

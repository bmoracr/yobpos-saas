export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const RASTER_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidLogoUrl(value: string): boolean {
  const clean = value.trim();
  if (!clean) return true;
  if (clean.startsWith("http://") || clean.startsWith("https://")) {
    return clean.length <= 2048;
  }
  if (RASTER_DATA_URL_REGEX.test(clean)) {
    return clean.length <= 260_000;
  }
  return false;
}

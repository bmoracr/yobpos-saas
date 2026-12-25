// Pure TypeScript Code-39 SVG barcode generator (scannable by USB laser & camera scanners)
const CODE39_PATTERNS: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  A: "wnnnnwnnw",
  B: "nnwnnwnnw",
  C: "wnwnnwnnn",
  D: "nnnnwwnnw",
  E: "wnnnwwnnn",
  F: "nnwnwwnnn",
  G: "nnnnnwwnw",
  H: "wnnnnwwnn",
  I: "nnwnnwwnn",
  J: "nnnnwwwnn",
  K: "wnnnnnnww",
  L: "nnwnnnnww",
  M: "wnwnnnnwn",
  N: "nnnnwnnww",
  O: "wnnnwnnwn",
  P: "nnwnwnnwn",
  Q: "nnnnnnwww",
  R: "wnnnnnwwn",
  S: "nnwnnnwwn",
  T: "nnnnwnwwn",
  U: "wwnnnnnnw",
  V: "nwwnnnnnw",
  W: "wwwnnnnnn",
  X: "nwnnwnnnw",
  Y: "wwnnwnnnn",
  Z: "nwwnwnnnn",
  "-": "nwnnnnwnw",
  ".": "wwnnnnwnn",
  " ": "nwwnnnwnn",
  $: "nwnwnwnnn",
  "/": "nwnwnnnwn",
  "+": "nwnnnwnwn",
  "%": "nnnwnwnwn",
  "*": "nwnnwnwnn",
};

export function sanitizeCode39Value(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .split("")
    .filter((ch) => ch !== "*" && Boolean(CODE39_PATTERNS[ch]))
    .join("");
  return cleaned || "000001";
}

export function buildCode39Bars(raw: string): {
  bars: Array<{ x: number; w: number }>;
  width: number;
  value: string;
} {
  const value = sanitizeCode39Value(raw);
  const full = `*${value}*`;
  const narrow = 1.5;
  const wide = 3.8;
  let x = 6;
  const bars: Array<{ x: number; w: number }> = [];

  for (let i = 0; i < full.length; i++) {
    const pattern = CODE39_PATTERNS[full[i]];
    if (!pattern) continue;
    for (let j = 0; j < pattern.length; j++) {
      const w = pattern[j] === "w" ? wide : narrow;
      if (j % 2 === 0) {
        bars.push({ x, w });
      }
      x += w;
    }
    x += narrow; // inter-character gap
  }

  return { bars, width: x + 6, value };
}

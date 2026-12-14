import type { PageFormat, ScaleName } from "../types.js";

/** φ = (1+√5)/2 ≈ 1.618033988749895 */
export const PHI = (1 + Math.sqrt(5)) / 2;
export const INV_PHI = 1 / PHI; // 0.618…
export const INV_PHI2 = 1 / (PHI * PHI); // 0.382…
export const INV_PHI3 = 1 / PHI ** 3; // 0.236…
export const INV_PHI4 = 1 / PHI ** 4; // 0.146…  →  1/φ + 1/φ³ + 1/φ⁴ = 1

/** Formatos integrados. Los mm son canónicos; los formatos px exponen sus px nativos. */
export const FORMATS: PageFormat[] = [
  { name: "A3", width: 297, height: 420, note: "ISO 216" },
  { name: "A4", width: 210, height: 297, note: "ISO 216" },
  { name: "A5", width: 148, height: 210, note: "ISO 216" },
  { name: "A6", width: 105, height: 148, note: "ISO 216" },
  { name: "letter", width: 215.9, height: 279.4, note: "8.5×11 in (ANSI)" },
  { name: "tabloid", width: 279.4, height: 431.8, note: "11×17 in (ANSI)" },
  {
    name: "1080x1080",
    width: 381,
    height: 381,
    px: { width: 1080, height: 1080 },
    note: "1080×1080 px @72ppi",
  },
  {
    name: "1080x1350",
    width: 381,
    height: 476.25,
    px: { width: 1080, height: 1350 },
    note: "1080×1350 px @72ppi (vertical)",
  },
];

export function findFormat(name: string): PageFormat | undefined {
  const n = name.toLowerCase();
  return FORMATS.find((f) => f.name.toLowerCase() === n);
}

/** `1080x1350` → formato en px. */
export const PX_FORMAT_RE = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/;

/** Escalas modulares tipográficas. */
export const SCALE_RATIOS: Record<ScaleName, number> = {
  golden: PHI,
  fifth: 1.5,
  fourth: 4 / 3,
  third: 1.25,
  minor: 1.2,
  second: 1.125,
  sqrt2: Math.SQRT2,
};

export const RATIO_PRESETS = [
  "golden",
  "swiss",
  "editorial",
  "van-de-graaf",
] as const;

/**
 * Ids de capas del SVG — contrato público con Illustrator/Figma (no renombrar).
 * `canon` es la capa opcional de diagonales de construcción.
 */
export const LAYER_IDS = [
  "margenes",
  "columnas",
  "filas",
  "linea-base-tipografica",
  "puntos-aureos",
  "canon",
] as const;

export type LayerId = (typeof LAYER_IDS)[number];

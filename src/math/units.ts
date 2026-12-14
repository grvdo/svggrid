/** Conversiones de unidades puras. 1 pulgada = 25.4 mm; punto DTP = 1/72". */

export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;

/** px = mm · dpi / 25.4 */
export function mmToPx(mm: number, dpi: number): number {
  return (mm / MM_PER_INCH) * dpi;
}

/** mm = px · 25.4 / dpi */
export function pxToMm(px: number, dpi: number): number {
  return (px / dpi) * MM_PER_INCH;
}

/** pt = mm · 72 / 25.4  (≈ 2.834645669 pt por mm) */
export function mmToPt(mm: number): number {
  return (mm / MM_PER_INCH) * PT_PER_INCH;
}

/** mm = pt · 25.4 / 72 */
export function ptToMm(pt: number): number {
  return (pt / PT_PER_INCH) * MM_PER_INCH;
}

/** px a un DPI dado desde pt: a 72 ppi, 1 pt = 1 px exacto. */
export function ptToPx(pt: number, dpi: number): number {
  return (pt / PT_PER_INCH) * dpi;
}

/** Redondeo de serialización (3 decimales por defecto); nunca dentro del motor. */
export function round(n: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

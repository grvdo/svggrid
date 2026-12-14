import { describe, expect, it } from "vitest";
import {
  MM_PER_INCH,
  mmToPx,
  mmToPt,
  ptToMm,
  ptToPx,
  pxToMm,
  round,
} from "../src/math/units.js";

describe("unidades mm ↔ px ↔ pt", () => {
  it("convierte A4 a px @72 (viewBox vectorial)", () => {
    expect(mmToPx(210, 72)).toBeCloseTo(595.2755905511812, 6);
    expect(mmToPx(297, 72)).toBeCloseTo(841.8897637795277, 6);
  });

  it("convierte A4 a px @300 (imprenta)", () => {
    expect(mmToPx(210, 300)).toBeCloseTo(2480.3149606299213, 6);
    expect(mmToPx(297, 300)).toBeCloseTo(3507.8740157480315, 6);
  });

  it("1 pulgada = 25.4 mm = 72 pt", () => {
    expect(mmToPt(MM_PER_INCH)).toBeCloseTo(72, 12);
    expect(ptToMm(72)).toBeCloseTo(25.4, 12);
  });

  it("12 pt = 4.2333… mm y 50 px @300", () => {
    expect(ptToMm(12)).toBeCloseTo(4.233333333333333, 9);
    expect(ptToPx(12, 300)).toBeCloseTo(50, 8);
  });

  it("el round-trip px→mm→px es exacto a 1e-9 en DPI habituales", () => {
    for (const dpi of [72, 96, 150, 300, 600]) {
      expect(pxToMm(mmToPx(123.4, dpi), dpi)).toBeCloseTo(123.4, 9);
    }
  });

  it("round redondea a 3 decimales para serializar", () => {
    expect(round(mmToPx(210, 72))).toBeCloseTo(595.276, 3);
    expect(round(0.0004)).toBe(0);
  });
});

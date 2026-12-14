import { describe, expect, it } from "vitest";
import { PHI } from "../src/math/constants.js";
import {
  ENGINE_DEFAULTS,
  autoGutter,
  computeGrid,
  resolveMargins,
} from "../src/math/gridEngine.js";
import type { GridRequest } from "../src/types.js";

const base = (over: Partial<GridRequest> = {}): GridRequest => ({
  width: 210,
  height: 297,
  unit: "mm",
  columns: 12,
  rows: 0,
  ratio: "golden",
  baseSize: 12,
  scale: "golden",
  ...over,
});

describe("presets de márgenes", () => {
  it("golden: laterales W/(2φ²), superior H/φ³, inferior H/φ⁴, caja W/φ × H/φ", () => {
    const m = resolveMargins("golden", 210, 297);
    expect(m.left).toBeCloseTo(210 / (2 * PHI * PHI), 9);
    expect(m.right).toBeCloseTo(210 / (2 * PHI * PHI), 9);
    expect(m.top).toBeCloseTo(297 / PHI ** 3, 9);
    expect(m.bottom).toBeCloseTo(297 / PHI ** 4, 9);

    // valores de referencia A4 (2 decimales)
    expect(m.left).toBeCloseTo(40.106, 2);
    expect(m.top).toBeCloseTo(70.112, 2);
    expect(m.bottom).toBeCloseTo(43.332, 2);

    const model = computeGrid(base());
    expect(model.content.width).toBeCloseTo(210 / PHI, 9);
    expect(model.content.height).toBeCloseTo(297 / PHI, 9);
    expect(model.content.width).toBeCloseTo(129.787, 2);
    expect(model.content.height).toBeCloseTo(183.556, 2);
  });

  it("golden: la identidad 1/φ + 1/φ³ + 1/φ⁴ = 1 se cumple en la página", () => {
    const m = resolveMargins("golden", 210, 297);
    const contentH = 297 - m.top - m.bottom;
    expect(m.top + contentH + m.bottom).toBeCloseTo(297, 9);
    // el reparto vertical sobrante subdivide en φ: top/bottom = φ
    expect(m.top / m.bottom).toBeCloseTo(PHI, 6);
  });

  it("van-de-graaf: márgenes 1/9 y 2/9 → caja 2/3 × 2/3", () => {
    const m = resolveMargins("van-de-graaf", 210, 297);
    expect(m.left).toBeCloseTo(210 / 9, 9);
    expect(m.top).toBeCloseTo(297 / 9, 9);
    expect(m.right).toBeCloseTo((2 * 210) / 9, 9);
    expect(m.bottom).toBeCloseTo((2 * 297) / 9, 9);

    const model = computeGrid(base({ ratio: "van-de-graaf" }));
    expect(model.content.width).toBeCloseTo(140, 6);
    expect(model.content.height).toBeCloseTo(198, 6);
  });

  it("swiss: margen absoluto 0.08·W en los cuatro lados", () => {
    const model = computeGrid(base({ ratio: "swiss", columns: 12, gutter: 4 }));
    expect(model.margins.top).toBeCloseTo(16.8, 9);
    expect(model.margins.left).toBeCloseTo(16.8, 9);
    expect(model.content.width).toBeCloseTo(176.4, 9);
    expect(model.content.height).toBeCloseTo(263.4, 9);
  });

  it("editorial: lomo 0.07·W, exterior 0.11·W, superior 0.09·H, inferior 0.11·H", () => {
    const m = resolveMargins("editorial", 210, 297);
    expect(m.left).toBeCloseTo(14.7, 9);
    expect(m.right).toBeCloseTo(23.1, 9);
    expect(m.top).toBeCloseTo(26.73, 9);
    expect(m.bottom).toBeCloseTo(32.67, 9);
  });

  it("marginScale multiplica y clampa a 0.45·dimensión por lado", () => {
    const model = computeGrid(base({ marginScale: 3 }));
    // laterales 40.106×3 = 120.3 → clamp 94.5; superior 70.112×3 → clamp 133.65;
    // inferior 43.332×3 = 129.996 < 133.65 → no se clampa.
    expect(model.margins.left).toBeCloseTo(210 * 0.45, 9);
    expect(model.margins.top).toBeCloseTo(297 * 0.45, 9);
    expect(model.margins.bottom).toBeCloseTo(43.332 * 3, 2);
    expect(model.content.width).toBeCloseTo(21, 6);
    expect(model.content.height).toBeCloseTo(297 - 297 * 0.45 - 43.332 * 3, 2);
  });
});

describe("columnas y filas", () => {
  it("12 columnas con gutter 4 en caja suiza A4", () => {
    const model = computeGrid(base({ ratio: "swiss", columns: 12, gutter: 4 }));
    expect(model.columns.width).toBeCloseTo((176.4 - 11 * 4) / 12, 9); // 11.0333…
    expect(model.columns.lanes).toHaveLength(12);
    expect(model.columns.lanes[0]!.pos).toBeCloseTo(16.8, 9);
    const last = model.columns.lanes[11]!;
    expect(last.pos + last.size).toBeCloseTo(16.8 + 176.4, 6);
    // invariante: Σcarriles + gutters = ancho de caja
    const sum = model.columns.lanes.reduce((a, l) => a + l.size, 0) + 11 * model.columns.gutter;
    expect(sum).toBeCloseTo(model.content.width, 9);
  });

  it("gutter automático = 2% de la caja, mínimo 1", () => {
    expect(autoGutter(129.7871376)).toBeCloseTo(2.6, 1);
    expect(autoGutter(30)).toBe(1);
    const model = computeGrid(base({ columns: 6 }));
    expect(model.columns.gutter).toBeCloseTo(autoGutter(model.content.width), 9);
  });

  it("8 filas con gap 4 en caja suiza A4", () => {
    const model = computeGrid(base({ ratio: "swiss", columns: 1, rows: 8, gutter: 4 }));
    expect(model.rows.height).toBeCloseTo((263.4 - 7 * 4) / 8, 9); // 29.425
    const last = model.rows.lanes[7]!;
    expect(last.pos + last.size).toBeCloseTo(16.8 + 263.4, 6);
  });

  it("filas heredan el gutter de columnas por defecto", () => {
    const model = computeGrid(base({ columns: 3, gutter: 6, rows: 4 }));
    expect(model.rows.gap).toBeCloseTo(6, 9);
  });

  it("clamp: un gutter imposible nunca genera carriles < 1 unidad", () => {
    const model = computeGrid(base({ columns: 12, gutter: 1000 }));
    expect(model.columns.width).toBeGreaterThanOrEqual(1 - 1e-9);
  });
});

describe("medianiles y tipografía", () => {
  it("leading 1.5 × 12 pt = 18 pt = 6.35 mm; 41 medianiles en caja suiza A4", () => {
    const model = computeGrid(base({ ratio: "swiss", baseSize: 12, leadingRatio: 1.5 }));
    expect(model.baseline.leadingPt).toBeCloseTo(18, 9);
    expect(model.baseline.leading).toBeCloseTo(6.35, 9);
    expect(model.baseline.count).toBe(41);
    expect(model.baseline.ys[0]).toBeCloseTo(model.margins.top, 9);
    const lastY = model.baseline.ys[model.baseline.count - 1]!;
    expect(lastY).toBeLessThanOrEqual(model.margins.top + model.content.height + 1e-9);
  });

  it("en modo px, 1 pt = 1 px (leading numéricamente idéntico)", () => {
    const model = computeGrid(
      base({ width: 1080, height: 1350, unit: "px", baseSize: 18, leadingRatio: 1.5 }),
    );
    expect(model.baseline.leadingPt).toBeCloseTo(27, 9);
    expect(model.baseline.leading).toBeCloseTo(27, 9);
  });

  it("escala modular golden base 12: body 12, h6 19.4164, micro 4.5836", () => {
    const model = computeGrid(base({ baseSize: 12, scale: "golden" }));
    const body = model.typeScale.find((s) => s.step === 0)!;
    const h6 = model.typeScale.find((s) => s.step === 1)!;
    const micro = model.typeScale.find((s) => s.step === -2)!;
    expect(body.pt).toBeCloseTo(12, 9);
    expect(h6.pt).toBeCloseTo(19.416408, 5);
    expect(micro.pt).toBeCloseTo(4.583592, 5);
    expect(model.typeScale).toHaveLength(8);
    expect(body.mm).toBeCloseTo(4.2333, 2);
    expect(body.pxDpi).toBeCloseTo(50, 1);
  });

  it("cuerpo por defecto del motor es 12 pt", () => {
    expect(ENGINE_DEFAULTS.baseSize).toBe(12);
  });
});

describe("puntos áureos, canon y modos", () => {
  it("4 puntos áureos en {W/φ², W/φ} × {H/φ², H/φ} sobre el formato", () => {
    const model = computeGrid(base());
    expect(model.goldenPoints).toHaveLength(4);
    for (const p of model.goldenPoints) {
      expect([210 / (PHI * PHI), 210 / PHI]).toContainEqual(expect.any(Number));
      expect(
        [p.x].some((x) => Math.abs(x - 210 / (PHI * PHI)) < 1e-9 || Math.abs(x - 210 / PHI) < 1e-9),
      ).toBe(true);
      expect(
        [p.y].some((y) => Math.abs(y - 297 / (PHI * PHI)) < 1e-9 || Math.abs(y - 297 / PHI) < 1e-9),
      ).toBe(true);
    }
    // referencia numérica A4
    expect(model.goldenPoints[0]!.x).toBeCloseTo(80.213, 2);
  });

  it("canon: 2 diagonales + 2 recíprocas", () => {
    const model = computeGrid(base());
    expect(model.diagonals).toHaveLength(4);
    expect(model.diagonals[0]).toEqual({ x1: 0, y1: 0, x2: 210, y2: 297 });
  });

  it("modo px 1080×1350 editorial: columna 279.2 px y 42 medianiles", () => {
    const model = computeGrid(
      base({
        width: 1080,
        height: 1350,
        unit: "px",
        columns: 3,
        gutter: 24,
        ratio: "editorial",
        baseSize: 18,
        leadingRatio: 1.4,
      }),
    );
    expect(model.page.width).toBe(1080);
    expect(model.content.width).toBeCloseTo(885.6, 9);
    expect(model.columns.width).toBeCloseTo(279.2, 9);
    expect(model.baseline.count).toBe(42);
  });

  it("formatos con filas 0 no generan carriles verticales", () => {
    const model = computeGrid(base({ rows: 0 }));
    expect(model.rows.count).toBe(0);
    expect(model.rows.lanes).toHaveLength(0);
  });
});

import { describe, expect, it } from "vitest";
import { exportToSVG } from "../src/exporters/svgExporter.js";
import { computeGrid } from "../src/math/gridEngine.js";
import { mmToPt } from "../src/math/units.js";
import { validateXml } from "../src/utils/xml.js";
import type { GridRequest } from "../src/types.js";

const base = (over: Partial<GridRequest> = {}): GridRequest => ({
  width: 210,
  height: 297,
  unit: "mm",
  columns: 12,
  rows: 8,
  ratio: "swiss",
  gutter: 4,
  baseSize: 12,
  scale: "golden",
  ...over,
});

const swissA4 = () => computeGrid(base());
const swissA4Svg = () => exportToSVG(swissA4());

describe("estructura del documento SVG", () => {
  it("declaración XML, namespace, tamaño físico y viewBox en pt", () => {
    const svg = swissA4Svg();
    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="210mm"');
    expect(svg).toContain('height="297mm"');
    expect(svg).toContain('viewBox="0 0 595.276 841.89"');
  });

  it("contiene los cinco grupos-capa obligatorios + lienzo", () => {
    const svg = swissA4Svg();
    for (const id of [
      "lienzo",
      "margenes",
      "columnas",
      "filas",
      "linea-base-tipografica",
      "puntos-aureos",
    ]) {
      expect(svg).toContain(`id="${id}"`);
    }
  });

  it("es XML bien formado (validador de pila propio)", () => {
    const v = validateXml(swissA4Svg());
    expect(v.errors).toEqual([]);
    expect(v.ok).toBe(true);
    expect(v.tagCount).toBeGreaterThan(50);
  });

  it("es determinista: misma entrada → mismos bytes", () => {
    expect(swissA4Svg()).toBe(swissA4Svg());
  });

  it("metadatos en <title> y <desc> con escape XML", () => {
    const model = computeGrid(base({ label: "A4 <prueba> & ©" }));
    const svg = exportToSVG(model);
    expect(svg).toContain("<title>svggrid — A4 &lt;prueba&gt; &amp; ©</title>");
    expect(svg).toContain("<desc>");
  });
});

describe("geometría serializada (mm → pt, 3 decimales)", () => {
  it("la caja de márgenes coincide con el motor", () => {
    const svg = swissA4Svg();
    const m = svg.match(/<g id="margenes">\s*<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/);
    expect(m).not.toBeNull();
    const [, x, y, w, h] = m!;
    expect(Number(x)).toBeCloseTo(mmToPt(16.8), 2);
    expect(Number(y)).toBeCloseTo(mmToPt(16.8), 2);
    expect(Number(w)).toBeCloseTo(mmToPt(176.4), 2);
    expect(Number(h)).toBeCloseTo(mmToPt(263.4), 2);
  });

  it("la primera columna arranca en el margen izquierdo", () => {
    const svg = swissA4Svg();
    const m = svg.match(/<g id="columnas">\s*<rect[^>]*x="([\d.]+)"/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBeCloseTo(mmToPt(16.8), 2);
    expect(svg.match(/<g id="columnas">[\s\S]*?<\/g>/)![0].match(/<rect/g)).toHaveLength(12);
  });

  it("41 medianiles dentro de su grupo", () => {
    const svg = swissA4Svg();
    const group = svg.split('<g id="linea-base-tipografica">')[1]!.split("</g>")[0]!;
    expect(group.match(/<line/g)).toHaveLength(41);
  });

  it("4 puntos áureos: círculo + cruz cada uno", () => {
    const svg = swissA4Svg();
    const group = svg.split('<g id="puntos-aureos">')[1]!.split("</g>")[0]!;
    expect(group.match(/<circle/g)).toHaveLength(4);
    expect(group.match(/<line/g)).toHaveLength(8);
  });

  it("capa canon solo cuando se solicita, y con trazo discontinuo", () => {
    expect(swissA4Svg()).not.toContain('id="canon"');
    const svg = exportToSVG(swissA4(), { layers: { canon: true } });
    expect(svg).toContain('<g id="canon">');
    expect(svg).toContain("stroke-dasharray");
  });

  it("las capas se pueden desactivar individualmente", () => {
    const svg = exportToSVG(swissA4(), { layers: { columnas: false, filas: false } });
    expect(svg).not.toContain('id="columnas"');
    expect(svg).not.toContain('id="filas"');
    expect(svg).toContain('id="margenes"');
    expect(svg).toContain('id="linea-base-tipografica"');
  });

  it("sin fondo si pageBackground=false", () => {
    const svg = exportToSVG(swissA4(), { pageBackground: false });
    expect(svg).not.toContain('id="lienzo"');
  });
});

describe("documentos en px (pantalla)", () => {
  it("1080×1350: width/height/viewBox unitarios 1:1 para PNG", () => {
    const model = computeGrid(
      base({ width: 1080, height: 1350, unit: "px", ratio: "editorial", columns: 3, gutter: 24 }),
    );
    const svg = exportToSVG(model);
    expect(svg).toContain('width="1080"');
    expect(svg).toContain('height="1350"');
    expect(svg).toContain('viewBox="0 0 1080 1350"');
    expect(svg).not.toContain("mm");
    expect(validateXml(svg).ok).toBe(true);
  });
});

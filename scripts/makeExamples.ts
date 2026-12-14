import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { exportToSVG, type LayerToggles } from "../src/exporters/svgExporter.js";
import { computeGrid } from "../src/math/gridEngine.js";
import { validateXml } from "../src/utils/xml.js";
import type { GridRequest } from "../src/types.js";

interface Example {
  file: string;
  req: GridRequest;
  layers?: LayerToggles;
}

const EXAMPLES: Example[] = [
  {
    file: "a4-12col-swiss.svg",
    req: {
      width: 210,
      height: 297,
      unit: "mm",
      columns: 12,
      rows: 8,
      ratio: "swiss",
      gutter: 4,
      baseSize: 10,
      scale: "third",
      leadingRatio: 1.5,
      dpi: 300,
      label: "A4 · 12 columnas · suizo",
    },
  },
  {
    file: "a5-6col-golden.svg",
    req: {
      width: 148,
      height: 210,
      unit: "mm",
      columns: 6,
      rows: 0,
      ratio: "golden",
      baseSize: 11,
      scale: "golden",
      leadingRatio: 1.6,
      dpi: 300,
      label: "A5 · 6 columnas · áureo",
    },
    layers: { canon: true },
  },
  {
    file: "instagram-1080x1350-editorial.svg",
    req: {
      width: 1080,
      height: 1350,
      unit: "px",
      columns: 3,
      rows: 2,
      ratio: "editorial",
      gutter: 24,
      baseSize: 18,
      scale: "minor",
      leadingRatio: 1.4,
      dpi: 300,
      label: "1080×1350 px · editorial",
    },
  },
];

const outDir = resolve("examples");
await mkdir(outDir, { recursive: true });

let failures = 0;
for (const ex of EXAMPLES) {
  const model = computeGrid(ex.req);
  const svg = exportToSVG(model, { layers: ex.layers });
  const v = validateXml(svg);

  const mustHave = ["margenes", "columnas", "linea-base-tipografica", "puntos-aureos"];
  const missing = mustHave.filter((id) => !svg.includes(`id="${id}"`));
  const ok = v.ok && missing.length === 0;

  if (!ok) {
    failures++;
    console.error(`✗ ${ex.file}: ${[...v.errors, ...missing.map((m) => `falta capa ${m}`)].join("; ")}`);
    continue;
  }

  const path = resolve(outDir, ex.file);
  await writeFile(path, svg, "utf8");
  console.log(`✔ ${ex.file} · ${svg.length} B · ${v.tagCount} etiquetas · XML válido`);
}

if (failures > 0) {
  console.error(`\n${failures} ejemplo(s) inválido(s)`);
  process.exit(1);
}
console.log(`\n3 plantillas listas en examples/ para Adobe Illustrator o Figma.`);

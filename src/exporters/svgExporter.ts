import type { GridModel } from "../types.js";
import type { LayerId } from "../math/constants.js";
import { mmToPt, round } from "../math/units.js";
import { VERSION } from "../version.js";

export type LayerToggles = Partial<Record<LayerId, boolean>>;

export interface ExportOptions {
  /** Capas a emitir; las cinco estructurales van activadas por defecto, `canon` no. */
  layers?: LayerToggles;
  /** Rectángulo blanco de fondo (capa `lienzo`). */
  pageBackground?: boolean;
}

const DEFAULT_LAYERS: Record<LayerId, boolean> = {
  margenes: true,
  columnas: true,
  filas: true,
  "linea-base-tipografica": true,
  "puntos-aureos": true,
  canon: false,
};

/** Colores de guías (no imprimibles, convención de maquetación). */
const COLORS = {
  margenes: "#FF00FF",
  columnas: "#00AEEF",
  filas: "#00A651",
  baseline: "#FF3B30",
  aureos: "#FF9500",
  canon: "#9A9AA3",
} as const;

const MAX_BASELINE_LINES = 1000;

function escapeXml(s: string): string {
  return s.replace(
    /[<>&"']/g,
    (ch) =>
      ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[ch] as string,
  );
}

/**
 * GridModel → string SVG por capas, determinista y compatible con Illustrator/Figma.
 *
 * Formatos mm: `width`/`height` en mm y viewBox en puntos (1/72") para que
 * Illustrator abra la plantilla a tamaño físico exacto.
 * Formatos px: todo en px unitarios → exportable a PNG 1:1.
 */
export function exportToSVG(model: GridModel, options: ExportOptions = {}): string {
  const layers = { ...DEFAULT_LAYERS, ...options.layers };
  const isMM = model.meta.unit === "mm";
  // En documentos px (pantalla) los trazos de guía se refuerzan para ser visibles.
  const k = isMM ? 1 : 2.5;

  const toView = (v: number) => (isMM ? mmToPt(v) : v);
  const f = (v: number) => String(round(toView(v), 3));
  const sw = (w: number) => String(round(w * k, 2));
  const sizeAttr = (v: number) => `${round(v, 3)}${isMM ? "mm" : ""}`;

  const c = model.content;
  const parts: string[] = [];

  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(
    `<!-- Plantilla reticular generada por svggrid CLI v${VERSION}. Cada capa es un grupo <g id="...">; los ids se conservan como nombres de capa en Adobe Illustrator y Figma. -->`,
  );
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sizeAttr(model.page.width)}" height="${sizeAttr(model.page.height)}" viewBox="0 0 ${f(model.page.width)} ${f(model.page.height)}" version="1.1">`,
  );

  const m = model.meta;
  const desc = [
    `svggrid`,
    m.label,
    `${round(m.width, 2)}x${round(m.height, 2)} ${m.unit}`,
    `ratio ${m.ratio}`,
    `${model.columns.count} columnas (gutter ${round(model.columns.gutter, 2)})`,
    `${model.rows.count} filas`,
    `cuerpo ${m.baseSize}pt`,
    `escala ${m.scale}`,
    `interlineado ${round(model.baseline.leadingPt, 2)}pt`,
    `${model.baseline.count} medianiles`,
  ].join(" · ");
  parts.push(`<title>svggrid — ${escapeXml(m.label)}</title>`);
  parts.push(`<desc>${escapeXml(desc)}</desc>`);

  if (options.pageBackground !== false) {
    parts.push(
      `<rect id="lienzo" x="0" y="0" width="${f(model.page.width)}" height="${f(model.page.height)}" fill="#FFFFFF"/>`,
    );
  }

  if (layers.margenes) {
    parts.push(`<g id="margenes">`);
    parts.push(
      `  <rect x="${f(c.x)}" y="${f(c.y)}" width="${f(c.width)}" height="${f(c.height)}" fill="none" stroke="${COLORS.margenes}" stroke-width="${sw(0.3)}"/>`,
    );
    parts.push(`</g>`);
  }

  if (layers.columnas && model.columns.count > 0) {
    parts.push(`<g id="columnas">`);
    for (const lane of model.columns.lanes) {
      parts.push(
        `  <rect x="${f(lane.pos)}" y="${f(c.y)}" width="${f(lane.size)}" height="${f(c.height)}" fill="${COLORS.columnas}" fill-opacity="0.1" stroke="${COLORS.columnas}" stroke-width="${sw(0.25)}"/>`,
      );
    }
    parts.push(`</g>`);
  }

  if (layers.filas && model.rows.count > 0) {
    parts.push(`<g id="filas">`);
    for (const lane of model.rows.lanes) {
      parts.push(
        `  <rect x="${f(c.x)}" y="${f(lane.pos)}" width="${f(c.width)}" height="${f(lane.size)}" fill="${COLORS.filas}" fill-opacity="0.08" stroke="${COLORS.filas}" stroke-width="${sw(0.25)}"/>`,
      );
    }
    parts.push(`</g>`);
  }

  if (layers["linea-base-tipografica"] && model.baseline.count > 0) {
    parts.push(`<g id="linea-base-tipografica">`);
    const ys = model.baseline.ys.slice(0, MAX_BASELINE_LINES);
    for (const y of ys) {
      parts.push(
        `  <line x1="${f(c.x)}" y1="${f(y)}" x2="${f(c.x + c.width)}" y2="${f(y)}" stroke="${COLORS.baseline}" stroke-width="${sw(0.2)}"/>`,
      );
    }
    if (model.baseline.count > MAX_BASELINE_LINES) {
      parts.push(`  <!-- medianiles truncados: ${model.baseline.count} → ${MAX_BASELINE_LINES} -->`);
    }
    parts.push(`</g>`);
  }

  if (layers["puntos-aureos"]) {
    parts.push(`<g id="puntos-aureos">`);
    const r = round(Math.min(toView(model.page.width), toView(model.page.height)) * 0.006, 2);
    const arm = r * 2;
    for (const p of model.goldenPoints) {
      parts.push(
        `  <circle cx="${f(p.x)}" cy="${f(p.y)}" r="${r}" fill="none" stroke="${COLORS.aureos}" stroke-width="${sw(0.35)}"/>`,
      );
      parts.push(
        `  <line x1="${f(p.x - arm)}" y1="${f(p.y)}" x2="${f(p.x + arm)}" y2="${f(p.y)}" stroke="${COLORS.aureos}" stroke-width="${sw(0.25)}"/>`,
      );
      parts.push(
        `  <line x1="${f(p.x)}" y1="${f(p.y - arm)}" x2="${f(p.x)}" y2="${f(p.y + arm)}" stroke="${COLORS.aureos}" stroke-width="${sw(0.25)}"/>`,
      );
    }
    parts.push(`</g>`);
  }

  if (layers.canon) {
    parts.push(`<g id="canon">`);
    const dash = round(3 * k, 1);
    for (const d of model.diagonals) {
      parts.push(
        `  <line x1="${f(d.x1)}" y1="${f(d.y1)}" x2="${f(d.x2)}" y2="${f(d.y2)}" stroke="${COLORS.canon}" stroke-width="${sw(0.25)}" stroke-dasharray="${dash} ${dash}"/>`,
      );
    }
    parts.push(`</g>`);
  }

  parts.push(`</svg>`);
  return parts.join("\n") + "\n";
}

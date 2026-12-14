import type {
  Box,
  Diagonal,
  GridModel,
  GridRequest,
  Lane,
  Margins,
  RatioPreset,
  ScaleName,
  TypeScaleStep,
  Unit,
} from "../types.js";
import { PHI, RATIO_PRESETS, SCALE_RATIOS } from "./constants.js";
import { mmToPx, ptToMm, ptToPx, pxToMm, round } from "./units.js";

export const ENGINE_DEFAULTS = {
  columns: 12,
  rows: 0,
  ratio: "golden" as RatioPreset,
  scale: "golden" as ScaleName,
  baseSize: 12,
  leadingRatio: 1.5,
  marginScale: 1,
  dpi: 300,
};

/** Nombres editoriales de los pasos de la escala modular. */
const STEP_NAMES: Record<number, string> = {
  [-2]: "micro",
  [-1]: "caption",
  [0]: "body",
  [1]: "h6",
  [2]: "h5",
  [3]: "h4",
  [4]: "h3",
  [5]: "h2",
  [6]: "h1",
  [7]: "display",
};

/**
 * Márgenes por preset, en unidad del documento.
 * - golden: caja = W/φ × H/φ; lo sobrante vertical (H/φ²) se subdivide en φ:
 *   top = H/φ³, bottom = H/φ⁴ (1/φ + 1/φ³ + 1/φ⁴ = 1).
 * - swiss: margen absoluto constante 0.08·W en los cuatro lados.
 * - editorial: página recto (lomo a la izquierda), externo generoso, inferior amplio.
 * - van-de-graaf: 1/9 interno-superior, 2/9 externo-inferior → caja 2/3 × 2/3.
 */
export function resolveMargins(ratio: RatioPreset, W: number, H: number): Margins {
  switch (ratio) {
    case "golden": {
      const side = W / (2 * PHI * PHI);
      const top = H / PHI ** 3;
      const bottom = H / PHI ** 4;
      return { top, right: side, bottom, left: side };
    }
    case "swiss": {
      const m = 0.08 * W;
      return { top: m, right: m, bottom: m, left: m };
    }
    case "editorial":
      return {
        top: 0.09 * H,
        right: 0.11 * W,
        bottom: 0.11 * H,
        left: 0.07 * W,
      };
    case "van-de-graaf":
      return { top: H / 9, right: (2 * W) / 9, bottom: (2 * H) / 9, left: W / 9 };
  }
}

function scaleMargins(m: Margins, k: number): Margins {
  return { top: m.top * k, right: m.right * k, bottom: m.bottom * k, left: m.left * k };
}

/** Clamp 0.45·dimensión por lado → la caja conserva siempre ≥ 10% del formato. */
function clampMargins(m: Margins, W: number, H: number): Margins {
  const c = (v: number, dim: number) => Math.max(0, Math.min(v, dim * 0.45));
  return { top: c(m.top, H), right: c(m.right, W), bottom: c(m.bottom, H), left: c(m.left, W) };
}

/** Gutter automático: 2% del ancho de caja, redondeado a 0.1, mínimo 1 unidad. */
export function autoGutter(contentWidth: number): number {
  return Math.max(1, Math.round(contentWidth * 0.02 * 10) / 10);
}

/** El gutter nunca puede dejar carriles de menos de 1 unidad. */
function clampGutter(g: number, len: number, count: number): number {
  if (count <= 1) return 0;
  const max = (len - count) / (count - 1);
  return Math.max(0, Math.min(Math.max(0, g), max));
}

function buildLanes(count: number, origin: number, size: number, gap: number): Lane[] {
  const lanes: Lane[] = [];
  for (let i = 0; i < count; i++) {
    lanes.push({ pos: origin + i * (size + gap), size });
  }
  return lanes;
}

function buildTypeScale(basePt: number, ratio: number, dpi: number): TypeScaleStep[] {
  const steps: TypeScaleStep[] = [];
  for (let step = -2; step <= 5; step++) {
    const pt = basePt * ratio ** step;
    steps.push({
      step,
      name: STEP_NAMES[step] ?? `paso ${step > 0 ? "+" : ""}${step}`,
      pt, // sin redondear: el motor nunca redondea (convención AGENTS.md)
      mm: ptToMm(pt),
      px72: pt, // a 72 ppi, 1 pt = 1 px
      pxDpi: ptToPx(pt, dpi),
    });
  }
  return steps;
}

/**
 * Motor principal: GridRequest → GridModel.
 * Trabaja en la unidad del documento (mm o px@72) sin redondear; los valores son
 * flotantes completos para que los tests verifiquen precisión geométrica real.
 */
function validateGridRequest(request: GridRequest): void {
  const values: Array<[string, number | undefined]> = [
    ["width", request.width], ["height", request.height], ["columns", request.columns],
    ["rows", request.rows], ["baseSize", request.baseSize], ["gutter", request.gutter],
    ["rowGap", request.rowGap], ["leadingRatio", request.leadingRatio],
    ["marginScale", request.marginScale], ["dpi", request.dpi],
  ];
  for (const [name, value] of values) {
    if (value !== undefined && !Number.isFinite(value)) throw new RangeError(`${name} debe ser un número finito`);
  }
  if (request.width <= 0 || request.height <= 0) throw new RangeError("width y height deben ser positivos");
  if (request.baseSize <= 0) throw new RangeError("baseSize debe ser positivo");
  if (request.gutter !== undefined && request.gutter < 0) throw new RangeError("gutter no puede ser negativo");
  if (request.rowGap !== undefined && request.rowGap < 0) throw new RangeError("rowGap no puede ser negativo");
  if (request.leadingRatio !== undefined && request.leadingRatio <= 0) throw new RangeError("leadingRatio debe ser positivo");
  if (request.marginScale !== undefined && request.marginScale <= 0) throw new RangeError("marginScale debe ser positivo");
  if (request.dpi !== undefined && request.dpi <= 0) throw new RangeError("dpi debe ser positivo");
  if (request.unit !== "mm" && request.unit !== "px") throw new TypeError("unit debe ser mm o px");
  if (!(RATIO_PRESETS as readonly string[]).includes(request.ratio)) throw new TypeError("ratio no reconocido");
  if (!Object.hasOwn(SCALE_RATIOS, request.scale)) throw new TypeError("scale no reconocido");
}

export function computeGrid(request: GridRequest): GridModel {
  validateGridRequest(request);
  const unit: Unit = request.unit === "px" ? "px" : "mm";
  const W = Math.max(1, request.width);
  const H = Math.max(1, request.height);
  const columns = Math.min(48, Math.max(1, Math.round(request.columns || ENGINE_DEFAULTS.columns)));
  const rows = Math.min(48, Math.max(0, Math.round(request.rows ?? 0)));
  const marginScale = request.marginScale ?? ENGINE_DEFAULTS.marginScale;
  const leadingRatio = request.leadingRatio ?? ENGINE_DEFAULTS.leadingRatio;
  const dpi = request.dpi ?? ENGINE_DEFAULTS.dpi;

  const margins = clampMargins(
    scaleMargins(resolveMargins(request.ratio, W, H), marginScale),
    W,
    H,
  );

  const content: Box = {
    x: margins.left,
    y: margins.top,
    width: Math.max(0, W - margins.left - margins.right),
    height: Math.max(0, H - margins.top - margins.bottom),
  };

  const gutter =
    request.gutter !== undefined
      ? clampGutter(request.gutter, content.width, columns)
      : autoGutter(content.width);
  const colWidth = (content.width - (columns - 1) * gutter) / columns;
  const columnLanes = buildLanes(columns, content.x, colWidth, gutter);

  // Filas: heredan el gutter pedido explícitamente aunque columns=1,
  // y en su defecto el gutter (auto o explícito) resultante de las columnas.
  const rowGapRaw = request.rowGap ?? request.gutter ?? gutter;
  const rowGap = rows > 1 ? clampGutter(rowGapRaw, content.height, rows) : 0;
  const rowHeight = rows > 0 ? (content.height - (rows - 1) * rowGap) / rows : 0;
  const rowLanes = buildLanes(rows, content.y, rowHeight, rowGap);

  const leadingPt = request.baseSize * leadingRatio;
  const leading = unit === "mm" ? ptToMm(leadingPt) : leadingPt; // px@72: 1pt = 1px
  const count =
    content.height > 0 && leading > 0
      ? Math.max(0, Math.floor(content.height / leading + 1e-9))
      : 0;
  const ys = Array.from({ length: count }, (_, i) => content.y + i * leading);

  // Escala modular
  const typeScale = buildTypeScale(request.baseSize, SCALE_RATIOS[request.scale], dpi);

  // Puntos áureos sobre el formato completo (4 intersecciones)
  const xs = [W / (PHI * PHI), W / PHI];
  const ysGolden = [H / (PHI * PHI), H / PHI];
  const goldenPoints: { x: number; y: number }[] = [];
  for (const gy of ysGolden) {
    for (const gx of xs) {
      goldenPoints.push({ x: gx, y: gy });
    }
  }

  // Diagonales de construcción (capa canon): 2 diagonales + 2 recíprocas a medias
  const diagonals: Diagonal[] = [
    { x1: 0, y1: 0, x2: W, y2: H },
    { x1: W, y1: 0, x2: 0, y2: H },
    { x1: 0, y1: 0, x2: W, y2: H / 2 },
    { x1: W, y1: 0, x2: 0, y2: H / 2 },
  ];

  return {
    meta: {
      label: request.label ?? "svggrid",
      unit,
      width: W,
      height: H,
      ratio: request.ratio,
      scale: request.scale,
      baseSize: request.baseSize,
      leadingRatio,
      dpi,
    },
    page: { width: W, height: H },
    margins,
    content,
    columns: { count: columns, gutter, width: colWidth, lanes: columnLanes },
    rows: { count: rows, gap: rowGap, height: rowHeight, lanes: rowLanes },
    baseline: { leadingPt, leading, count, ys },
    typeScale,
    goldenPoints,
    diagonals,
  };
}

/** Reporte legible para la consola (redondea solo para mostrar). */
export function describeGrid(model: GridModel): string {
  const u = model.meta.unit;
  const r = (n: number) => String(round(n, 2));
  const M = model.margins;
  const lines: string[] = [
    `FORMATO      ${model.meta.label} · ${r(model.page.width)}×${r(model.page.height)} ${u}`,
    `MÁRGENES     sup ${r(M.top)} · der ${r(M.right)} · inf ${r(M.bottom)} · izq ${r(M.left)} ${u}  (ratio ${model.meta.ratio})`,
    `CAJA         ${r(model.content.width)}×${r(model.content.height)} ${u}  (origen ${r(model.content.x)},${r(model.content.y)})`,
    `COLUMNAS     ${model.columns.count} × ${r(model.columns.width)} ${u} · gutter ${r(model.columns.gutter)} ${u}`,
  ];
  if (model.rows.count > 0) {
    lines.push(
      `FILAS        ${model.rows.count} × ${r(model.rows.height)} ${u} · gap ${r(model.rows.gap)} ${u}`,
    );
  }
  lines.push(
    `BASELINE     ${r(model.baseline.leadingPt)}pt (${r(model.baseline.leading)} ${u}) · ${model.baseline.count} medianiles`,
  );
  const first = model.typeScale[0];
  const last = model.typeScale[model.typeScale.length - 1];
  if (first && last) {
    lines.push(
      `ESCALA       ${model.meta.scale} · base ${r(model.meta.baseSize)}pt · ${first.name} ${r(first.pt)}pt → ${last.name} ${r(last.pt)}pt`,
    );
  }
  const toMM = (v: number) => (u === "mm" ? v : pxToMm(v, 72));
  const w72 = u === "mm" ? mmToPx(model.page.width, 72) : model.page.width;
  const h72 = u === "mm" ? mmToPx(model.page.height, 72) : model.page.height;
  const dpi = model.meta.dpi;
  const wdpi = round(mmToPx(toMM(model.page.width), dpi), 2);
  const hdpi = round(mmToPx(toMM(model.page.height), dpi), 2);
  lines.push(
    `PÍXELES      @72: ${r(w72)}×${r(h72)} · @${dpi}: ${wdpi}×${hdpi} (${round(toMM(model.page.width), 1)}×${round(toMM(model.page.height), 1)} mm)`,
  );
  return lines.join("\n");
}

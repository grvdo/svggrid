/** Unidades soportadas. `px` se interpreta a 72 ppi → 1 px = 1 pt (DTP). */
export type Unit = "mm" | "px";

export type RatioPreset = "golden" | "swiss" | "editorial" | "van-de-graaf";

export type ScaleName =
  | "golden"
  | "fifth"
  | "fourth"
  | "third"
  | "minor"
  | "second"
  | "sqrt2";

/** Márgenes en la unidad del documento. */
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Carril (columna o fila): posición absoluta y tamaño, en unidad del documento. */
export interface Lane {
  pos: number;
  size: number;
}

export interface GridRequest {
  width: number;
  height: number;
  unit: Unit;
  columns: number;
  rows: number;
  ratio: RatioPreset;
  gutter?: number;
  rowGap?: number;
  /** Cuerpo base en pt (≈ px en modo pantalla). */
  baseSize: number;
  scale: ScaleName;
  leadingRatio?: number;
  marginScale?: number;
  dpi?: number;
  label?: string;
}

export interface TypeScaleStep {
  step: number;
  name: string;
  pt: number;
  mm: number;
  px72: number;
  pxDpi: number;
}

export interface Diagonal {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Resultado del motor: toda la geometría, sin redondear, en unidad del documento. */
export interface GridModel {
  meta: {
    label: string;
    unit: Unit;
    width: number;
    height: number;
    ratio: RatioPreset;
    scale: ScaleName;
    baseSize: number;
    leadingRatio: number;
    dpi: number;
  };
  page: { width: number; height: number };
  margins: Margins;
  content: Box;
  columns: { count: number; gutter: number; width: number; lanes: Lane[] };
  rows: { count: number; gap: number; height: number; lanes: Lane[] };
  baseline: { leadingPt: number; leading: number; count: number; ys: number[] };
  typeScale: TypeScaleStep[];
  goldenPoints: { x: number; y: number }[];
  diagonals: Diagonal[];
}

export interface PageFormat {
  name: string;
  width: number;
  height: number;
  note?: string;
  /** Si el formato es nativo en pantalla, sus dimensiones en px. */
  px?: { width: number; height: number };
}

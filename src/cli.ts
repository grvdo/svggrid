#!/usr/bin/env node
import { Command } from "commander";
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { exportToSVG, type LayerToggles } from "./exporters/svgExporter.js";
import {
  FORMATS,
  PX_FORMAT_RE,
  RATIO_PRESETS,
  SCALE_RATIOS,
  findFormat,
} from "./math/constants.js";
import { computeGrid, describeGrid } from "./math/gridEngine.js";
import { mmToPx, round } from "./math/units.js";
import { startPreview } from "./preview/server.js";
import { VERSION } from "./version.js";
import type { GridRequest, RatioPreset, ScaleName, Unit } from "./types.js";

function die(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function toNum(value: string, flag: string): number {
  const n = Number(value);
  if (!Number.isFinite(n)) die(`valor no numérico para ${flag}: "${value}"`);
  return n;
}

function pickEnum<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
  flag: string,
): T {
  const v = (value ?? fallback).toLowerCase();
  if (!(allowed as readonly string[]).includes(v)) {
    die(`valor inválido para ${flag}: "${value}" (opciones: ${allowed.join(", ")})`);
  }
  return v as T;
}

interface Dims {
  width: number;
  height: number;
  unit: Unit;
  label: string;
}

/** Resuelve dimensiones: --width/--height > WxH(px) > formato nominal. */
function resolveDims(opts: {
  format?: string;
  width?: number;
  height?: number;
  unit?: string;
}): Dims {
  if (opts.width !== undefined || opts.height !== undefined) {
    if (opts.width === undefined || opts.height === undefined) {
      die("usa --width y --height juntos, o bien --format");
    }
    if (!Number.isFinite(opts.width) || !Number.isFinite(opts.height) || opts.width <= 0 || opts.height <= 0) {
      die("las dimensiones deben ser números positivos y finitos");
    }
    if (opts.unit !== undefined && opts.unit !== "mm" && opts.unit !== "px") {
      die("--unit debe ser mm o px");
    }
    const unit: Unit = opts.unit === "px" ? "px" : "mm";
    return {
      width: opts.width,
      height: opts.height,
      unit,
      label: `custom ${round(opts.width, 1)}×${round(opts.height, 1)} ${unit}`,
    };
  }
  const fmt = opts.format ?? "A4";
  const pxm = PX_FORMAT_RE.exec(fmt);
  if (pxm) {
    return { width: Number(pxm[1]), height: Number(pxm[2]), unit: "px", label: fmt };
  }
  const f = findFormat(fmt);
  if (!f) {
    die(
      `formato desconocido: "${fmt}" — usa uno de: ${FORMATS.map((x) => x.name).join(", ")}, ` +
        `WxH en px (p. ej. 1080x1350) o --width/--height`,
    );
  }
  if (f.px) {
    return { width: f.px.width, height: f.px.height, unit: "px", label: f.name };
  }
  return { width: f.width, height: f.height, unit: "mm", label: f.name };
}

function openBrowser(url: string): void {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {
  }
}

const program = new Command();

program
  .name("svggrid")
  .description("Sistemas reticulares paramétricos → plantillas SVG para Illustrator/Figma")
  .version(VERSION);

program
  .command("generate")
  .alias("g")
  .description("genera una plantilla SVG de retícula")
  .option("-F, --format <name>", "formato: A3|A4|A5|A6|letter|tabloid|1080x1080|1080x1350|WxH(px)", "A4")
  .option("-W, --width <n>", "ancho custom", (v: string) => toNum(v, "--width"))
  .option("-H, --height <n>", "alto custom", (v: string) => toNum(v, "--height"))
  .option("-u, --unit <unit>", "unidad de --width/--height: mm|px", "mm")
  .option("-c, --columns <n>", "número de columnas", (v: string) => toNum(v, "--columns"), 12)
  .option("-r, --rows <n>", "número de filas (0 = sin filas)", (v: string) => toNum(v, "--rows"), 0)
  .option("--gutter <n>", "gutter entre columnas (defecto: automático = 2% de la caja)", (v: string) => toNum(v, "--gutter"))
  .option("--row-gap <n>", "gutter entre filas (defecto: el gutter de columnas)", (v: string) => toNum(v, "--row-gap"))
  .option("-p, --ratio <name>", "preset de márgenes: golden|swiss|editorial|van-de-graaf", "golden")
  .option("-b, --base <pt>", "cuerpo tipográfico base en pt", (v: string) => toNum(v, "--base"), 12)
  .option("-s, --scale <name>", "escala modular: golden|fifth|fourth|third|minor|second|sqrt2", "golden")
  .option("--leading <x>", "interlineado como múltiplo del cuerpo", (v: string) => toNum(v, "--leading"), 1.5)
  .option("--margin-scale <x>", "multiplicador de los márgenes del preset", (v: string) => toNum(v, "--margin-scale"), 1)
  .option("--dpi <n>", "DPI de referencia para conversiones a px", (v: string) => toNum(v, "--dpi"), 300)
  .option("--canon", "dibujar la capa de diagonales de construcción", false)
  .option("-o, --out <file>", "ruta del SVG de salida")
  .action(async (opts) => {
    const dims = resolveDims(opts);
    const ratio = pickEnum(opts.ratio, RATIO_PRESETS, "golden", "--ratio");
    const scale = pickEnum(
      opts.scale,
      Object.keys(SCALE_RATIOS) as ScaleName[],
      "golden",
      "--scale",
    );
    const columns = Math.min(48, Math.max(1, Math.round(opts.columns)));
    const rows = Math.min(48, Math.max(0, Math.round(opts.rows)));

    const req: GridRequest = {
      ...dims,
      columns,
      rows,
      ratio,
      gutter: opts.gutter,
      rowGap: opts.rowGap,
      baseSize: opts.base,
      scale,
      leadingRatio: opts.leading,
      marginScale: opts.marginScale,
      dpi: opts.dpi,
    };

    const model = computeGrid(req);
    const layers: LayerToggles = { canon: opts.canon === true };
    const svg = exportToSVG(model, { layers });

    const out =
      opts.out ?? `svggrid-${dims.label.replace(/[^\w.-]+/g, "-")}-${columns}col-${ratio}.svg`;
    await writeFile(out, svg, "utf8");

    console.log(describeGrid(model));
    console.log(`\n✔ plantilla escrita → ${out} (${svg.length} bytes)`);
    console.log("  capas SVG: lienzo, margenes, columnas" + (rows > 0 ? ", filas" : "") + ", linea-base-tipografica, puntos-aureos" + (opts.canon ? ", canon" : ""));
  });

program
  .command("preview")
  .alias("p")
  .description("levanta el previsualizador web con recarga en vivo")
  .option("--port <n>", "puerto HTTP", (v: string) => toNum(v, "--port"), 4173)
  .option("--host <host>", "interfaz de escucha", "127.0.0.1")
  .option("--no-open", "no abrir el navegador automáticamente")
  .action(async (opts) => {
    const handle = await startPreview({ port: opts.port, host: opts.host });
    console.log(`◉ svggrid preview v${VERSION} → ${handle.url}`);
    console.log("  sliders en vivo · botón «Descargar SVG» · Ctrl+C para detener");
    if (opts.open) openBrowser(handle.url);
    process.on("SIGINT", () => {
      void handle.close().then(() => process.exit(0));
    });
  });

program
  .command("formats")
  .alias("f")
  .description("tabla de formatos integrados en mm y px")
  .action(() => {
    console.table(
      FORMATS.map((f) => ({
        formato: f.name,
        mm: `${f.width}×${f.height}`,
        "px@72": `${round(mmToPx(f.width, 72), 1)}×${round(mmToPx(f.height, 72), 1)}`,
        "px@300": `${round(mmToPx(f.width, 300), 0)}×${round(mmToPx(f.height, 300), 0)}`,
        nota: f.note ?? "",
      })),
    );
    console.log("\nTruco: --format 1080x1350 interpreta WxH como píxeles @72ppi.");
  });

program
  .command("scales")
  .description("tabla de escalas modulares tipográficas (base 12 pt de muestra)")
  .action(() => {
    console.table(
      Object.entries(SCALE_RATIOS).map(([name, r]) => ({
        escala: name,
        ratio: round(r, 4),
        caption: round((12 * r) ** -1, 2),
        body: 12,
        h1: round(12 * r ** 5, 2),
      })),
    );
  });

program
  .parseAsync(process.argv)
  .catch((err: unknown) => {
    console.error("✗", err instanceof Error ? err.message : err);
    process.exit(1);
  });

import { afterAll, describe, expect, it } from "vitest";
import { parseParams, startPreview } from "../src/preview/server.js";

const handle = await startPreview({ port: 0 });
afterAll(async () => {
  await handle.close();
});

describe("parseParams", () => {
  it("mapea la query al GridRequest con clamps", () => {
    const sp = new URLSearchParams("fmt=A4&cols=12&rows=8&gutter=4&ratio=swiss&base=10");
    const { req } = parseParams(sp);
    expect(req.width).toBe(210);
    expect(req.columns).toBe(12);
    expect(req.rows).toBe(8);
    expect(req.gutter).toBe(4);
    expect(req.ratio).toBe("swiss");
    expect(req.baseSize).toBe(10);
  });

  it("fmt=1080x1350 activa modo px; gutter 0 = automático", () => {
    const { req } = parseParams(new URLSearchParams("fmt=1080x1350&cols=3&gutter=0"));
    expect(req.unit).toBe("px");
    expect(req.width).toBe(1080);
    expect(req.gutter).toBeUndefined();
  });

  it("rechaza formatos, presets y valores numéricos inválidos", () => {
    expect(() => parseParams(new URLSearchParams("fmt=desconocido"))).toThrow(/Formato desconocido/);
    expect(() => parseParams(new URLSearchParams("ratio=fantasia"))).toThrow(/Ratio desconocido/);
    expect(() => parseParams(new URLSearchParams("scale=fantasia"))).toThrow(/Escala desconocida/);
    expect(() => parseParams(new URLSearchParams("cols=nan"))).toThrow(/numérico/);
  });
});

describe("servidor de preview", () => {
  it("sirve la UI en /", async () => {
    const res = await fetch(handle.url);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toContain("SVGGRID");
  });

  it("sirve el SVG regenerado con las capas pedidas", async () => {
    const res = await fetch(
      handle.url + "grid.svg?fmt=A4&cols=12&rows=8&gutter=4&ratio=swiss&c=1&r=0",
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("image/svg+xml");
    const svg = await res.text();
    expect(svg).toContain('<g id="columnas">');
    expect(svg).not.toContain('<g id="filas">'); // capa desactivada por r=0
    expect(svg).toContain('width="210mm"');
  });

  it("sirve métricas JSON coherentes con el motor", async () => {
    const res = await fetch(handle.url + "metrics.json?fmt=A4&cols=12&ratio=swiss&gutter=4");
    const m = (await res.json()) as {
      page: { w: number; h: number };
      columns: { count: number };
      baseline: { count: number };
      px72: { w: number };
    };
    expect(m.page.w).toBe(210);
    expect(m.page.h).toBe(297);
    expect(m.columns.count).toBe(12);
    expect(m.px72.w).toBeCloseTo(595.28, 1);
    expect(m.baseline.count).toBe(41);
  });

  it("responde 400 a parámetros inválidos", async () => {
    const res = await fetch(handle.url + "grid.svg?fmt=desconocido");
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Formato desconocido");
  });

  it("healthz responde ok y rutas desconocidas dan 404", async () => {
    expect(await (await fetch(handle.url + "healthz")).text()).toBe("ok");
    expect((await fetch(handle.url + "nope")).status).toBe(404);
  });
});

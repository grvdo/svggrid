import http from "node:http";
import type { AddressInfo } from "node:net";
import type { GridModel, GridRequest, RatioPreset, ScaleName, Unit } from "../types.js";
import type { LayerToggles } from "../exporters/svgExporter.js";
import { exportToSVG } from "../exporters/svgExporter.js";
import {
  FORMATS,
  PX_FORMAT_RE,
  RATIO_PRESETS,
  SCALE_RATIOS,
  findFormat,
} from "../math/constants.js";
import { ENGINE_DEFAULTS, computeGrid } from "../math/gridEngine.js";
import { mmToPx, pxToMm, round } from "../math/units.js";
import { VERSION } from "../version.js";

export interface PreviewHandle {
  url: string;
  port: number;
  close(): Promise<void>;
}

export interface PreviewOptions {
  port?: number;
  host?: string;
}

const HTML = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>svggrid · previsualizador reticular</title>
<style>
  :root{
    --bg:#101014; --panel:#17171c; --line:#26262e; --ink:#e8e8ea;
    --muted:#9a9aa3; --accent:#ff4d00;
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui,"Segoe UI",sans-serif}
  header{display:flex;align-items:baseline;gap:14px;padding:13px 20px;border-bottom:1px solid var(--line)}
  header h1{font-size:15px;letter-spacing:.16em;margin:0;font-weight:700}
  header .tag{color:var(--muted);font-size:12px}
  main{display:grid;grid-template-columns:290px minmax(0,1fr) 300px;min-height:calc(100vh - 49px)}
  #panel{border-right:1px solid var(--line);padding:14px;overflow:auto}
  #metrics{border-left:1px solid var(--line);padding:16px;overflow:auto;font-family:ui-monospace,Consolas,monospace;font-size:12px}
  #stage{padding:22px;display:flex;flex-direction:column;align-items:center;gap:12px;
    background-image:radial-gradient(#1d1d24 1px,transparent 1px);background-size:22px 22px}
  #canvas{width:100%;max-width:800px;filter:drop-shadow(0 14px 40px rgba(0,0,0,.55))}
  #err{color:#ff6b6b;font-family:ui-monospace,monospace;font-size:12px;min-height:16px}
  fieldset{border:1px solid var(--line);border-radius:8px;margin:0 0 12px;padding:10px 12px}
  legend{padding:0 6px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent)}
  label.row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:9px 0 3px;font-size:12px;color:var(--muted)}
  label.row .val{color:var(--ink);font-family:ui-monospace,monospace}
  input[type=range]{width:100%;accent-color:var(--accent)}
  select,input[type=number]{background:#0d0d11;border:1px solid var(--line);color:var(--ink);border-radius:6px;padding:5px 8px;font:inherit;width:100%}
  .chk{display:flex;gap:6px 12px;flex-wrap:wrap}
  .chk label{display:flex;gap:5px;align-items:center;font-size:12px;color:var(--muted);cursor:pointer}
  .chk input{accent-color:var(--accent)}
  button{background:var(--accent);border:0;color:#000;font-weight:700;padding:9px 14px;border-radius:8px;cursor:pointer;width:100%;letter-spacing:.04em}
  button.ghost{background:transparent;border:1px solid var(--line);color:var(--ink);font-weight:500;margin-top:8px}
  #metrics h3{margin:0 0 10px;font-size:13px;letter-spacing:.08em;color:var(--accent)}
  .kv{display:flex;justify-content:space-between;gap:8px;border-bottom:1px dashed var(--line);padding:3px 0}
  .kv span{color:var(--muted)} .kv b{font-weight:600;color:var(--ink);text-align:right}
  table{width:100%;border-collapse:collapse;margin-top:10px}
  td,th{border-bottom:1px solid var(--line);padding:4px 6px;text-align:right;font-size:11px}
  th{color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.08em}
  td:first-child,th:first-child{text-align:left}
  #legend{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;font-size:11px;color:var(--muted)}
  #legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;vertical-align:-1px}
</style>
</head>
<body>
<header>
  <h1>SVGGRID</h1>
  <span class="tag">previsualizador reticular · v${VERSION}</span>
  <span class="tag">mueve los sliders — el SVG se regenera en vivo</span>
</header>
<main>
  <aside id="panel">
    <fieldset>
      <legend>Formato</legend>
      <select id="fmt">
        <option value="A4">A4 · 210×297 mm</option>
        <option value="A5">A5 · 148×210 mm</option>
        <option value="A3">A3 · 297×420 mm</option>
        <option value="letter">Letter · 8.5×11 in</option>
        <option value="tabloid">Tabloid · 11×17 in</option>
        <option value="1080x1350">1080×1350 px (vertical)</option>
        <option value="1080x1080">1080×1080 px</option>
        <option value="custom">Personalizado…</option>
      </select>
      <div id="customFields" style="display:none;margin-top:8px">
        <label class="row">ancho</label>
        <input type="number" id="cw" value="210" min="5" max="5000" step="1">
        <label class="row">alto</label>
        <input type="number" id="ch" value="297" min="5" max="5000" step="1">
        <label class="row">unidad</label>
        <select id="cunit">
          <option value="mm">mm (imprenta)</option>
          <option value="px">px @72ppi (pantalla)</option>
        </select>
      </div>
    </fieldset>
    <fieldset>
      <legend>Estructura</legend>
      <label class="row">columnas <span class="val" id="colsVal">12</span></label>
      <input type="range" id="cols" min="1" max="24" step="1" value="12">
      <label class="row">filas <span class="val" id="rowsVal">0</span></label>
      <input type="range" id="rows" min="0" max="24" step="1" value="0">
      <label class="row" title="0 = gutter automático (2% de la caja)">gutter <span class="val" id="gutterVal">auto</span></label>
      <input type="range" id="gutter" min="0" max="40" step="0.5" value="0">
    </fieldset>
    <fieldset>
      <legend>Márgenes</legend>
      <label class="row">preset</label>
      <select id="ratio">
        <option value="golden">Áureo (φ = 1.618)</option>
        <option value="swiss">Suizo (Müller-Brockmann)</option>
        <option value="editorial">Editorial (revista)</option>
        <option value="van-de-graaf">Canon de Van de Graaf</option>
      </select>
      <label class="row">escala de márgenes <span class="val" id="mscaleVal">×1</span></label>
      <input type="range" id="mscale" min="0.4" max="2.5" step="0.05" value="1">
    </fieldset>
    <fieldset>
      <legend>Tipografía</legend>
      <label class="row">cuerpo base <span class="val" id="baseVal">12 pt</span></label>
      <input type="range" id="base" min="6" max="36" step="0.5" value="12">
      <label class="row">interlineado <span class="val" id="leadVal">×1.5</span></label>
      <input type="range" id="lead" min="1.1" max="2.4" step="0.05" value="1.5">
      <label class="row">escala modular</label>
      <select id="scale">
        <option value="golden">Áurea · φ 1.618</option>
        <option value="fifth">Quinta · 1.5</option>
        <option value="fourth">Cuarta · 1.333</option>
        <option value="third">Tercera mayor · 1.25</option>
        <option value="minor">Tercera menor · 1.2</option>
        <option value="second">Segunda mayor · 1.125</option>
        <option value="sqrt2">Razón √2 · 1.414</option>
      </select>
    </fieldset>
    <fieldset>
      <legend>Capas</legend>
      <div class="chk">
        <label><input type="checkbox" id="lay_m" checked> márgenes</label>
        <label><input type="checkbox" id="lay_c" checked> columnas</label>
        <label><input type="checkbox" id="lay_r" checked> filas</label>
        <label><input type="checkbox" id="lay_b" checked> baseline</label>
        <label><input type="checkbox" id="lay_g" checked> puntos áureos</label>
        <label><input type="checkbox" id="canon"> canon</label>
      </div>
    </fieldset>
    <button id="download">↓ Descargar SVG</button>
    <button class="ghost" id="reset">Restablecer</button>
  </aside>

  <section id="stage">
    <div id="canvas"></div>
    <div id="err"></div>
    <div id="legend">
      <span><i style="background:#FF00FF"></i>márgenes</span>
      <span><i style="background:#00AEEF"></i>columnas</span>
      <span><i style="background:#00A651"></i>filas</span>
      <span><i style="background:#FF3B30"></i>baseline</span>
      <span><i style="background:#FF9500"></i>puntos áureos</span>
      <span><i style="background:#9A9AA3"></i>canon</span>
    </div>
  </section>

  <aside id="metrics"></aside>
</main>
<script>
(function(){
  "use strict";
  function $(id){return document.getElementById(id);}
  function n2(x){return String(Math.round(x*100)/100);}
  function setVal(id,txt){var el=$(id+"Val");if(el)el.textContent=txt;}
  var lastSvg=""; var timer=null;

  function syncLabels(){
    setVal("cols",$("cols").value);
    setVal("rows",$("rows").value);
    setVal("gutter",parseFloat($("gutter").value)===0?"auto":n2(parseFloat($("gutter").value)));
    setVal("mscale","×"+n2(parseFloat($("mscale").value)));
    setVal("base",n2(parseFloat($("base").value))+" pt");
    setVal("lead","×"+n2(parseFloat($("lead").value)));
  }

  function params(){
    var p=new URLSearchParams();
    var f=$("fmt").value;
    p.set("fmt",f);
    if(f==="custom"){
      p.set("w",$("cw").value);
      p.set("h",$("ch").value);
      p.set("unit",$("cunit").value);
    }
    p.set("cols",$("cols").value);
    p.set("rows",$("rows").value);
    p.set("gutter",$("gutter").value);
    p.set("ratio",$("ratio").value);
    p.set("mscale",$("mscale").value);
    p.set("base",$("base").value);
    p.set("lead",$("lead").value);
    p.set("scale",$("scale").value);
    p.set("m",$("lay_m").checked?"1":"0");
    p.set("c",$("lay_c").checked?"1":"0");
    p.set("r",$("lay_r").checked?"1":"0");
    p.set("b",$("lay_b").checked?"1":"0");
    p.set("g",$("lay_g").checked?"1":"0");
    p.set("canon",$("canon").checked?"1":"0");
    return p;
  }

  function kv(k,v){return '<div class="kv"><span>'+k+'</span><b>'+v+"</b></div>";}

  function renderMetrics(m){
    var h="";
    h+="<h3>"+m.label+"</h3>";
    h+=kv("página ("+m.unit+")",n2(m.page.w)+" × "+n2(m.page.h));
    h+=kv("página (mm)",n2(m.mm.w)+" × "+n2(m.mm.h));
    h+=kv("página (px @72)",n2(m.px72.w)+" × "+n2(m.px72.h));
    h+=kv("página (px @"+m.dpi+")",n2(m.pxDpi.w)+" × "+n2(m.pxDpi.h));
    h+=kv("caja ("+m.unit+")",n2(m.content.w)+" × "+n2(m.content.h));
    h+=kv("márgenes","T "+n2(m.margins.top)+" · R "+n2(m.margins.right)+" · B "+n2(m.margins.bottom)+" · L "+n2(m.margins.left));
    h+=kv("columnas",m.columns.count+" × "+n2(m.columns.width)+" (g "+n2(m.columns.gutter)+")");
    if(m.rows.count>0){h+=kv("filas",m.rows.count+" × "+n2(m.rows.height)+" (g "+n2(m.rows.gap)+")");}
    h+=kv("interlineado",m.baseline.leadingPt+" pt = "+n2(m.baseline.leading)+" "+m.unit);
    h+=kv("medianiles",m.baseline.count+" líneas");
    h+='<table><tr><th>paso</th><th>pt</th><th>mm</th><th>px@72</th><th>px@'+m.dpi+"</th></tr>";
    m.typeScale.forEach(function(s){
      h+="<tr><td>"+s.name+"</td><td>"+s.pt+"</td><td>"+s.mm+"</td><td>"+s.px72+"</td><td>"+s.pxDpi+"</td></tr>";
    });
    h+="</table>";
    h+=kv("puntos áureos x",m.golden.xs.map(n2).join(" / "));
    h+=kv("puntos áureos y",m.golden.ys.map(n2).join(" / "));
    $("metrics").innerHTML=h;
  }

  function render(){
    var p=params();
    fetch("/grid.svg?"+p.toString(),{cache:"no-store"})
      .then(function(r){if(!r.ok){throw new Error("HTTP "+r.status);}return r.text();})
      .then(function(svg){
        lastSvg=svg;
        var box=$("canvas");
        box.innerHTML=svg;
        var el=box.querySelector("svg");
        if(el){
          el.removeAttribute("width");
          el.removeAttribute("height");
          el.style.width="100%";
          el.style.height="auto";
          el.style.display="block";
        }
        $("err").textContent="";
      })
      .catch(function(e){$("err").textContent="error: "+e.message;});
    fetch("/metrics.json?"+p.toString(),{cache:"no-store"})
      .then(function(r){return r.json();})
      .then(renderMetrics)
      .catch(function(){});
  }

  function schedule(){
    if(timer){clearTimeout(timer);}
    timer=setTimeout(render,70);
  }

  ["cols","rows","gutter","mscale","base","lead"].forEach(function(id){
    $(id).addEventListener("input",function(){syncLabels();schedule();});
  });
  ["fmt","ratio","scale","cunit","cw","ch","lay_m","lay_c","lay_r","lay_b","lay_g","canon"].forEach(function(id){
    $(id).addEventListener("change",schedule);
  });
  $("fmt").addEventListener("change",function(){
    $("customFields").style.display=$("fmt").value==="custom"?"block":"none";
  });

  $("download").addEventListener("click",function(){
    if(!lastSvg){return;}
    var blob=new Blob([lastSvg],{type:"image/svg+xml;charset=utf-8"});
    var a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download="svggrid-"+$("fmt").value+"-"+$("cols").value+"col.svg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
  });
  $("reset").addEventListener("click",function(){location.href="/";});

  (function init(){
    var q=new URLSearchParams(location.search);
    if(q.toString()){
      var map={fmt:"fmt",cols:"cols",rows:"rows",gutter:"gutter",ratio:"ratio",mscale:"mscale",base:"base",lead:"lead",scale:"scale",unit:"cunit",w:"cw",h:"ch"};
      Object.keys(map).forEach(function(k){
        var v=q.get(k);
        if(v!==null&&$(map[k])){$(map[k]).value=v;}
      });
      ["m","c","r","b","g"].forEach(function(k){
        var v=q.get(k);
        if(v!==null){$("lay_"+k).checked=(v==="1");}
      });
      var cn=q.get("canon");
      if(cn!==null){$("canon").checked=(cn==="1");}
      if(q.get("fmt")==="custom"){$("customFields").style.display="block";}
    }
    syncLabels();
    render();
  })();
})();
</script>
</body>
</html>`;

function numParam(sp: URLSearchParams, key: string, fallback: number, min: number, max: number): number {
  const raw = sp.get(key);
  if (raw === null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new TypeError(`El parámetro ${key} debe ser numérico.`);
  return Math.min(max, Math.max(min, value));
}

export interface ParsedPreview {
  req: GridRequest;
  layers: LayerToggles;
}

export function parseParams(sp: URLSearchParams): ParsedPreview {
  const fmtRaw = sp.get("fmt") ?? "A4";
  let width: number;
  let height: number;
  let unit: Unit;
  let label = fmtRaw;
  if (fmtRaw === "custom") {
    width = numParam(sp, "w", 210, 5, 5000);
    height = numParam(sp, "h", 297, 5, 5000);
    const unitRaw = sp.get("unit") ?? "mm";
    if (unitRaw !== "mm" && unitRaw !== "px") throw new TypeError("El parámetro unit debe ser mm o px.");
    unit = unitRaw;
    label = `custom ${round(width, 1)}×${round(height, 1)} ${unit}`;
  } else {
    const pxm = PX_FORMAT_RE.exec(fmtRaw);
    const format = findFormat(fmtRaw);
    if (pxm) {
      width = Number(pxm[1]); height = Number(pxm[2]); unit = "px";
    } else if (format) {
      width = format.px?.width ?? format.width;
      height = format.px?.height ?? format.height;
      unit = format.px ? "px" : "mm";
      label = format.name;
    } else {
      throw new TypeError(`Formato desconocido: ${fmtRaw}.`);
    }
  }
  const ratioRaw = sp.get("ratio") ?? "golden";
  const scaleRaw = sp.get("scale") ?? "golden";
  if (!(RATIO_PRESETS as readonly string[]).includes(ratioRaw)) throw new TypeError(`Ratio desconocido: ${ratioRaw}.`);
  if (!Object.hasOwn(SCALE_RATIOS, scaleRaw)) throw new TypeError(`Escala desconocida: ${scaleRaw}.`);
  const req: GridRequest = {
    width, height, unit,
    columns: Math.round(numParam(sp, "cols", ENGINE_DEFAULTS.columns, 1, 48)),
    rows: Math.round(numParam(sp, "rows", 0, 0, 48)),
    ratio: ratioRaw as RatioPreset,
    gutter: numParam(sp, "gutter", 0, 0, 400) || undefined,
    baseSize: numParam(sp, "base", ENGINE_DEFAULTS.baseSize, 4, 72),
    scale: scaleRaw as ScaleName,
    leadingRatio: numParam(sp, "lead", ENGINE_DEFAULTS.leadingRatio, 1, 3),
    marginScale: numParam(sp, "mscale", 1, 0.3, 3),
    dpi: numParam(sp, "dpi", ENGINE_DEFAULTS.dpi, 72, 1200),
    label,
  };
  const flag = (key: string): boolean => {
    const value = sp.get(key);
    if (value === null || value === "1") return true;
    if (value === "0") return false;
    throw new TypeError(`La capa ${key} debe ser 0 o 1.`);
  };
  const canon = sp.get("canon");
  if (canon !== null && canon !== "0" && canon !== "1") throw new TypeError("La capa canon debe ser 0 o 1.");
  const layers: LayerToggles = {
    margenes: flag("m"), columnas: flag("c"), filas: flag("r"),
    "linea-base-tipografica": flag("b"), "puntos-aureos": flag("g"), canon: canon === "1",
  };
  return { req, layers };
}

function metricsJson(model: GridModel, dpi: number) {
  const isMM = model.meta.unit === "mm";
  const toMM = (v: number) => (isMM ? v : pxToMm(v, 72));
  const doc = (v: number) => round(v, 2);
  const mmW = round(toMM(model.page.width), 2);
  const mmH = round(toMM(model.page.height), 2);
  return {
    label: model.meta.label,
    unit: model.meta.unit,
    dpi,
    page: { w: doc(model.page.width), h: doc(model.page.height) },
    mm: { w: mmW, h: mmH },
    px72: {
      w: round(isMM ? mmToPx(mmW, 72) : model.page.width, 2),
      h: round(isMM ? mmToPx(mmH, 72) : model.page.height, 2),
    },
    pxDpi: { w: round(mmToPx(mmW, dpi), 2), h: round(mmToPx(mmH, dpi), 2) },
    content: {
      x: doc(model.content.x),
      y: doc(model.content.y),
      w: doc(model.content.width),
      h: doc(model.content.height),
    },
    margins: {
      top: doc(model.margins.top),
      right: doc(model.margins.right),
      bottom: doc(model.margins.bottom),
      left: doc(model.margins.left),
    },
    columns: {
      count: model.columns.count,
      width: doc(model.columns.width),
      gutter: doc(model.columns.gutter),
    },
    rows: {
      count: model.rows.count,
      height: doc(model.rows.height),
      gap: doc(model.rows.gap),
    },
    baseline: {
      leadingPt: round(model.baseline.leadingPt, 2),
      leading: doc(model.baseline.leading),
      count: model.baseline.count,
    },
    typeScale: model.typeScale.map((s) => ({
      step: s.step,
      name: s.name,
      pt: round(s.pt, 2),
      mm: round(s.mm, 2),
      px72: round(s.px72, 2),
      pxDpi: round(s.pxDpi, 1),
    })),
    golden: {
      xs: [...new Set(model.goldenPoints.map((p) => doc(p.x)))],
      ys: [...new Set(model.goldenPoints.map((p) => doc(p.y)))],
    },
  };
}

/** Levanta el previsualizador local (node:http puro, sin dependencias). */
export async function startPreview(options: PreviewOptions = {}): Promise<PreviewHandle> {
  const requestedPort = options.port ?? 4173;
  const host = options.host ?? "127.0.0.1";

  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (url.pathname === "/") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
        });
        res.end(HTML);
        return;
      }
      if (url.pathname === "/grid.svg") {
        const parsed = parseParams(url.searchParams);
        const model = computeGrid(parsed.req);
        const svg = exportToSVG(model, { layers: parsed.layers });
        res.writeHead(200, {
          "content-type": "image/svg+xml; charset=utf-8",
          "cache-control": "no-store",
        });
        res.end(svg);
        return;
      }
      if (url.pathname === "/metrics.json") {
        const parsed = parseParams(url.searchParams);
        const model = computeGrid(parsed.req);
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        });
        res.end(JSON.stringify(metricsJson(model, parsed.req.dpi ?? 300)));
        return;
      }
      if (url.pathname === "/healthz") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("ok");
        return;
      }
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("404 — ruta no encontrada");
    } catch (err) {
      const isInputError = err instanceof TypeError || err instanceof RangeError;
      res.writeHead(isInputError ? 400 : 500, { "content-type": "text/plain; charset=utf-8" });
      res.end(isInputError ? err.message : "Error interno del servidor.");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(requestedPort, host, () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const port = requestedPort === 0 ? addr.port : requestedPort;

  return {
    url: `http://${host}:${port}/`,
    port,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
    },
  };
}

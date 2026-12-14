# svggrid

svggrid genera retículas editoriales como SVG editables, con columnas, márgenes, filas y líneas base calculadas a partir de medidas reales. Lo hice para dejar de dibujar estas guías a mano cada vez que cambia el formato.

## Cómo funciona

El motor calcula la geometría en milímetros o píxeles y entrega un modelo común al exportador SVG. Los presets definen la proporción de márgenes; las escalas modulares calculan tamaños tipográficos. El preview usa el servidor HTTP incluido en Node y regenera el SVG al cambiar sus controles.

## Requisitos e instalación

Necesitas Node.js 18.17 o posterior y npm. Sustituye `TU_USUARIO` por tu usuario de GitHub al clonar el repositorio.

```bash
git clone https://github.com/TU_USUARIO/svggrid.git
cd svggrid
npm ci
npm test
npm run build
```

Para ejecutar la CLI desde el clon, antepón `npm run cli --` a cada comando. Si prefieres instalarla globalmente desde el proyecto, ejecuta `npm link`.

## Uso

Genera un SVG A4 con 12 columnas, 8 filas y proporción suiza:

```bash
npm run cli -- generate --format A4 --columns 12 --rows 8 --ratio swiss --gutter 4 --out revista.svg
```

Genera una retícula para pantalla y abre el preview local en `http://127.0.0.1:4173`:

```bash
npm run cli -- generate --format 1080x1350 --columns 3 --rows 2 --ratio editorial --gutter 24 --out post.svg
npm run preview
```

También puedes consultar formatos y escalas con `npm run cli -- formats` y `npm run cli -- scales`. Las plantillas incluidas en `examples/` se regeneran con `npm run examples`.

## Estructura

```text
src/
  math/        fórmulas, presets y conversiones
  exporters/   salida SVG
  preview/     interfaz y servidor local
  utils/       validación XML
tests/         pruebas unitarias y HTTP
scripts/       generación de ejemplos
examples/      SVGs de muestra
```

El preview escucha en `127.0.0.1:4173` por defecto. Para cambiar puerto u host, consulta `npm run cli -- preview --help`.

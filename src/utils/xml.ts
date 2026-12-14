/**
 * Validador de buena formación XML sin dependencias: comprobación de pila de
 * etiquetas, atributos con comillas, comentarios cerrados y "<" sueltos.
 * Suficiente para garantizar que los SVG exportados son XML válido.
 */
export interface XmlValidation {
  ok: boolean;
  errors: string[];
  tagCount: number;
}

const TAG_RE = /<(\/?)([A-Za-z][\w.:-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g;

export function validateXml(xml: string): XmlValidation {
  const errors: string[] = [];
  let s = xml.trim();

  if (!s.startsWith("<?xml")) errors.push("falta la declaración XML inicial");

  const openComments = (s.match(/<!--/g) ?? []).length;
  const closeComments = (s.match(/-->/g) ?? []).length;
  if (openComments !== closeComments) errors.push("comentarios XML sin cerrar");

  s = s.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "");

  const stack: string[] = [];
  let tags = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  TAG_RE.lastIndex = 0;

  while ((m = TAG_RE.exec(s)) !== null) {
    const between = s.slice(last, m.index);
    if (between.includes("<")) errors.push(`"<" inesperado en el offset ${last}`);
    last = m.index + m[0].length;
    tags++;

    const isClose = m[1] === "/";
    const name = m[2];
    // El grupo de atributos puede haberse comido la barra del autocierre (p. ej. "<rect x="1"/>"):
    // se detecta por el final del propio bloque de atributos.
    const rawAttrs = m[3];
    const selfClosing = /\/\s*$/.test(rawAttrs);
    const attrs = selfClosing ? rawAttrs.slice(0, rawAttrs.lastIndexOf("/")) : rawAttrs;

    if (/=\s*[^"'\s]/.test(attrs)) {
      errors.push(`atributo sin comillas en <${name}>`);
    }

    if (isClose) {
      const top = stack.pop();
      if (top !== name) {
        errors.push(
          `cierre desbalanceado: </${name}> (se esperaba ${top ? `</${top}>` : "nada"})`,
        );
        break;
      }
    } else if (!selfClosing) {
      stack.push(name);
    }
  }

  if (s.slice(last).includes("<")) errors.push("etiqueta malformada al final del documento");
  if (stack.length > 0) errors.push(`etiquetas sin cerrar: ${stack.join(", ")}`);
  if (tags === 0) errors.push("no se encontraron etiquetas");

  return { ok: errors.length === 0, errors, tagCount: tags };
}

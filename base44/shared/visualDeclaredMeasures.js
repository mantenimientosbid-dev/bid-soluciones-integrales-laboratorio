const DIVISOR = { m: 1, cm: 100, mm: 1000 };
const DECIMAL = "(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)";
const MEASUREMENT = `(${DECIMAL})(?:\\s*(mm|cm|m))?`;
const BOUNDARY = "(?:^|[^\\w.,+\\-])";
const PRESERVATION = /\b(?:conserv\w*|prote[gj]\w*|manten\w*|respet\w*)\b/;

export function measureInMeters({ value, unit = "m" }) {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const number = Number(String(value).replace(",", "."));
  return Number.isFinite(number) && number > 0 && Object.hasOwn(DIVISOR, unit)
    ? number / DIVISOR[unit] : undefined;
}

export function interventionClauses(instructions) {
  return String(instructions || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .split(/\.(?=\s|$)|[!?;\n]+|\bpero\b|(?:,\s*|\by\s+)(?=conserv|proteg|manten|respet)/)
    .map((clause) => clause.trim()).filter((clause) => clause && !PRESERVATION.test(clause));
}

export function namedVisualMeasures(clauses) {
  const pattern = new RegExp(`${BOUNDARY}${MEASUREMENT}\\s*(?:de\\s+)?(largo|longitud|profundidad|fondo|ancho|alto|altura)\\b`, "g");
  const values = new Map();
  for (const [, value, unit, label] of clauses.join(" ").matchAll(pattern)) {
    const meters = measureInMeters({ value, unit });
    if (meters !== undefined && !values.has(label)) values.set(label, meters);
  }
  return values;
}

export function furnitureMeasurePair(clauses) {
  const pattern = new RegExp(`${BOUNDARY}${MEASUREMENT}\\s*[x×]\\s*${MEASUREMENT}`);
  for (const clause of clauses) {
    const match = clause.match(pattern);
    if (!match) continue;
    const before = clause.slice(0, match.index);
    const after = clause.slice(match.index + match[0].length);
    // Para el mueble seleccionado, la pareja describe frente y alto. Las parejas
    // mencionadas para otros objetos o una tercera dimensión no se interpretan aquí.
    if ((before && !/\bmueble\b/.test(before)) || (match[2] && !match[4])
      || /^[\w.]|^,\d|^\s*[x×]\s*[.,\d]/.test(after)) continue;
    const width = measureInMeters({ value: match[1], unit: match[2] || match[4] });
    const height = measureInMeters({ value: match[3], unit: match[4] });
    if (width !== undefined && height !== undefined) return { width_m: width, height_m: height };
  }
  return {};
}

import { interventionClauses, measureInMeters, namedVisualMeasures } from "./visualDeclaredMeasures.js";

// Medidas físicas de la barra, independientes de su contorno sobre la foto.
const DIMENSIONS = {
  width_m: ["longitud", "ancho", "ancho_total"],
  depth_m: ["profundidad"],
  height_m: ["altura_barra", "altura_funcional", "altura_total", "altura", "alto"],
};

export const BARRA_MEASURE_KEYS = Object.fromEntries(
  Object.entries(DIMENSIONS).map(([slot, keys]) => [slot, keys[0]]),
);

export function barraMeasure(measurements, slot) {
  return DIMENSIONS[slot].map((key) => measurements.get(key)).find((measure) => (
    measure?.unit && measureInMeters(measure) !== undefined
  ));
}

export { measureInMeters as barraMeasureInMeters };

const STORAGE_OPTIONS = new Set(["abierto", "puertas", "cajones"]);

export function barraMaterialFromInstruction(instructions) {
  return interventionClauses(instructions).some((clause) => /\bbarra\s+(?:de|en)\s+tabla\s*roca\b/.test(clause)) ? "Tablaroca" : "";
}

export function resolveBarraStorage(storage, instructions) {
  if (STORAGE_OPTIONS.has(storage)) return storage;

  // Solo reconocer un cierre que aparece como petición. Las puertas existentes
  // en la foto y las menciones negativas no cambian el hueco abierto.
  const requested = /\b(con|quiero|agrega(?:le)?|pon(?:le)?|coloca(?:le)?|instala(?:le)?|incluye|que (?:lleve|tenga))\s+(?:(?:\d+|una?s?|dos|tres|cuatro|las?|los)\s+)?(puertas?|cajon(?:es)?)\b/g;
  for (const clause of interventionClauses(instructions)) {
    for (const match of clause.matchAll(requested)) {
      const before = clause.slice(0, match.index).split(",").at(-1).trim();
      if (/\b(?:no|sin|evita|tal vez|quizas?|posiblemente)\b/.test(before)) continue;
      if (match[1] === "con" && before && !/\b(?:barra|almacenamiento|interior|frente)\b/.test(before)) continue;
      const after = clause.slice(match.index + match[0].length);
      if (/^\s+(?:existentes?|actuales?|(?:al|[d]?el)\s+(?!almacenamiento\b|interior\b)|(?:a|de)\s+la\s+(?!barra\b)|o\b)/.test(after)) continue;
      return match[2].startsWith("puert") ? "puertas" : "cajones";
    }
  }
  return "abierto";
}

export function describeBarraStorage(storage, inProgress = false) {
  const opening = storage === "puertas" ? "con puertas solicitadas"
    : storage === "cajones" ? "con cajones solicitados"
      : "abierto, sin puertas ni cajones";
  const functional = `barra con cubierta superior utilizable para apoyar objetos y almacenamiento interior ${opening}`;
  return [
    inProgress ? `El diseño final es una ${functional}. Muestra la cubierta y el cierre únicamente en la fase correspondiente.`
      : `Representa una ${functional}.`,
    "Mantén el volumen y la perspectiva del contorno editado. Incluye entrepaños y divisiones solo cuando estén indicados.",
  ].join(" ");
}

export function formatBarraMeasures(measurements = {}) {
  return [
    measurements.width_m ? `largo frontal ${measurements.width_m} m` : "",
    measurements.depth_m ? `profundidad ${measurements.depth_m} m` : "",
    measurements.height_m ? `alto ${measurements.height_m} m` : "",
  ].filter(Boolean).join(", ");
}

export function barraMeasuresFromInstruction(instructions) {
  const values = namedVisualMeasures(interventionClauses(instructions));
  const length = values.get("largo") ?? values.get("longitud");
  return Object.fromEntries(Object.entries({
    width_m: length ?? values.get("ancho"),
    depth_m: values.get("profundidad") ?? values.get("fondo") ?? (length ? values.get("ancho") : undefined),
    height_m: values.get("alto") ?? values.get("altura"),
  }).filter(([, value]) => value !== undefined));
}

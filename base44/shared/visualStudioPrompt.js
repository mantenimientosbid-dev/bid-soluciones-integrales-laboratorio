// Prompt del motor visual de BID Visual Studio AI.
// Recibe la fotografía original + máscara (blanco = intervenir, negro = conservar)
// y construye la instrucción que se envía al proveedor de edición de imágenes.
//
// La operación manda: `remove` nunca arrastra instrucciones de acabados, para no
// producir prompts contradictorios (era la causa de que "eliminar" repintara).

import { describeBarraStorage, formatBarraMeasures, resolveBarraStorage } from "./visualBarra.js";

const OPERATION_BASE = {
  remove: "ELIMINA por completo el elemento marcado en el área blanca de la máscara. El elemento debe desaparecer: el espacio que ocupaba debe quedar reconstruido con el fondo real que estaba detrás (muro, piso, cielo, vegetación, mobiliario fijo), con perspectiva, iluminación y texturas coherentes con la fotografía. NO repintes, NO cambies el color y NO sustituyas el acabado del elemento: tiene que dejar de existir.",
  finish: "Sustituye el acabado o material de la superficie marcada en el área blanca de la máscara por el material y color solicitados, conservando juntas, texturas, luces y sombras realistas.",
  construct: "Agrega el elemento constructivo solicitado dentro del área blanca de la máscara, integrándolo a la arquitectura existente con perspectiva, sombras y materiales coherentes con la fotografía.",
  repair: "Muestra el área marcada en la máscara como reparada y en buen estado (sin daño visible), de forma orientativa y fotorrealista, sin modificar el resto de la escena.",
};

const OPERATION_LABEL = {
  remove: "eliminación visual (demolición)",
  finish: "remodelación y cambio de acabados",
  construct: "construcción o ampliación",
  repair: "reparación y mantenimiento",
};

// Compatibilidad con registros y llamadas anteriores que envían intervention_type.
export const OPERATION_BY_INTERVENTION = {
  demolicion: "remove",
  remodelacion: "finish",
  construccion: "construct",
  reparacion: "repair",
};

function resolveOperation(operation, intervention_type) {
  if (OPERATION_BASE[operation]) return operation;
  return OPERATION_BY_INTERVENTION[intervention_type] || "finish";
}

function fmtMaterials(materials = []) {
  return materials
    .filter((m) => m && (m.name || m.color_hex))
    .map((m) => `- ${m.name || "Material"}${m.color_hex ? ` (color ${m.color_hex})` : ""}${m.finish ? `, acabado ${m.finish}` : ""}`)
    .join("\n");
}

function fmtMeasurements(measurements = {}) {
  const parts = [];
  if (measurements.width_m) parts.push(`ancho ${measurements.width_m} m`);
  if (measurements.height_m) parts.push(`alto ${measurements.height_m} m`);
  if (measurements.depth_m) parts.push(`profundidad ${measurements.depth_m} m`);
  return parts.length ? parts.join(", ") : "";
}

const SHAPE_LABELS = { brush: "trazo del pincel", rect: "rectángulo", polygon: "polígono", line: "línea" };
const percentage = (value) => `${Number((value * 100).toFixed(3))}%`;

export function describeContour(region) {
  // Los trazos a mano alzada pueden tener cientos de vértices. Su forma exacta
  // se conserva en la máscara; el texto da referencias de ubicación.
  const points = region.shape === "brush" && region.points.length > 16
    ? Array.from({ length: 16 }, (_, index) => region.points[Math.round(index * (region.points.length - 1) / 15)])
    : region.points;
  return `${SHAPE_LABELS[region.shape]} ${points.map(({ x, y }) => `(${percentage(x)}, ${percentage(y)})`).join(" → ")}`;
}

function describeProposalScope(scope, buildingFurniture) {
  const active = scope.target_regions.filter((region) => region.type !== "conservar");
  const protectedRegions = scope.target_regions.filter((region) => region.type === "conservar");
  const element = scope.element;
  return [
    active.length === 1
      ? "La máscara identifica 1 zona de intervención."
      : `La máscara identifica ${active.length} zonas de intervención. Aplica la misma instrucción a todas las superficies señaladas sin dejar ninguna sin atender.`,
    !buildingFurniture ? "Si se solicita cerrar, cubrir o tapar una superficie, cubre cada contorno completo de borde a borde. No dejes una franja sin cubrir ni fragmentos visibles de la superficie que se pidió ocultar." : "",
    "Fuera de las zonas de intervención deja la fotografía intacta, incluidas las separaciones entre zonas. Dentro de las zonas, respeta las áreas protegidas por la máscara.",
    "Las coordenadas son porcentajes de ancho y alto de la fotografía original desde la esquina superior izquierda y no representan metros ni una escala física.",
    ...active.map((region, index) => `Zona ${index + 1}${region.label ? ` (${region.label})` : ""}: ${describeContour(region)}.`),
    ...protectedRegions.map((region, index) => `Zona protegida ${index + 1}${region.label ? ` (${region.label})` : ""}: ${describeContour(region)}.`),
    ...(element ? [`Objeto seleccionado: ${element.label || "elemento constructivo"}${element.typology_key ? ` (${element.typology_key})` : ""}. Geometría 2D del objeto: ${describeContour(element.geometry)}.`] : []),
  ].filter(Boolean).join("\n");
}

export function buildVisualPrompt({ operation, intervention_type, instructions, materials, preserve, measurements, zone, designScope, elementConfiguration }) {
  const op = resolveOperation(operation, intervention_type);
  const isBarra = designScope?.element?.typology_key === "barra";
  const isMueble = designScope?.element?.typology_key === "mueble_tablaroca";
  const blocks = [];

  blocks.push(
    "Tarea de edición fotográfica arquitectónica fotorrealista sobre una fotografía real de un inmueble.",
    "Se adjuntan dos imágenes: (1) la fotografía original y (2) una máscara en blanco y negro donde BLANCO indica exactamente la zona que debe intervenirse y NEGRO la zona que debe permanecer idéntica.",
    OPERATION_BASE[op]
  );

  blocks.push(
    "Reglas obligatorias:\n" +
      "- Conserva sin cambios todo lo que está en negro: objetos, muebles, personas, vegetación, cielo, texturas y estructuras no seleccionadas.\n" +
      "- Mantén la perspectiva, el encuadre, el punto de vista, la iluminación y las proporciones de la fotografía original.\n" +
      "- No agregues texto, marcas de agua, personas ni elementos que no se hayan solicitado.\n" +
      "- El resultado debe parecer una fotografía real del mismo lugar después de la intervención, no una ilustración ni un plano."
  );

  if (zone) blocks.push(`Zona del inmueble: ${zone}.`);
  blocks.push(`Tipo de intervención: ${OPERATION_LABEL[op]}.`);
  if (instructions) blocks.push(`Instrucción del usuario: ${instructions}`);
  if (designScope) blocks.push(describeProposalScope(designScope, isBarra || isMueble));
  if (op === "construct" && (isBarra || isMueble)) {
    if (isBarra) {
      blocks.push(describeBarraStorage(resolveBarraStorage(elementConfiguration?.distribution?.almacenamiento, instructions)));
    } else {
      blocks.push("Representa un mueble funcional con frente y volumen conceptual reconocibles dentro del contorno. Conserva su identidad de mobiliario y evita convertirlo en un muro o cerramiento plano.");
      if (!measurements?.depth_m) blocks.push("La profundidad física queda por definir. Usa la perspectiva para mostrar volumen conceptual sin asignar un fondo numérico.");
      const shelves = elementConfiguration?.distribution?.entrepanos;
      blocks.push(shelves === 0 ? "El mueble se especificó sin entrepaños."
        : shelves ? `Respeta los entrepaños declarados: ${shelves}.`
          : "Incluye entrepaños, divisiones o cierres únicamente cuando estén indicados.");
      if (elementConfiguration?.distribution?.hasta_plafon) {
        blocks.push("Lleva conceptualmente la parte superior al plafón solo si el encuentro es visible y compatible con la perspectiva y el encuadre originales. Conserva el plafón y su entorno.");
      }
    }
    blocks.push("Conserva los objetos existentes dentro de la zona si el usuario no indicó retirarlos o reubicarlos. Si alguno interfiere con el objeto propuesto, conserva el existente y representa solo el alcance compatible.");
  }

  // En eliminación los materiales y acabados son contradictorios: se omiten.
  if (op !== "remove") {
    const mats = fmtMaterials(materials);
    if (mats) blocks.push(`Materiales y acabados solicitados:\n${mats}`);
  }

  const meas = isBarra ? formatBarraMeasures(measurements) : fmtMeasurements(measurements);
  if (meas) blocks.push(`Medidas declaradas por el usuario (referencia aproximada, no escala calibrada): ${meas}.`);

  const keep = (preserve || []).filter(Boolean);
  if (keep.length) blocks.push(`Elementos que deben conservarse intactos: ${keep.join(", ")}.`);

  if (designScope) blocks.push(
    "La imagen es conceptual. Si la escena muestra un posible barandal o elemento de protección contra caídas, conserva ese sistema físico salvo indicación explícita y representa cualquier cierre solicitado como una visualización conceptual, sin afirmar que el material es apto para exterior ni que sustituye la protección, los anclajes o la revisión profesional."
  );

  blocks.push(
    op === "remove"
      ? "Si el elemento marcado no se puede reconstruir con certeza, reconstruye el plano de fondo más probable (muro, piso o cielo) y no dejes rastro del elemento eliminado."
      : "Si la instrucción es ambigua, elige la interpretación más conservadora: intervenir solo el área blanca y mantener el resto de la imagen intacto."
  );

  return blocks.join("\n\n");
}

export { resolveOperation };

export function variantLabelFor(index) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return `Propuesta ${letters[index % 26] || index + 1}`;
}

// BID Scene Engine — propuesta automática de escena (Fase 4).
//
// Convierte lo que el usuario ya definió (fotografía, regiones dibujadas, BIDAI,
// variante final) en una escena con elementos de la biblioteca versionada.
//
// Reglas:
//  - Solo usa geometría que el usuario ya dibujó. No inventa medidas.
//  - Solo usa elementos que el sistema constructivo declara. No inventa
//    elementos ni especificaciones.
//  - Cada propuesta lleva una clave estable (element_key@region_index): si ya
//    existe un elemento con esa clave, no se vuelve a crear.
//  - Un elemento manual del mismo element_key tiene prioridad: la propuesta se
//    descarta para no duplicar ni pisar el trabajo de un arquitecto.

export const AUTO_KEY_FIELD = "auto_key";

// Un elemento de demolición solo participa en una demolición; el resto de los
// componentes del sistema participan en cualquier intervención constructiva.
// Así un sistema de tabla roca incluye su estructura metálica en una
// remodelación sin inventar nada: el sistema ya la declara.
export const INTERVENTIONS = ["construccion", "remodelacion", "reparacion", "demolicion"];

export function elementFitsIntervention(elementType, intervention) {
  if (intervention === "demolicion") return elementType === "demolicion";
  return elementType !== "demolicion";
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.items)) return value.items;
  return [];
}

export function autoKey(elementKey, regionIndex) {
  return `${String(elementKey || "").trim()}@${Number(regionIndex) || 0}`;
}

export function stageOrderMap(templates = []) {
  const map = new Map();
  asArray(templates).forEach((template, index) => {
    const key = String(template?.stage_key || "").trim();
    if (key) map.set(key, Number(template?.stage_order) || index + 1);
  });
  return map;
}

function interventionOf(region) {
  const type = String(region?.type || "").trim();
  return INTERVENTIONS.includes(type) ? type : "remodelacion";
}

// Regiones compatibles con el tipo de elemento: la misma marca recibe varios
// elementos del sistema (canal, panel, pintura) porque es la misma zona.
function compatibleRegions(elementType, regions, occupied) {
  return asArray(regions)
    .map((region, index) => ({ region, index }))
    .filter(({ region, index }) => !occupied.has(index) && elementFitsIntervention(elementType, interventionOf(region)));
}

export function buildAutoProposal({
  regions = [], systemElements = [], templates = [], existingElements = [], occupiedRegionIndexes = [],
}) {
  const orders = stageOrderMap(templates);
  const occupied = new Set(occupiedRegionIndexes);
  const alive = asArray(existingElements).filter((element) => element && !element.is_deleted);

  const autoKeys = new Set();
  const manualKeys = new Set();
  alive.forEach((element) => {
    const stored = String(element?.technical_meta?.[AUTO_KEY_FIELD] || "");
    if (stored) autoKeys.add(stored);
    else if (element?.element_key) manualKeys.add(String(element.element_key));
  });

  const proposals = [];
  const skipped = [];
  const ambiguities = [];

  asArray(systemElements).forEach((definition) => {
    const elementKey = String(definition?.element_key || "").trim();
    if (!elementKey) return;

    const elementType = String(definition?.element_type || "otro");
    const candidates = compatibleRegions(elementType, regions, occupied);

    if (!candidates.length) {
      ambiguities.push({
        code: "elemento_sin_region",
        element_key: elementKey,
        message: `${definition?.label || elementKey} no corresponde a ninguna zona marcada. Se puede agregar a mano en edición avanzada.`,
      });
      return;
    }

    if (manualKeys.has(elementKey)) {
      skipped.push({ element_key: elementKey, reason: "manual", message: "Ya existe un elemento manual con esa clave." });
      return;
    }

    candidates.forEach(({ index }) => {
      const key = autoKey(elementKey, index);
      if (autoKeys.has(key)) {
        skipped.push({ element_key: elementKey, region_index: index, reason: "existente", message: "Ya estaba en la escena." });
        return;
      }
      proposals.push({
        auto_key: key,
        element_key: elementKey,
        element_type: elementType,
        label: definition?.label || elementKey,
        material: String(definition?.material_default || ""),
        region_index: index,
        appears_stage: orders.get(String(definition?.appears_stage_key || "")) || 1,
        partial_stage: orders.get(String(definition?.partial_stage_key || "")) || 0,
        closes_stage: orders.get(String(definition?.closes_stage_key || "")) || 0,
        removed_stage: orders.get(String(definition?.removed_stage_key || "")) || 0,
        relations: asArray(definition?.relations)
          .filter((relation) => relation?.type && relation?.target_key)
          .map((relation) => ({ type: relation.type, target_key: String(relation.target_key) })),
      });
    });
  });

  return { proposals, skipped, ambiguities };
}

// Relaciones que imponen un orden o una jerarquía estricta. Solo estas pueden
// formar un ciclo imposible de instanciar.
export const ORDERING_RELATIONS = ["depende_de", "instala_antes_de", "retira_antes_de"];

// Dirección de precedencia: qué componente se ejecuta antes.
//   depende_de        "A depende de B"  → B antes que A (se lee al revés)
//   instala_antes_de  "A instala antes de B" → A antes que B
//   retira_antes_de   "A retira antes de B"  → A antes que B
const PRECEDENCE = {
  depende_de: "target_before_source",
  instala_antes_de: "source_before_target",
  retira_antes_de: "source_before_target",
};

// Aristas ya normalizadas a "ejecuta antes que". Sin esta normalización, un
// depende_de y un instala_antes_de coherentes parecerían un ciclo.
function precedenceEdges(proposals, relationTypes) {
  const edges = new Map();
  const keys = new Set();
  const push = (from, to) => {
    if (!from || !to || from === to) return;
    edges.set(from, [...(edges.get(from) || []), to]);
  };
  asArray(proposals).forEach((proposal) => {
    const source = String(proposal?.element_key || "").trim();
    if (!source) return;
    keys.add(source);
    asArray(proposal?.relations).forEach((relation) => {
      const type = String(relation?.type || "");
      if (!relationTypes.includes(type)) return;
      const target = String(relation?.target_key || "").trim();
      if (!target) return;
      if (PRECEDENCE[type] === "target_before_source") push(target, source);
      else push(source, target);
    });
  });
  return { edges, keys };
}

// Ciclos de orden entre los componentes de una propuesta. Puro: no consulta ni
// escribe nada. Los destinos ajenos a la propuesta se ignoran.
//
// Solo mira relaciones de orden: un par recíproco como "el panel recubre el
// bastidor" + "el bastidor soporta el panel" describe la misma unión física y
// no es un ciclo. Se reporta aparte con findReciprocalPairs.
export function findRelationCycles(proposals = [], relationTypes = ORDERING_RELATIONS) {
  const { edges, keys } = precedenceEdges(proposals, relationTypes);
  const state = new Map();
  const cycles = new Set();

  const walk = (node, path) => {
    state.set(node, 1);
    for (const next of edges.get(node) || []) {
      if (!keys.has(next)) continue;
      if (state.get(next) === 1) {
        const start = path.indexOf(next);
        cycles.add([...path.slice(start), next].join(" → "));
        continue;
      }
      if (!state.get(next)) walk(next, [...path, next]);
    }
    state.set(node, 2);
  };

  [...keys].forEach((key) => {
    if (!state.get(key)) walk(key, [key]);
  });

  return [...cycles];
}

// Pares que se referencian mutuamente con tipos distintos. No bloquean: son la
// descripción de una misma unión desde los dos lados.
export function findReciprocalPairs(proposals = []) {
  const pairs = new Set();
  asArray(proposals).forEach((proposal) => {
    const from = String(proposal?.element_key || "").trim();
    if (!from) return;
    asArray(proposal?.relations).forEach((relation) => {
      const target = String(relation?.target_key || "").trim();
      if (!target || target === from) return;
      const other = asArray(proposals).find((item) => String(item?.element_key || "").trim() === target);
      const back = asArray(other?.relations).some(
        (candidate) => String(candidate?.target_key || "").trim() === from,
      );
      if (back) pairs.add([from, target].sort().join(" ↔ "));
    });
  });
  return [...pairs];
}

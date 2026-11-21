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
function compatibleRegions(elementType, regions) {
  return asArray(regions)
    .map((region, index) => ({ region, index }))
    .filter(({ region }) => elementFitsIntervention(elementType, interventionOf(region)));
}

export function buildAutoProposal({
  regions = [], systemElements = [], templates = [], existingElements = [],
}) {
  const orders = stageOrderMap(templates);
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
    const candidates = compatibleRegions(elementType, regions);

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
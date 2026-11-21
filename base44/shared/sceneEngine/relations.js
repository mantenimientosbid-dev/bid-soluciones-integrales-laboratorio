// BID Scene Engine — relaciones constructivas entre elementos.
//
// Una relación dice cómo se comporta un elemento respecto a otro. No es una
// dependencia de generación: describe la obra. El contrato es estable y se
// versiona junto con la escena.
//
// `oculta_visualmente` es la única relación que afecta la visibilidad: si A
// oculta a B, B sigue instalado pero deja de verse mientras A se vea.

export const RELATION_TYPES = [
  "contiene",
  "soporta",
  "unido_a",
  "recubre",
  "oculta_visualmente",
  "depende_de",
  "sustituye",
  "instala_antes_de",
  "retira_antes_de",
];

export const RELATION_LABELS = {
  contiene: "Contiene",
  soporta: "Soporta",
  unido_a: "Está unido a",
  recubre: "Recubre",
  oculta_visualmente: "Oculta visualmente",
  depende_de: "Depende de",
  sustituye: "Sustituye",
  instala_antes_de: "Se instala antes de",
  retira_antes_de: "Se retira antes de",
};

// Devuelve una lista de errores legibles; vacía si el contrato es válido.
export function validateRelations(relations = [], { elementIds = [], selfId = "" } = {}) {
  const errors = [];
  const ids = new Set((elementIds || []).filter(Boolean));
  const seen = new Set();

  (Array.isArray(relations) ? relations : []).forEach((rel, index) => {
    const type = String(rel?.type || "");
    const target = String(rel?.target_id || "");
    if (!RELATION_TYPES.includes(type)) {
      errors.push(`Relación ${index + 1}: tipo "${type}" no reconocido.`);
      return;
    }
    if (!target) {
      errors.push(`Relación ${index + 1}: falta el elemento destino.`);
      return;
    }
    if (selfId && target === selfId) {
      errors.push(`Relación ${index + 1}: un elemento no puede relacionarse consigo mismo.`);
      return;
    }
    if (ids.size && !ids.has(target)) {
      errors.push(`Relación ${index + 1}: el elemento destino no existe en esta escena.`);
      return;
    }
    const key = `${type}|${target}`;
    if (seen.has(key)) {
      errors.push(`Relación ${index + 1}: está repetida.`);
      return;
    }
    seen.add(key);
  });

  return errors;
}

// Mapa inverso: para cada elemento, qué elementos lo ocultan visualmente.
export function hiddenByMap(elements = []) {
  const map = new Map();
  (elements || []).forEach((element) => {
    (element?.relations || []).forEach((rel) => {
      if (rel?.type !== "oculta_visualmente" || !rel?.target_id) return;
      if (!map.has(rel.target_id)) map.set(rel.target_id, []);
      map.get(rel.target_id).push(element.id);
    });
  });
  return map;
}
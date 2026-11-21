// Catálogo de la biblioteca constructiva en el cliente.
// Espejo del contrato del backend (sceneEngine/relations.js): si cambia un tipo,
// debe cambiar en los dos lados.

export const SYSTEM_STATUS = {
  borrador: { label: "Borrador", color: "#B45309", bg: "#FEF3C7" },
  publicado: { label: "Publicado", color: "#047857", bg: "#D1FAE5" },
  archivado: { label: "Archivado", color: "#6B7280", bg: "#F3F4F6" },
};

export const RELATION_TYPES = [
  { key: "contiene", label: "Contiene" },
  { key: "soporta", label: "Soporta" },
  { key: "unido_a", label: "Está unido a" },
  { key: "recubre", label: "Recubre" },
  { key: "oculta_visualmente", label: "Oculta visualmente" },
  { key: "depende_de", label: "Depende de" },
  { key: "sustituye", label: "Sustituye" },
  { key: "instala_antes_de", label: "Se instala antes de" },
  { key: "retira_antes_de", label: "Se retira antes de" },
];

export const RELATION_LABEL = RELATION_TYPES.reduce((acc, r) => ({ ...acc, [r.key]: r.label }), {});

export const OPERATION_OPTIONS = [
  { key: "construct", label: "Construir" },
  { key: "finish", label: "Acabados" },
  { key: "repair", label: "Reparar" },
];

export const OPERATION_LABEL = OPERATION_OPTIONS.reduce((acc, o) => ({ ...acc, [o.key]: o.label }), {});

export function statusStyle(status) {
  return SYSTEM_STATUS[status] || SYSTEM_STATUS.borrador;
}

export function newStage(index) {
  return {
    stage_key: `etapa_${index + 1}`,
    stage_name: `Etapa ${index + 1}`,
    stage_description: "",
    operation: "construct",
    prompt_hint: "",
    optional: false,
    requires: [],
    optional_requires: [],
  };
}

export function newElement(index, stageKeys = []) {
  return {
    element_key: `elemento_${index + 1}`,
    element_type: "muro",
    label: "",
    appears_stage_key: stageKeys[0] || "",
    partial_stage_key: "",
    closes_stage_key: "",
    removed_stage_key: "",
    material_default: "",
    relations: [],
  };
}
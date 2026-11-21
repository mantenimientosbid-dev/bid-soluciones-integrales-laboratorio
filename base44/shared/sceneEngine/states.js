// BID Scene Engine — estados constructivos (Fase 2).
//
// Separa dos cosas que antes se confundían:
//   PRESENCIA física  → el elemento no está, está instalado o fue retirado.
//   VISIBILIDAD       → el elemento instalado se ve, se ve parcial o queda
//                       oculto por otro componente.
//
// Una estructura metálica cubierta por paneles sigue instalada: su presencia es
// "instalado" y su visibilidad "instalado_oculto". Retirar un elemento
// (removed_stage) es distinto de ocultarlo (closes_stage).
//
// `oculta_visualmente` en las relaciones manda sobre la visibilidad: si un
// elemento visible oculta a otro, el otro pasa a oculto en esa etapa.

import { hiddenByMap } from "./relations.js";

export const PRESENCE_STATES = ["no_instalado", "instalado", "retirado"];
export const VISIBILITY_STATES = [
  "no_instalado",
  "instalado_visible",
  "instalado_parcial",
  "instalado_oculto",
  "retirado",
];

export function stageRange(element) {
  return {
    appears: Math.max(1, Number(element?.appears_stage) || 1),
    partial: Math.max(0, Number(element?.partial_stage) || 0),
    closes: Math.max(0, Number(element?.closes_stage) || 0),
    removed: Math.max(0, Number(element?.removed_stage) || 0),
  };
}

export function elementPresenceAtStage(element, stageOrder) {
  const order = Number(stageOrder) || 0;
  const { appears, removed } = stageRange(element);
  if (order < appears) return "no_instalado";
  if (removed > 0 && order >= removed) return "retirado";
  return "instalado";
}

// Visibilidad base, sin considerar quién oculta a quién.
function baseVisibility(element, stageOrder) {
  const order = Number(stageOrder) || 0;
  const presence = elementPresenceAtStage(element, order);
  if (presence !== "instalado") return presence;
  const { partial, closes } = stageRange(element);
  if (closes > 0 && order >= closes) return "instalado_oculto";
  if (partial > 0 && order === partial) return "instalado_parcial";
  return "instalado_visible";
}

function brief(element) {
  return {
    id: element?.id || "",
    label: element?.label || element?.element_code || element?.element_type || "",
    element_type: element?.element_type || "",
  };
}

// Resuelve quién se ve realmente: un elemento oculto por otro visible deja de
// verse, aunque su propia regla lo dejara visible. Se repite hasta estabilizar.
function resolveVisibleIds(elements, stageOrder) {
  const visible = new Set();
  elements.forEach((element) => {
    const state = baseVisibility(element, stageOrder);
    if (state === "instalado_visible" || state === "instalado_parcial") visible.add(element.id);
  });

  const hiders = hiddenByMap(elements);
  for (let pass = 0; pass < 8; pass += 1) {
    let changed = false;
    [...visible].forEach((id) => {
      const list = hiders.get(id) || [];
      if (list.some((hiderId) => visible.has(hiderId))) {
        visible.delete(id);
        changed = true;
      }
    });
    if (!changed) break;
  }
  return { visible, hiders };
}

export function resolveStageStates(elements = [], stages = []) {
  const active = (elements || []).filter((e) => e && e.status !== "archivado" && !e.is_deleted);
  const labelById = new Map(active.map((e) => [e.id, e.label || e.element_code || e.element_type]));

  return (stages || [])
    .slice()
    .sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0))
    .map((stage) => {
      const order = Number(stage.stage_order) || 0;
      const { visible, hiders } = resolveVisibleIds(active, order);

      const states = active.map((element) => {
        const base = baseVisibility(element, order);
        const isVisible = visible.has(element.id);
        const visibility = base === "instalado_visible" || base === "instalado_parcial"
          ? (isVisible ? base : "instalado_oculto")
          : base;
        const { appears, closes, removed } = stageRange(element);
        const hiddenBy = (hiders.get(element.id) || [])
          .filter((id) => visible.has(id))
          .map((id) => labelById.get(id) || id);

        return {
          ...brief(element),
          presence: elementPresenceAtStage(element, order),
          visibility,
          hidden_by: hiddenBy,
          appears_now: appears === order && visibility !== "no_instalado",
          closes_now: closes > 0 && closes === order,
          removed_now: removed > 0 && removed === order,
        };
      });

      const installed = states.filter((s) => s.presence === "instalado");
      const shown = states.filter((s) => s.visibility === "instalado_visible" || s.visibility === "instalado_parcial");
      const hidden = states.filter((s) => s.visibility === "instalado_oculto");

      return {
        stage_id: stage.id || "",
        stage_key: stage.stage_key || "",
        stage_order: order,
        stage_name: stage.stage_name || `Etapa ${order}`,
        // Presencia física: sigue en la obra aunque no se vea.
        present: installed.map(brief),
        visible: shown.map(brief),
        hidden: hidden.map(brief),
        appearing: states.filter((s) => s.appears_now).map((s) => s.label),
        closing: states.filter((s) => s.closes_now).map((s) => s.label),
        retired: states.filter((s) => s.removed_now).map((s) => s.label),
        states,
      };
    });
}
// BID Render Engine — invalidación selectiva de renders.
//
// Determina qué planes quedan desactualizados ante un cambio concreto. Nunca
// borra ni sobrescribe: los planes anteriores se conservan y se marcan.
//
// Reglas (deterministas, sin heurísticas de imagen):
//  - Cambio de escena o de fotografía de referencia → todo queda desactualizado.
//  - Geometría, posición o dimensiones de un elemento → etapas donde ese
//    elemento se ve o se instala, nunca etapas anteriores a su instalación.
//  - Material o acabado → solo etapas donde ese elemento se ve (su acabado se
//    aprecia), no las etapas de estructura previas.
//  - Definición de una etapa → esa etapa y las que dependen de ella.
//  - Dependencia de render → la etapa afectada y sus dependientes técnicos.
//
// Un elemento oculto en una etapa no invalida esa etapa por cambio de acabado:
// no se ve. Un elemento retirado no invalida etapas posteriores a su retiro.

import { RELATION_TYPES } from "../sceneEngine/relations.js";

export const CHANGE_TYPES = [
  "escena",
  "imagen_referencia",
  "geometria",
  "posicion",
  "dimensiones",
  "material",
  "acabado",
  "etapa",
  "dependencia",
];

function elementKey(element) {
  return String(element?.element_key || element?.key || element?.id || "");
}

function matchesElement(element, change) {
  const key = elementKey(element);
  return (
    (change.element_id && String(element?.id) === String(change.element_id))
    || (change.element_key && key === String(change.element_key))
  );
}

function visualDependents(elements, elementId) {
  const ids = new Set();
  (elements || []).forEach((element) => {
    (element?.relations || []).forEach((relation) => {
      if (relation?.target_id === elementId && RELATION_TYPES.includes(relation.type)) {
        if (["recubre", "oculta_visualmente", "contiene"].includes(relation.type)) ids.add(element.id);
      }
    });
  });
  return ids;
}

// plan: RenderPlan persistido (o compilado). Debe traer stage_state.
function stageTouchesElement(plan, elementId) {
  const state = plan?.stage_state || {};
  const has = (list) => (list || []).some((item) => String(item.id) === String(elementId));
  return has(state.visible) || has(state.present) || has(state.hidden);
}

function elementVisibleAtPlan(plan, elementId) {
  return (plan?.stage_state?.visible || []).some((item) => String(item.id) === String(elementId));
}

export function invalidateRenderPlans({ plans = [], elements = [], change = {} }) {
  const type = String(change?.type || "");
  const reasons = [];
  const affected = [];
  const untouched = [];

  if (!CHANGE_TYPES.includes(type)) {
    return {
      ok: false,
      error: `Tipo de cambio no reconocido: "${type}". Válidos: ${CHANGE_TYPES.join(", ")}.`,
      affected: [],
      untouched: plans.map((plan) => plan.stage_key),
    };
  }

  // Cambio global: toda la escena o su fotografía base.
  if (type === "escena" || type === "imagen_referencia") {
    return {
      ok: true,
      affected: plans.map((plan) => ({
        render_plan_id: plan.render_plan_id,
        stage_id: plan.stage_id,
        stage_key: plan.stage_key,
        stage_order: plan.stage_order,
        reasons: [type === "escena" ? "escena_modificada" : "imagen_de_referencia_cambiada"],
      })),
      untouched: [],
      reasons: [type === "escena" ? "La escena cambió: todo render derivado queda desactualizado." : "Cambió la fotografía base."],
    };
  }

  const target = (elements || []).find((element) => matchesElement(element, change));
  if (!target && type !== "etapa" && type !== "dependencia") {
    return {
      ok: false,
      error: "El cambio no identifica un elemento de la escena.",
      affected: [],
      untouched: plans.map((plan) => plan.stage_key),
    };
  }

  const dependents = target ? visualDependents(elements, target.id) : new Set();

  plans.forEach((plan) => {
    const hitReasons = [];

    if (type === "etapa" || type === "dependencia") {
      const changedKey = String(change.stage_key || "");
      if (changedKey && String(plan.stage_key) === changedKey) hitReasons.push("etapa_modificada");
      const requiredBy = Array.isArray(plan.stage_state?.requires) ? plan.stage_state.requires : [];
      if (changedKey && requiredBy.includes(changedKey)) hitReasons.push("depende_de_la_etapa_modificada");
      if (Array.isArray(change.dependent_stage_keys) && change.dependent_stage_keys.includes(plan.stage_key)) {
        hitReasons.push("dependencia_de_render");
      }
    } else if (type === "material" || type === "acabado") {
      // Solo donde el elemento se ve: un acabado de algo ya cubierto no cambia
      // la imagen. No se invalida la estructura ni las etapas donde queda oculto.
      if (elementVisibleAtPlan(plan, target.id)) hitReasons.push("acabado_visible_en_la_etapa");
    } else {
      // geometria | posicion | dimensiones
      if (stageTouchesElement(plan, target.id)) hitReasons.push("geometria_del_elemento_en_la_etapa");
      [...dependents].forEach((id) => {
        if (stageTouchesElement(plan, id)) hitReasons.push("geometria_de_elemento_dependiente");
      });
    }

    if (hitReasons.length) {
      affected.push({
        render_plan_id: plan.render_plan_id,
        stage_id: plan.stage_id,
        stage_key: plan.stage_key,
        stage_order: plan.stage_order,
        reasons: [...new Set(hitReasons)],
      });
    } else {
      untouched.push({ render_plan_id: plan.render_plan_id, stage_key: plan.stage_key, stage_order: plan.stage_order });
    }
  });

  const uniqueReasons = [...new Set(affected.flatMap((item) => item.reasons))];
  return {
    ok: true,
    change_type: type,
    element: target ? { id: target.id, key: elementKey(target), label: target.label || "" } : null,
    affected,
    untouched,
    reasons: uniqueReasons.length
      ? uniqueReasons
      : ["Ningún render depende de este cambio: no se marca nada para regenerar."],
  };
}
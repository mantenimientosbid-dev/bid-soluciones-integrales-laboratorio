// BID Construction Engine — motor de dependencias entre etapas.
//
// Las etapas forman un grafo dirigido: cada una declara de qué etapas depende.
// `requires` es obligatorio (bloquea el orden), `optional_requires` solo
// aconseja. El orden de visualización es independiente del orden obligatorio de
// ejecución: reordenar solo se permite si no rompe una dependencia obligatoria.
//
// Este módulo no conoce Base44 ni la interfaz: es lógica pura y portable.

export function normalizeStages(stages = []) {
  return (Array.isArray(stages) ? stages : [])
    .map((stage, index) => ({
      key: String(stage?.stage_key || stage?.key || `etapa_${index + 1}`).trim(),
      name: stage?.stage_name || stage?.name || `Etapa ${index + 1}`,
      order: Number(stage?.stage_order ?? stage?.order ?? index + 1),
      requires: Array.isArray(stage?.requires) ? stage.requires.filter(Boolean) : [],
      optional_requires: Array.isArray(stage?.optional_requires) ? stage.optional_requires.filter(Boolean) : [],
      optional: !!stage?.optional,
    }))
    .sort((a, b) => a.order - b.order);
}

export function validateStageGraph(stages = []) {
  const list = normalizeStages(stages);
  const errors = [];
  const byKey = new Map();

  list.forEach((stage) => {
    if (byKey.has(stage.key)) {
      errors.push({
        code: "duplicate_key",
        stage_key: stage.key,
        message: `La clave de etapa "${stage.key}" está repetida.`,
      });
    }
    byKey.set(stage.key, stage);
  });

  list.forEach((stage) => {
    [...stage.requires, ...stage.optional_requires].forEach((dep) => {
      if (dep === stage.key) {
        errors.push({
          code: "self_reference",
          stage_key: stage.key,
          message: `"${stage.name}" no puede depender de sí misma.`,
        });
      } else if (!byKey.has(dep)) {
        errors.push({
          code: "missing_reference",
          stage_key: stage.key,
          message: `"${stage.name}" depende de "${dep}", que no existe en el sistema.`,
        });
      }
    });
  });

  // Detección de ciclos (DFS con marcas: 0 nuevo, 1 en curso, 2 terminado).
  const marks = new Map();
  const stack = [];
  const visit = (key) => {
    const mark = marks.get(key) || 0;
    if (mark === 2) return false;
    if (mark === 1) {
      const from = stack.indexOf(key);
      const cycle = [...stack.slice(from), key].join(" → ");
      errors.push({ code: "cycle", stage_key: key, message: `Dependencia circular: ${cycle}.` });
      return true;
    }
    marks.set(key, 1);
    stack.push(key);
    let found = false;
    const node = byKey.get(key);
    if (node) {
      [...node.requires, ...node.optional_requires].forEach((dep) => {
        if (byKey.has(dep) && visit(dep)) found = true;
      });
    }
    stack.pop();
    marks.set(key, 2);
    return found;
  };
  list.forEach((stage) => {
    if (!marks.has(stage.key)) visit(stage.key);
  });

  // Orden imposible: una dependencia obligatoria no puede estar después.
  list.forEach((stage) => {
    stage.requires.forEach((dep) => {
      const target = byKey.get(dep);
      if (target && target.order >= stage.order) {
        errors.push({
          code: "impossible_order",
          stage_key: stage.key,
          message: `"${stage.name}" requiere "${target.name}", que aparece después en el orden.`,
        });
      }
    });
  });

  return { ok: errors.length === 0, errors, stages: list };
}

// Orden topológico de dependencias obligatorias. null si hay ciclo.
export function topologicalOrder(stages = []) {
  const list = normalizeStages(stages);
  const pending = new Map(list.map((s) => [s.key, new Set(s.requires)]));
  const result = [];

  while (pending.size) {
    const ready = [...pending.entries()].filter(([, deps]) => deps.size === 0).map(([key]) => key);
    if (!ready.length) return null;
    ready.forEach((key) => {
      result.push(key);
      pending.delete(key);
      pending.forEach((deps) => deps.delete(key));
    });
  }
  return result;
}

// ¿Se puede mover una etapa a otra posición sin violar dependencias obligatorias?
export function canReorder(stages = [], stageKey = "", targetOrder = 0) {
  const list = normalizeStages(stages);
  const moving = list.find((s) => s.key === stageKey);
  if (!moving) {
    return { allowed: false, violations: [{ stage_key: stageKey, message: "La etapa no existe en el sistema." }] };
  }

  const rest = list.filter((s) => s.key !== stageKey);
  const index = Math.min(Math.max(1, Number(targetOrder) || 1), rest.length + 1) - 1;
  rest.splice(index, 0, moving);
  const ordered = rest.map((s, i) => ({ ...s, order: i + 1 }));
  const byKey = new Map(ordered.map((s) => [s.key, s]));

  const violations = [];
  ordered.forEach((stage) => {
    stage.requires.forEach((dep) => {
      const target = byKey.get(dep);
      if (target && target.order >= stage.order) {
        violations.push({
          stage_key: stage.key,
          message: `"${stage.name}" debe ir después de "${target.name}".`,
        });
      }
    });
  });

  return { allowed: violations.length === 0, violations, order: ordered.map((s) => s.key) };
}

// Reglas de estado de los elementos de una escena (etapas numéricas).
export function validateElementStageRules(elements = []) {
  const errors = [];
  const seen = new Set();

  (Array.isArray(elements) ? elements : []).forEach((element) => {
    const label = element?.label || element?.element_code || element?.id || "elemento";
    if (element?.element_code) {
      if (seen.has(element.element_code)) {
        errors.push({ code: "duplicate_element", element: element.element_code, message: `El elemento ${element.element_code} está repetido.` });
      }
      seen.add(element.element_code);
    }

    const appears = Number(element?.appears_stage) || 1;
    const partial = Number(element?.partial_stage) || 0;
    const closes = Number(element?.closes_stage) || 0;
    const removed = Number(element?.removed_stage) || 0;

    if (closes > 0 && closes <= appears) {
      errors.push({ code: "close_before_appear", element: label, message: `"${label}" no puede ocultarse en la etapa ${closes} si aparece en la ${appears}.` });
    }
    if (removed > 0 && removed <= appears) {
      errors.push({ code: "removed_before_appear", element: label, message: `"${label}" no puede retirarse antes de instalarse.` });
    }
    if (partial > 0 && partial < appears) {
      errors.push({ code: "partial_before_appear", element: label, message: `"${label}" no puede verse parcial antes de instalarse.` });
    }
    if (closes > 0 && partial > 0 && partial >= closes) {
      errors.push({ code: "partial_after_hidden", element: label, message: `"${label}" queda parcial después de estar oculto.` });
    }
    if (removed > 0 && closes > 0 && removed < closes) {
      errors.push({ code: "removed_before_hidden", element: label, message: `"${label}" se retira antes de quedar oculto: revisa el orden de las etapas.` });
    }
  });

  return errors;
}

// Reglas de estado de las definiciones de un sistema (etapas por clave).
export function validateSystemElements(elements = [], stages = []) {
  const stageList = normalizeStages(stages);
  const orderByKey = new Map(stageList.map((s) => [s.key, s.order]));
  const elementKeys = new Set((elements || []).map((e) => String(e?.element_key || "").trim()));
  const errors = [];

  (Array.isArray(elements) ? elements : []).forEach((element) => {
    const label = element?.label || element?.element_key || "elemento";
    const checkKey = (key, field) => {
      if (!key) return 0;
      if (!orderByKey.has(key)) {
        errors.push({ code: "missing_stage", element: label, message: `"${label}" usa la etapa "${key}" (${field}), que no existe en el sistema.` });
        return 0;
      }
      return orderByKey.get(key);
    };

    const appears = checkKey(element?.appears_stage_key, "aparición") || 1;
    const partial = checkKey(element?.partial_stage_key, "parcial");
    const closes = checkKey(element?.closes_stage_key, "ocultamiento");
    const removed = checkKey(element?.removed_stage_key, "retiro");

    if (closes > 0 && closes <= appears) {
      errors.push({ code: "close_before_appear", element: label, message: `"${label}" no puede ocultarse antes de instalarse.` });
    }
    if (removed > 0 && removed <= appears) {
      errors.push({ code: "removed_before_appear", element: label, message: `"${label}" no puede retirarse antes de instalarse.` });
    }
    if (partial > 0 && partial < appears) {
      errors.push({ code: "partial_before_appear", element: label, message: `"${label}" no puede verse parcial antes de instalarse.` });
    }
    if (removed > 0 && closes > 0 && removed < closes) {
      errors.push({ code: "removed_before_hidden", element: label, message: `"${label}" se retira antes de quedar oculto.` });
    }

    (element?.relations || []).forEach((rel) => {
      if (rel?.target_key && !elementKeys.has(String(rel.target_key))) {
        errors.push({ code: "missing_relation_target", element: label, message: `"${label}" se relaciona con "${rel.target_key}", que no existe en el sistema.` });
      }
      if (rel?.target_key && String(rel.target_key) === String(element?.element_key)) {
        errors.push({ code: "self_reference", element: label, message: `"${label}" no puede relacionarse consigo mismo.` });
      }
    });
  });

  return errors;
}
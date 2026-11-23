// BID Render Engine — vigencia de planes de render.
//
// Lógica pura: no importa Base44 ni el SDK. Responde dos preguntas:
//   1. ¿Este plan puede ejecutarse todavía? (clasificación, solo lectura)
//   2. ¿Qué planes deben marcarse como desactualizados y cuál los sustituye?
//
// Reutiliza los campos que ya existen en RenderPlan — execution_status,
// stale_reason y superseded_by_id — y nunca borra ni reescribe un resultado.
//
// Reglas:
//  - Un plan solo es vigente si su escena sigue en la misma versión con la que
//    se compiló.
//  - Un plan sin versión de escena registrada queda 'indeterminado': se
//    conserva, no se declara ejecutable y no se modifica.
//  - Un trabajo en cola o en ejecución nunca se altera: el proveedor pudo
//    recibirlo y su resultado no se corrige retroactivamente.
//  - Un plan completado o cancelado conserva estado, imagen e historial; solo
//    se le anota qué plan lo sustituye.
//  - El sucesor es el plan más reciente de la misma etapa con versión mayor.

export const PLAN_VALIDITY_STATES = [
  "vigente",
  "desactualizado",
  "sustituido",
  "historico",
  "en_ejecucion",
  "indeterminado",
];

const IN_FLIGHT_STATES = ["en_cola", "ejecutando"];
const CLOSED_STATES = ["completado", "cancelado"];

export function isInFlight(plan) {
  return IN_FLIGHT_STATES.includes(String(plan?.execution_status || ""));
}

export function planSceneVersion(plan) {
  return Number(plan?.scene_version) || 0;
}

export function findSuccessor(plan, plans = []) {
  const version = planSceneVersion(plan);
  const stageKey = String(plan?.stage_key || "");
  const candidates = (plans || [])
    .filter((candidate) => (
      candidate
      && String(candidate.id) !== String(plan?.id)
      && String(candidate.stage_key || "") === stageKey
      && planSceneVersion(candidate) > version
    ))
    .sort((a, b) => {
      const byVersion = planSceneVersion(b) - planSceneVersion(a);
      if (byVersion !== 0) return byVersion;
      return String(b.created_date || "").localeCompare(String(a.created_date || ""));
    });
  return candidates[0] || null;
}

// Clasificación de un plan contra la versión vigente de su escena.
export function classifyPlan(plan, { sceneVersion = 0, plans = [] } = {}) {
  const status = String(plan?.execution_status || "");
  const version = planSceneVersion(plan);
  const current = Number(sceneVersion) || 0;
  const supersededBy = String(plan?.superseded_by_id || "");
  const successor = findSuccessor(plan, plans);
  const successorId = supersededBy || String(successor?.id || "");

  if (isInFlight(plan)) {
    return {
      state: "en_ejecucion",
      executable: false,
      superseded_by: successorId,
      reason: "Hay un trabajo en curso: su resultado no se corrige retroactivamente.",
    };
  }

  if (!version || !current) {
    return {
      state: "indeterminado",
      executable: false,
      superseded_by: supersededBy,
      reason: "El plan no registra la versión de escena con la que se compiló. Se conserva para revisión.",
    };
  }

  if (version !== current) {
    if (CLOSED_STATES.includes(status)) {
      return {
        state: "historico",
        executable: false,
        superseded_by: successorId,
        reason: `Compilado sobre la escena v${version}; la escena está en la v${current}. Se conserva como historial.`,
      };
    }
    return {
      state: successorId ? "sustituido" : "desactualizado",
      executable: false,
      superseded_by: successorId,
      reason: `Compilado sobre la escena v${version}; la escena está en la v${current}.`,
    };
  }

  if (status === "desactualizado") {
    return {
      state: "desactualizado",
      executable: false,
      superseded_by: successorId,
      reason: String(plan?.stale_reason || "El plan quedó desactualizado por un cambio en la escena."),
    };
  }

  if (CLOSED_STATES.includes(status)) {
    return {
      state: "historico",
      executable: false,
      superseded_by: successorId,
      reason: status === "completado"
        ? "Ya se ejecutó y conserva su imagen."
        : "Se canceló: no se ejecutó ni generó imagen.",
    };
  }

  if (supersededBy) {
    return {
      state: "sustituido",
      executable: false,
      superseded_by: supersededBy,
      reason: "Una revisión posterior de la misma etapa lo sustituye.",
    };
  }

  return {
    state: "vigente",
    executable: status === "planificado" || status === "error",
    superseded_by: "",
    reason: "",
  };
}

// Informe de vigencia de una secuencia (solo lectura).
export function planValidityReport({ plans = [], sceneVersion = 0 } = {}) {
  const rows = (plans || []).map((plan) => {
    const verdict = classifyPlan(plan, { sceneVersion, plans });
    return {
      id: plan.id,
      render_plan_id: plan.render_plan_id || "",
      stage_id: plan.stage_id || "",
      stage_key: plan.stage_key || "",
      stage_order: Number(plan.stage_order) || 0,
      scene_version: planSceneVersion(plan),
      execution_status: plan.execution_status || "",
      approval_status: plan.approval_status || "",
      has_result: !!String(plan.result_image_uri || "").trim(),
      superseded_by_id: verdict.superseded_by,
      state: verdict.state,
      executable: verdict.executable,
      reason: verdict.reason,
    };
  });

  const counts = { total: rows.length, ejecutables: 0 };
  PLAN_VALIDITY_STATES.forEach((state) => { counts[state] = 0; });
  rows.forEach((row) => {
    counts[row.state] = (counts[row.state] || 0) + 1;
    if (row.executable) counts.ejecutables += 1;
  });

  return { scene_version: Number(sceneVersion) || 0, counts, plans: rows };
}

// Cambios de vigencia a persistir. Nunca toca trabajos en vuelo y nunca
// reescribe el resultado de un plan cerrado.
export function supersessionUpdates({ plans = [], sceneVersion = 0 } = {}) {
  const current = Number(sceneVersion) || 0;
  const updates = [];
  const omitted = [];
  let unchanged = 0;

  if (!current) return { updates, omitted, unchanged: (plans || []).length };

  (plans || []).forEach((plan) => {
    const version = planSceneVersion(plan);
    if (!version || version === current) { unchanged += 1; return; }

    if (isInFlight(plan)) {
      omitted.push({
        id: plan.id,
        stage_key: plan.stage_key || "",
        execution_status: plan.execution_status || "",
        reason: "Trabajo en curso: no se altera su estado remoto.",
      });
      return;
    }

    const successor = findSuccessor(plan, plans);
    const successorId = String(successor?.id || "");
    const patch = {};

    if (String(plan.superseded_by_id || "") !== successorId) patch.superseded_by_id = successorId;

    if (CLOSED_STATES.includes(String(plan.execution_status || ""))) {
      // Histórico: conserva estado, imagen y trabajo. Solo se anota el sucesor.
      if (!Object.keys(patch).length) { unchanged += 1; return; }
      updates.push({
        id: plan.id,
        stage_key: plan.stage_key || "",
        keep_result: true,
        execution_status: plan.execution_status,
        patch,
      });
      return;
    }

    const reason = `La escena cambió a la versión ${current} después de compilar este plan (versión ${version}).`
      + (successorId
        ? " Se sustituyó por un plan de la versión vigente."
        : " Compila una revisión para volver a planificar.");

    if (String(plan.execution_status || "") !== "desactualizado") patch.execution_status = "desactualizado";
    if (String(plan.stale_reason || "") !== reason) patch.stale_reason = reason;

    if (!Object.keys(patch).length) { unchanged += 1; return; }
    updates.push({
      id: plan.id,
      stage_key: plan.stage_key || "",
      keep_result: false,
      execution_status: "desactualizado",
      patch,
    });
  });

  return { updates, omitted, unchanged };
}
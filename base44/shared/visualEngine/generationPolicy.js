// BID Visual Studio — política compartida de generación.
//
// Lógica pura: no importa Base44 ni el SDK. Recibe datos ya cargados y devuelve
// un veredicto uniforme que las rutas aplican ANTES de reservar cuota o enviar
// al proveedor. Una sola fuente de verdad para las tres rutas que generan.
//
// Modos explícitos, nunca mezclados:
//   plan            → ejecución de un RenderPlan. Exige plan vigente, escena y
//                     sistema compatibles y dependencias satisfechas.
//   stage           → etapa constructiva de una secuencia planificada. Exige un
//                     plan vigente para esa etapa.
//   stage_heredada  → etapa de una secuencia sin planificación (Visual Studio
//                     heredado). Se permite con aviso: no se inventa un plan.
//   conceptual      → render conceptual de variante. No requiere plan.
//
// Dependencias: solo se satisfacen con el estado real de la etapa requerida
// (completada con su propia imagen, o con plan aprobado). Una imagen generada
// en otro sitio no equivale a una etapa constructiva terminada.

import { classifyPlan } from "../renderEngine/validity.js";

export const GENERATION_MODES = {
  PLAN: "plan",
  STAGE: "stage",
  STAGE_LEGACY: "stage_heredada",
  CONCEPTUAL: "conceptual",
};

export const DEPENDENCY_LEVELS = ["aprobada", "completada", "pendiente"];

const text = (value) => String(value ?? "").trim();

function check(key, ok, { code = "", message = "", detail = "" } = {}) {
  return {
    key,
    ok: !!ok,
    code: ok ? "" : code,
    message: ok ? "" : message,
    detail,
  };
}

function verdict(mode, checks, extra = {}) {
  const failed = checks.filter((item) => !item.ok);
  return {
    ok: failed.length === 0,
    mode,
    code: failed[0]?.code || "",
    error: failed[0]?.message || "",
    detail: failed.map((item) => item.detail).filter(Boolean).join(" · "),
    checks,
    ...extra,
  };
}

// Nivel real de una etapa como dependencia de otra.
export function stageDependencyLevel(stage, approvedPlan = null) {
  if (!stage) return "pendiente";
  const done = String(stage.status || "") === "completado" && text(stage.image_uri) !== "";
  if (!done) return "pendiente";
  return String(approvedPlan?.approval_status || "") === "aprobada" ? "aprobada" : "completada";
}

function findTemplate(templates, stage) {
  const rows = Array.isArray(templates) ? templates : [];
  const key = text(stage?.stage_key);
  const byKey = key ? rows.find((row) => text(row.stage_key) === key) : null;
  if (byKey) return byKey;
  return rows.find((row) => Number(row.stage_order) === Number(stage?.stage_order)) || null;
}

// Dependencias declaradas por la plantilla del sistema, contra las etapas reales.
export function resolveStageDependencies({ stage, stages = [], templates = [], plans = [] } = {}) {
  const template = findTemplate(templates, stage);
  const required = Array.isArray(template?.requires) ? template.requires.map(text).filter(Boolean) : [];
  const optional = Array.isArray(template?.optional_requires) ? template.optional_requires.map(text).filter(Boolean) : [];
  const rows = Array.isArray(stages) ? stages : [];
  const planRows = Array.isArray(plans) ? plans : [];

  const evaluate = (stageKey) => {
    const target = rows.find((row) => text(row.stage_key) === stageKey) || null;
    const approvedPlan = target
      ? planRows.find((plan) => text(plan.stage_id) === text(target.id)
        && text(plan.approval_status) === "aprobada") || null
      : null;
    return {
      stage_key: stageKey,
      stage_id: target?.id || "",
      level: stageDependencyLevel(target, approvedPlan),
    };
  };

  const requiredRows = required.map(evaluate);
  return {
    declared: requiredRows.length > 0,
    required: requiredRows,
    optional: optional.map(evaluate),
    satisfied: requiredRows.filter((row) => row.level !== "pendiente"),
    pending: requiredRows.filter((row) => row.level === "pendiente"),
  };
}

function dependencyCheck(dependencies) {
  const pending = dependencies.pending.map((row) => row.stage_key).join(", ");
  return check("dependencias", dependencies.pending.length === 0, {
    code: "dependencia_pendiente",
    message: "Faltan etapas previas obligatorias.",
    detail: pending
      ? `Antes hay que terminar: ${pending}.`
      : "",
  });
}

const VALIDITY_CODES = {
  desactualizado: "plan_desactualizado",
  sustituido: "plan_desactualizado",
  historico: "plan_ya_ejecutado",
  en_ejecucion: "ejecucion_en_curso",
  indeterminado: "plan_indeterminado",
};

// Ejecución de un RenderPlan.
export function evaluatePlanExecution({
  plan,
  plans = [],
  stage = null,
  stages = [],
  templates = [],
  scene = null,
  system = null,
  access = {},
  quota = null,
} = {}) {
  const checks = [
    check("permisos", access?.canGenerate === true, {
      code: "permisos_insuficientes",
      message: "No tienes permiso para generar en esta sesión.",
    }),
  ];

  if (!plan) {
    return verdict(GENERATION_MODES.PLAN, [
      ...checks,
      check("plan_existe", false, { code: "plan_inexistente", message: "El plan no existe." }),
    ]);
  }

  if (!stage) {
    checks.push(check("etapa_existe", false, {
      code: "etapa_inexistente",
      message: "La etapa del plan ya no existe.",
    }));
  }

  const sceneVersion = Number(scene?.version) || 0;
  const validity = classifyPlan(plan, { sceneVersion, plans });
  // Un plan sin versión registrada queda indeterminado y NO se ejecuta: no se
  // puede confirmar que corresponda a la escena vigente. Se conserva tal cual y
  // no se le inventa una versión. La compatibilidad heredada vive en el modo
  // stage_heredada (secuencias sin planificación), nunca en permitir que un
  // plan indeterminado pase como vigente.
  checks.push(check("plan_vigente", validity.state === "vigente", {
    code: VALIDITY_CODES[validity.state] || "plan_desactualizado",
    message: validity.state === "historico"
      ? "Este plan ya se ejecutó y conserva su imagen."
      : validity.state === "indeterminado"
        ? "El plan no registra la versión de escena: no se puede confirmar que esté vigente."
        : "El plan no está vigente.",
    detail: validity.reason,
  }));

  if (plan.construction_system_id && system) {
    const sameSystem = Number(system.version) === Number(plan.construction_system_version);
    checks.push(check("sistema", sameSystem, {
      code: "sistema_cambiado",
      message: "La versión del sistema constructivo cambió.",
      detail: `El plan usa la versión ${plan.construction_system_version} y el sistema está en la ${system.version}.`,
    }));
  }

  const dependencies = resolveStageDependencies({ stage, stages, templates, plans });
  checks.push(dependencyCheck(dependencies));

  if (quota) {
    checks.push(check("cuota", quota.allowed !== false, {
      code: quota.code || "sin_cuota",
      message: quota.message || "No hay cuota disponible.",
    }));
  }

  return verdict(GENERATION_MODES.PLAN, checks, {
    dependencies,
    scene_version: sceneVersion,
    plan_scene_version: Number(plan.scene_version) || 0,
  });
}

// Generación de una etapa constructiva.
export function evaluateStageGeneration({
  stage,
  sequence = null,
  stages = [],
  templates = [],
  plans = [],
  scene = null,
  system = null,
  access = {},
  quota = null,
} = {}) {
  const checks = [
    check("permisos", access?.canGenerate === true, {
      code: "permisos_insuficientes",
      message: "No tienes permiso para generar en esta sesión.",
    }),
  ];

  if (!stage) {
    return verdict(GENERATION_MODES.STAGE, [
      ...checks,
      check("etapa_existe", false, { code: "etapa_inexistente", message: "La etapa no existe." }),
    ]);
  }

  const alreadyDone = String(stage.status || "") === "completado" && text(stage.image_uri) !== "";
  checks.push(check("etapa_pendiente", !alreadyDone, {
    code: "etapa_ya_generada",
    message: "Esta etapa ya tiene su imagen.",
  }));

  const sequencePlans = Array.isArray(plans) ? plans : [];
  const stagePlans = sequencePlans.filter((plan) => text(plan.stage_id) === text(stage.id));
  const sceneVersion = Number(scene?.version) || 0;
  const vigente = stagePlans.find(
    (plan) => classifyPlan(plan, { sceneVersion, plans: sequencePlans }).state === "vigente",
  ) || null;

  let mode = GENERATION_MODES.STAGE;
  if (!sequencePlans.length) {
    // Secuencia anterior al motor de planes: se conserva el flujo heredado y se
    // deja constancia. No se fabrica un plan para satisfacer la validación.
    mode = GENERATION_MODES.STAGE_LEGACY;
    checks.push(check("planificacion", true, {
      detail: "Secuencia sin planificación: se conserva el flujo heredado.",
    }));
  } else {
    const firstVerdict = stagePlans.length
      ? classifyPlan(stagePlans[0], { sceneVersion, plans: sequencePlans })
      : null;
    const indeterminate = firstVerdict?.state === "indeterminado";
    checks.push(check("planificacion", !!vigente, {
      code: stagePlans.length ? (indeterminate ? "plan_indeterminado" : "plan_desactualizado") : "plan_requerido",
      message: stagePlans.length
        ? (indeterminate
          ? "El plan de esta etapa no registra la versión de escena: no se puede confirmar que esté vigente."
          : "Ningún plan de esta etapa está vigente.")
        : "Esta etapa no tiene un plan compilado.",
      detail: vigente
        ? ""
        : (firstVerdict?.reason || "Compila la etapa antes de generarla."),
    }));
  }

  if (system && stage.system_key && system.system_key && text(stage.system_key) !== text(system.system_key)) {
    checks.push(check("sistema", false, {
      code: "sistema_cambiado",
      message: "La etapa no pertenece al sistema constructivo de la secuencia.",
      detail: `La etapa es de ${stage.system_key} y la secuencia usa ${system.system_key}.`,
    }));
  }

  const dependencies = resolveStageDependencies({ stage, stages, templates, plans: sequencePlans });
  checks.push(dependencyCheck(dependencies));

  if (quota) {
    checks.push(check("cuota", quota.allowed !== false, {
      code: quota.code || "sin_cuota",
      message: quota.message || "No hay cuota disponible.",
    }));
  }

  return verdict(mode, checks, {
    dependencies,
    plan_id: vigente?.id || "",
    scene_version: sceneVersion,
    stages_total: Number(sequence?.stages_total) || 0,
  });
}
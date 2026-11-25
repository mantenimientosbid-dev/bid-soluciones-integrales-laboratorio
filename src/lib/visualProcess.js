const RUNNING_PLANS = new Set(["en_cola", "ejecutando", "generando", "procesando"]);

export function visualPlanNeedsReview(plan) {
  return plan?.needs_review === true || !!plan?.execution_job_id && plan.remote_state === "desconocido"
    && ["error", "cancelado"].includes(plan.execution_status);
}

export function visualPlansByStage(plans) {
  const byStage = {};
  for (const plan of plans) {
    const previous = byStage[plan.stage_id];
    if (!previous || (!RUNNING_PLANS.has(previous.execution_status)
      && (RUNNING_PLANS.has(plan.execution_status)
        || (plan.created_date || "") > (previous.created_date || "")))) {
      byStage[plan.stage_id] = plan;
    }
  }
  return byStage;
}

export function proposalStageSequence(sequences, photoId, variantId) {
  if (!photoId || !variantId) return null;
  return sequences.find((item) => !item.is_deleted && item.visual_variant_id === variantId
    && (!item.source_image_id || item.source_image_id === photoId)) || null;
}

export function pendingVisualStages(stages, plansByStage = {}, legacySequence = false) {
  if (legacySequence) return [];
  return stages.filter((stage) => {
    const plan = plansByStage[stage.id];
    if (visualPlanNeedsReview(plan) || RUNNING_PLANS.has(plan?.execution_status)) return false;
    if (stage.status === "generando" && !plan?.retryable && plan?.remote_state !== "fallido") return false;
    return stage.stale === true || plan?.execution_status === "desactualizado"
      || !(stage.image_uri || stage.image_url || plan?.result_image_uri || plan?.has_result);
  });
}

export function executableVisualPlans(plans, stageIds) {
  const remaining = new Set(stageIds);
  return plans.filter((plan) => {
    if (!plan.id || !remaining.has(plan.stage_id) || plan.result_image_uri || plan.has_result
      || visualPlanNeedsReview(plan)
      || RUNNING_PLANS.has(plan.execution_status) || ["completado", "desactualizado", "cancelado"].includes(plan.execution_status)) return false;
    remaining.delete(plan.stage_id);
    return true;
  });
}

export async function prepareVisualProcess({ sequenceId, stages = [], plansByStage, needsRepair, prepare, compile }) {
  const current = sequenceId && !needsRepair ? { sequenceId, stages } : await prepare();
  if (!current) return null;
  if (!current.sequenceId || !current.stages.length) throw new Error("La secuencia todavía no tiene etapas disponibles.");
  const stageIds = pendingVisualStages(current.stages, plansByStage).map(({ id }) => id);
  const compiled = stageIds.length ? await compile(current.sequenceId, stageIds) : [];
  return { ...current, compilationRequested: stageIds.length > 0, plans: executableVisualPlans(compiled, stageIds) };
}

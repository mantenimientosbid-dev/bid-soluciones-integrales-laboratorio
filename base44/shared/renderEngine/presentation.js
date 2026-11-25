export function publicRenderPlan(plan) {
  return {
    id: plan.id,
    stage_id: plan.stage_id,
    stage_name: plan.stage_name,
    stage_order: plan.stage_order,
    execution_status: plan.execution_status,
    created_date: plan.created_date,
    has_result: !!plan.result_image_uri,
    in_flight: !!plan.execution_job_id && plan.execution_status === "ejecutando",
    needs_review: !!plan.execution_job_id && plan.remote_state === "desconocido"
      && ["error", "cancelado"].includes(plan.execution_status),
    retryable: plan.execution_status === "error" && plan.remote_state === "fallido",
  };
}

export function publicRenderExecution(payload) {
  return {
    ...(payload.status ? { status: payload.status } : {}),
    ...(payload.image_uri ? { image_ready: true } : {}),
    ...(payload.error ? { error: "No se pudo generar la imagen." } : {}),
  };
}

export function publicVisualStage(stage) {
  return {
    id: stage.id,
    stage_sequence_id: stage.stage_sequence_id,
    stage_name: stage.stage_name,
    stage_description: stage.stage_description,
    stage_order: stage.stage_order,
    status: stage.status,
    stale: stage.stale === true,
    image_uri: stage.image_uri,
    image_url: stage.image_url,
  };
}

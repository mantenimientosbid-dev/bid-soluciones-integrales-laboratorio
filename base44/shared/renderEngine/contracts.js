// BID Render Engine — contrato `bid.renderplan.v1`.
//
// Lógica pura: no importa Base44 ni el SDK. El documento del plan es la fuente
// de verdad de una generación: si algo no está en el plan, no se envía al motor.
//
// Reglas del contrato:
//  - Ningún campo guarda URLs firmadas ni tokens: solo referencias privadas.
//  - La huella de entradas es determinista: mismas entradas → mismo plan.
//  - Un plan aprobado no se reescribe: se crea otro plan que lo reemplaza.

export const RENDERPLAN_CONTRACT_VERSION = "bid.renderplan.v1";
export const RENDERPLAN_WORKFLOW_VERSION = "bid.render.workflow.v1";

export const EXECUTION_STATES = [
  "planificado",
  "en_cola",
  "ejecutando",
  "completado",
  "error",
  "desactualizado",
  "cancelado",
];

export const APPROVAL_STATES = ["pendiente", "aprobada", "rechazada", "ajustes"];

// ── Huella determinista ────────────────────────────────────────────────────
// FNV-1a de 32 bits aplicado dos veces con semillas distintas. No es una huella
// criptográfica: sirve para idempotencia y para detectar cambios de entrada.

export function stableStringify(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function fnv1a32(text, seed) {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function contentHash(value) {
  const text = stableStringify(value);
  return `${fnv1a32(text, 2166136261)}${fnv1a32(text, 146959810)}`;
}

// ── Construcción del documento ─────────────────────────────────────────────

function pointList(points) {
  return (Array.isArray(points) ? points : [])
    .map((p) => ({ x: Number(p?.x), y: Number(p?.y) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

function regionList(regions) {
  return (Array.isArray(regions) ? regions : []).map((region) => ({
    label: String(region?.label || ""),
    type: String(region?.type || ""),
    shape: String(region?.shape || ""),
    points: pointList(region?.points),
  }));
}

function elementList(list) {
  return (Array.isArray(list) ? list : []).map((item) => ({
    id: String(item?.id || ""),
    key: String(item?.key || item?.element_key || ""),
    label: String(item?.label || ""),
    element_type: String(item?.element_type || ""),
    material: String(item?.material || ""),
    finish: String(item?.finish || ""),
    color_hex: String(item?.color_hex || ""),
    hidden_by: Array.isArray(item?.hidden_by) ? item.hidden_by.map(String) : [],
  }));
}

export function buildPlanDocument(input = {}) {
  const geometry = input.geometry || {};
  const stageState = input.stage_state || {};
  const prompt = input.prompt || {};

  const plan = {
    render_plan_id: "",
    schema_version: RENDERPLAN_CONTRACT_VERSION,
    visual_session_id: String(input.visual_session_id || ""),
    visual_project_id: String(input.visual_project_id || ""),
    client_email: String(input.client_email || ""),
    project_id: String(input.project_id || ""),
    scene_id: String(input.scene_id || ""),
    scene_version: Number(input.scene_version) || 0,
    source_image_id: String(input.source_image_id || ""),
    source_image_reference: String(input.source_image_reference || ""),
    source_image_resolution: {
      width: Number(input.source_image_resolution?.width) || 0,
      height: Number(input.source_image_resolution?.height) || 0,
    },
    stage_sequence_id: String(input.stage_sequence_id || ""),
    stage_id: String(input.stage_id || ""),
    stage_key: String(input.stage_key || ""),
    stage_order: Number(input.stage_order) || 0,
    stage_name: String(input.stage_name || ""),
    construction_system_id: String(input.construction_system_id || ""),
    construction_system_version: Number(input.construction_system_version) || 0,
    construction_system_key: String(input.construction_system_key || ""),
    building_element_ids: (Array.isArray(input.building_element_ids) ? input.building_element_ids : []).map(String),
    operation: String(input.operation || ""),
    geometry: {
      bounds: geometry.bounds || null,
      elements: Array.isArray(geometry.elements) ? geometry.elements : [],
      coverage_norm: Number(geometry.coverage_norm) || 0,
      ...(geometry.selected_object ? { selected_object: geometry.selected_object } : {}),
    },
    intervention_regions: regionList(input.intervention_regions),
    protected_regions: regionList(input.protected_regions),
    binary_mask_reference: String(input.binary_mask_reference || ""),
    binary_mask_size: {
      width: Number(input.binary_mask_size?.width) || 0,
      height: Number(input.binary_mask_size?.height) || 0,
    },
    stage_state: {
      stage_key: String(stageState.stage_key || ""),
      stage_order: Number(stageState.stage_order) || 0,
      stage_name: String(stageState.stage_name || ""),
      operation: String(stageState.operation || input.operation || ""),
      present: elementList(stageState.present),
      visible: elementList(stageState.visible),
      hidden: elementList(stageState.hidden),
      appearing: Array.isArray(stageState.appearing) ? stageState.appearing.map(String) : [],
      closing: Array.isArray(stageState.closing) ? stageState.closing.map(String) : [],
      retired: Array.isArray(stageState.retired) ? stageState.retired.map(String) : [],
      ...(stageState.furniture_phase ? { furniture_phase: stageState.furniture_phase } : {}),
    },
    visible_elements: elementList(input.visible_elements),
    physically_installed_elements: elementList(input.physically_installed_elements),
    concealed_elements: elementList(input.concealed_elements),
    removed_elements: elementList(input.removed_elements),
    material_configuration: (Array.isArray(input.material_configuration) ? input.material_configuration : []).map((m) => ({
      name: String(m?.name || ""),
      color_hex: String(m?.color_hex || ""),
      finish: String(m?.finish || ""),
    })),
    camera_constraints: input.camera_constraints || {},
    visual_constraints: input.visual_constraints || {},
    reference_images: (Array.isArray(input.reference_images) ? input.reference_images : []).map((ref) => ({
      kind: String(ref?.kind || ""),
      id: String(ref?.id || ""),
      reference: String(ref?.reference || ""),
    })),
    provider_id: String(input.provider_id || ""),
    model_id: String(input.model_id || ""),
    model_version: String(input.model_version || ""),
    workflow_version: String(input.workflow_version || RENDERPLAN_WORKFLOW_VERSION),
    generation_parameters: input.generation_parameters || {},
    estimated_cost: typeof input.estimated_cost === "number" ? input.estimated_cost : null,
    cost_currency: String(input.cost_currency || "USD"),
    cost_basis: String(input.cost_basis || "proveedor_sin_precio_declarado"),
    cost_verifiable: !!input.cost_verifiable,
    approval_status: APPROVAL_STATES.includes(input.approval_status) ? input.approval_status : "pendiente",
    approval_reason: String(input.approval_reason || ""),
    approval_by_name: String(input.approval_by_name || ""),
    approval_at: String(input.approval_at || ""),
    execution_status: EXECUTION_STATES.includes(input.execution_status) ? input.execution_status : "planificado",
    idempotency_key: "",
    immutable_input_hash: "",
    created_at: String(input.created_at || ""),
    created_by: String(input.created_by || ""),
    warnings: Array.isArray(input.warnings) ? input.warnings : [],
    prompt_text: String(prompt.text || ""),
    prompt_sections: prompt.sections || {},
    stale_reason: String(input.stale_reason || ""),
    superseded_by_id: "",
  };

  // La huella cubre SOLO lo que determina la imagen. Cambiar un motivo de
  // aprobación o una marca de ejecución no cambia la huella.
  plan.immutable_input_hash = contentHash({
    scene: [plan.scene_id, plan.scene_version],
    source: [plan.source_image_id, plan.source_image_reference, plan.source_image_resolution],
    stage: [plan.stage_key, plan.stage_order, plan.operation],
    system: [plan.construction_system_id, plan.construction_system_version],
    elements: plan.building_element_ids,
    state: plan.stage_state,
    geometry: plan.geometry,
    regions: [plan.intervention_regions, plan.protected_regions],
    mask: [plan.binary_mask_reference, plan.binary_mask_size],
    materials: plan.material_configuration,
    provider: [plan.provider_id, plan.model_id, plan.model_version],
    params: plan.generation_parameters,
  });

  plan.idempotency_key = contentHash({ stage: plan.stage_id, input: plan.immutable_input_hash });
  plan.render_plan_id = `rp_${plan.idempotency_key.slice(0, 12)}`;

  return plan;
}

// ── Validación estructural ─────────────────────────────────────────────────

const FORBIDDEN_REFERENCE_PATTERNS = [
  /x-amz-signature/i,
  /x-goog-signature/i,
  /[?&]token=/i,
  /[?&]signature=/i,
  /[?&]expires=/i,
];

function hasSignature(value) {
  const text = String(value || "");
  return FORBIDDEN_REFERENCE_PATTERNS.some((pattern) => pattern.test(text));
}

function insideUnitBox(points) {
  return (points || []).every(
    (p) => Number(p.x) >= -0.001 && Number(p.x) <= 1.001 && Number(p.y) >= -0.001 && Number(p.y) <= 1.001,
  );
}

export function validatePlanDocument(plan = {}) {
  const errors = [];
  const push = (code, message) => errors.push({ code, message });

  if (plan.schema_version !== RENDERPLAN_CONTRACT_VERSION) {
    push("schema_version", `El plan no usa el contrato ${RENDERPLAN_CONTRACT_VERSION}.`);
  }
  ["render_plan_id", "stage_id", "operation", "scene_id", "source_image_id"].forEach((field) => {
    if (!String(plan[field] || "").trim()) push(`missing_${field}`, `Falta ${field} en el plan.`);
  });
  if (!plan.stage_state?.stage_order) push("missing_stage_order", "El plan no declara el orden de su etapa.");
  if (!plan.immutable_input_hash) push("missing_hash", "El plan no tiene huella de entradas.");

  const visible = new Set((plan.visible_elements || []).map((e) => e.id));
  const concealed = new Set((plan.concealed_elements || []).map((e) => e.id));
  const removed = new Set((plan.removed_elements || []).map((e) => e.id));

  visible.forEach((id) => {
    if (concealed.has(id)) push("visible_and_concealed", "Un elemento no puede estar visible y oculto en la misma etapa.");
    if (removed.has(id)) push("visible_and_removed", "Un elemento retirado no puede aparecer como visible.");
  });
  concealed.forEach((id) => {
    if (removed.has(id)) push("concealed_and_removed", "Un elemento retirado no puede figurar como oculto.");
  });

  [...(plan.intervention_regions || []), ...(plan.protected_regions || [])].forEach((region) => {
    if (!region?.points?.length) push("empty_region", "Una región no tiene puntos.");
    else if (!insideUnitBox(region.points)) push("region_out_of_bounds", `La región "${region.label}" sale del área de la imagen.`);
  });

  if (plan.operation === "remove" && !plan.binary_mask_reference) {
    push("missing_mask", "La operación Eliminar necesita una máscara binaria.");
  }

  const references = [
    plan.source_image_reference,
    plan.binary_mask_reference,
    ...(plan.reference_images || []).map((ref) => ref.reference),
  ];
  references.filter(Boolean).forEach((reference) => {
    if (hasSignature(reference)) {
      push("stored_signed_url", "El plan guarda una URL firmada: solo se permiten referencias privadas.");
    }
  });

  return { ok: errors.length === 0, errors };
}

// Transformación de lectura para consumidores externos (sin campos internos).
export function toPortablePlan(plan = {}) {
  return {
    contract: RENDERPLAN_CONTRACT_VERSION,
    render_plan_id: plan.render_plan_id,
    schema_version: plan.schema_version,
    scene: { id: plan.scene_id, version: plan.scene_version },
    source: {
      id: plan.source_image_id,
      resolution: plan.source_image_resolution,
      reference_kind: plan.source_image_reference ? "privada" : "sin_referencia",
    },
    stage: {
      id: plan.stage_id,
      key: plan.stage_key,
      order: plan.stage_order,
      name: plan.stage_name,
      operation: plan.operation,
    },
    system: {
      id: plan.construction_system_id,
      version: plan.construction_system_version,
      key: plan.construction_system_key,
    },
    elements: {
      visible: plan.visible_elements,
      installed: plan.physically_installed_elements,
      concealed: plan.concealed_elements,
      removed: plan.removed_elements,
    },
    geometry: plan.geometry,
    regions: { intervention: plan.intervention_regions, protected: plan.protected_regions },
    mask: { reference_kind: plan.binary_mask_reference ? "privada" : "sin_mascara", size: plan.binary_mask_size },
    provider: { id: plan.provider_id, model: plan.model_id, version: plan.model_version },
    cost: { estimated: plan.estimated_cost, currency: plan.cost_currency, basis: plan.cost_basis, verifiable: plan.cost_verifiable },
    status: { execution: plan.execution_status, approval: plan.approval_status },
    hashes: { input: plan.immutable_input_hash, idempotency: plan.idempotency_key },
    warnings: plan.warnings,
  };
}

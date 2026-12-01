// BID Render Engine — compilador de escenas.
//
// Recibe escena + elementos + sistema constructivo + secuencia + etapa y produce
// un RenderPlan determinista. El plan es la fuente de verdad: el prompt se deriva
// de él, no al revés.
//
// Lógica pura: no conoce Base44. El backend solo carga registros y guarda el
// resultado; toda la decisión constructiva ocurre aquí.
//
// Principios:
//  - Un elemento oculto sigue instalado; uno retirado deja de existir.
//  - No se inventan medidas: si el elemento no tiene geometría declarada, se
//    advierte y se planifica con la zona marcada.
//  - Si falta información imprescindible se devuelve error estructurado, no un
//    plan a medias.

import { resolveStageStates } from "../sceneEngine/states.js";
import { projectElementConfiguration } from "./elementConfiguration.js";
import { validateElementStageRules } from "../sceneEngine/dependencies.js";
import { validateRelations } from "../sceneEngine/relations.js";
import { buildPlanDocument, validatePlanDocument, RENDERPLAN_WORKFLOW_VERSION } from "./contracts.js";
import { buildRenderPrompt } from "./prompt.js";
import { applyEstimate } from "./budget.js";
import { checkCapabilities, requirementsFromPlan } from "./capabilities.js";
import { approvedProposalElementIssue, matchesProposalContour } from "../visualProposalScope.js";

export const STAGE_OPERATIONS = ["construct", "finish", "repair", "remove"];

const FURNITURE_PHASES = [
  { phase: "bastidor", installed: ["bastidor"], visible: ["bastidor"], hidden: [] },
  { phase: "paneles", installed: ["bastidor", "paneles"], visible: ["paneles"], hidden: ["bastidor"] },
  { phase: "juntas", installed: ["bastidor", "paneles", "juntas"], visible: ["paneles", "juntas"], hidden: ["bastidor"] },
  { phase: "acabado", installed: ["bastidor", "paneles", "juntas", "acabado"], visible: ["acabado"], hidden: ["bastidor", "paneles", "juntas"] },
];
const FURNITURE_STAGE_NAMES = [
  /(?:estructura|bastidor|armado)/,
  /(?:panel|forro|placa|revestimiento|forrad)/,
  /(?:junta|pasta|resane|encintado)/,
  /(?:acabado|pintura|terminacion)/,
];

function isFurnitureSequence(stages) {
  if (stages.length !== FURNITURE_PHASES.length) return false;
  return [...stages].sort((a, b) => Number(a.stage_order) - Number(b.stage_order)).every((stage, index) => {
    const label = `${stage.stage_key || ""} ${stage.stage_name || ""}`.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    return Number(stage.stage_order) === index + 1 && FURNITURE_STAGE_NAMES[index].test(label);
  });
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.items)) return value.items;
  return [];
}

function stageOrderMap(stages = []) {
  const map = new Map();
  asArray(stages).forEach((stage, index) => {
    const key = String(stage?.stage_key || "").trim();
    if (key) map.set(key, Number(stage?.stage_order) || index + 1);
  });
  return map;
}

function pointsOf(geometry) {
  if (Array.isArray(geometry?.points) && geometry.points.length) return geometry.points;
  if (geometry?.bounds) {
    const { x = 0, y = 0, w = 0, h = 0 } = geometry.bounds;
    return [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  }
  return [];
}

export function boundsOfPoints(points = []) {
  const list = asArray(points).filter((p) => Number.isFinite(Number(p?.x)) && Number.isFinite(Number(p?.y)));
  if (!list.length) return null;
  const xs = list.map((p) => Number(p.x));
  const ys = list.map((p) => Number(p.y));
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const w = Math.max(...xs) - x;
  const h = Math.max(...ys) - y;
  return {
    x: Number(x.toFixed(5)),
    y: Number(y.toFixed(5)),
    w: Number(w.toFixed(5)),
    h: Number(h.toFixed(5)),
  };
}

export function elementBounds(element) {
  return boundsOfPoints(pointsOf(element?.geometry)) || element?.geometry?.bounds || null;
}

function unionBounds(boxes = []) {
  const list = boxes.filter(Boolean);
  if (!list.length) return null;
  const x = Math.min(...list.map((b) => b.x));
  const y = Math.min(...list.map((b) => b.y));
  const right = Math.max(...list.map((b) => b.x + b.w));
  const bottom = Math.max(...list.map((b) => b.y + b.h));
  return {
    x: Number(x.toFixed(5)),
    y: Number(y.toFixed(5)),
    w: Number((right - x).toFixed(5)),
    h: Number((bottom - y).toFixed(5)),
  };
}

function brief(element) {
  return {
    id: String(element?.id || ""),
    key: String(element?.element_key || ""),
    label: String(element?.label || element?.element_code || ""),
    element_type: String(element?.element_type || ""),
    material: String(element?.material || ""),
    finish: String(element?.finish || ""),
    color_hex: String(element?.color_hex || ""),
  };
}

// ── Validación escena ↔ sistema (corrección 0.2 y 0.3 de Fase 2) ────────────
//
// No modifica nada: devuelve hallazgos para que el usuario decida.
export function validateSceneAgainstSystem({ scene, elements = [], system = null, systemStages = [], systemElements = [] }) {
  const errors = [];
  const warnings = [];
  const list = asArray(elements);
  const stageList = asArray(systemStages);
  const orders = stageList.map((s) => Number(s.stage_order) || 0).filter(Boolean);
  const maxOrder = orders.length ? Math.max(...orders) : 0;
  const orderByKey = stageOrderMap(stageList);

  if (!scene) errors.push({ code: "escena_inexistente", message: "La escena no existe." });
  if (!list.length) warnings.push({ code: "escena_sin_elementos", message: "La escena no tiene elementos constructivos: el plan solo usará la zona marcada." });

  validateElementStageRules(list).forEach((issue) => {
    errors.push({ code: issue.code, message: issue.message, element: issue.element });
  });

  const elementIds = list.map((e) => e.id);
  list.forEach((element) => {
    validateRelations(element.relations || [], { elementIds, selfId: element.id }).forEach((message) => {
      errors.push({ code: "relacion_invalida", message: `${element.label || element.id}: ${message}` });
    });

    if (maxOrder) {
      ["appears_stage", "partial_stage", "closes_stage", "removed_stage"].forEach((field) => {
        const value = Number(element[field]) || 0;
        if (value > maxOrder) {
          errors.push({
            code: "etapa_inexistente",
            message: `${element.label || element.id} usa la etapa ${value} en ${field}, pero el sistema solo tiene ${maxOrder}.`,
          });
        }
      });
    }

    // Estructura cubierta que "se retira": casi siempre es ocultamiento, no demolición.
    if (Number(element.closes_stage) > 0 && Number(element.removed_stage) > 0
      && Number(element.removed_stage) <= Number(element.closes_stage)
      && element.element_type !== "demolicion") {
      warnings.push({
        code: "retiro_de_estructura_cubierta",
        message: `${element.label || element.id} queda cubierto en la etapa ${element.closes_stage} y retirado en la ${element.removed_stage}. Si sigue instalado, debe usar ocultamiento y no retiro.`,
      });
    }
  });

  // Relaciones que apuntan a elementos eliminados lógicamente.
  const deletedIds = new Set(list.filter((e) => e.is_deleted).map((e) => e.id));
  list.forEach((element) => {
    (element.relations || []).forEach((relation) => {
      if (deletedIds.has(relation.target_id)) {
        errors.push({
          code: "referencia_eliminada",
          message: `${element.label || element.id} se relaciona con un elemento eliminado de la escena.`,
        });
      }
    });
  });

  if (!system) {
    warnings.push({
      code: "sistema_sin_version",
      message: "La secuencia usa la biblioteca heredada (sin versión). El plan se compila, pero no se validan reglas del sistema.",
    });
    return { ok: errors.length === 0, errors, warnings, max_order: maxOrder };
  }

  const systemElementKeys = new Map(asArray(systemElements).map((e) => [String(e.element_key || ""), e]));
  list.forEach((element) => {
    const key = String(element.element_key || "");
    if (!key) {
      warnings.push({ code: "elemento_sin_clave", message: `${element.label || element.id} no tiene clave de elemento: no se puede contrastar con el sistema.` });
      return;
    }
    const definition = systemElementKeys.get(key);
    if (!definition) {
      warnings.push({
        code: "elemento_sin_correspondencia",
        message: `${element.label || key} no existe en la versión ${system.version} del sistema "${system.name}".`,
      });
      return;
    }

    const expectedOrder = orderByKey.get(String(definition.appears_stage_key || ""));
    if (expectedOrder && Number(element.appears_stage || 1) !== expectedOrder) {
      warnings.push({
        code: "estado_no_corresponde",
        message: `${element.label || key} aparece en la etapa ${element.appears_stage || 1} en la escena y en la ${expectedOrder} según el sistema. Se respeta la escena; revisa cuál es correcta.`,
      });
    }

    const systemRelationTypes = new Set((definition.relations || []).map((r) => r.type));
    (element.relations || []).forEach((relation) => {
      if (systemRelationTypes.size && !systemRelationTypes.has(relation.type)) {
        warnings.push({
          code: "relacion_incompatible",
          message: `${element.label || key} usa la relación "${relation.type}", que el sistema no declara para ese elemento.`,
        });
      }
    });
  });

  return { ok: errors.length === 0, errors, warnings, max_order: maxOrder };
}

// ── Compilación ────────────────────────────────────────────────────────────

function proposalElements(elements, { scope, elementStage }, systemKey, systemVersion) {
  const active = scope.target_regions.filter((region) => region.type !== "conservar");
  const selected = scope.element;
  const frozenGeometry = new Map(active.filter((region) => region.element_id).map((region) => [region.element_id, region]));
  if (selected?.id) frozenGeometry.set(selected.id, selected.geometry);
  const relevant = elements.filter((element) => !element.is_deleted && element.status !== "archivado" && (
    frozenGeometry.has(element.id)
    || (element.technical_meta?.auto_created && element.system_key === systemKey
      && (!systemVersion || Number(element.technical_meta.system_version) === systemVersion)
      && active.some((region) => matchesProposalContour(region, element.geometry, 0.00001)))
  ));
  const ids = new Set(relevant.map((element) => element.id));
  return relevant.map((element) => {
    const stage = selected?.id === element.id ? elementStage : element;
    return {
      ...element,
      ...stage,
      ...(frozenGeometry.has(element.id) ? { geometry: frozenGeometry.get(element.id) } : {}),
      ...(selected?.id === element.id ? { label: selected.label, typology_key: selected.typology_key } : {}),
      relations: asArray(stage.relations).filter((relation) => ids.has(relation.target_id)),
      depends_on: asArray(stage.depends_on).filter((id) => ids.has(id)),
    };
  });
}

export function compileRenderPlan(ctx = {}) {
  const errors = [];
  const warnings = [];
  const {
    scene, elements: sceneElements = [], system = null, systemStages = [], systemElements = [],
    sequence, stage, stages = [], session = null, project = null,
    engineConfig = {}, provider = "", operation = "",
    instructions = "", materials = [], preserve = [], measurements = {},
    zone = "", projectTitle = "", sourceImage = null, referenceVariant = null, approvedDesign = null,
    now = new Date().toISOString(),
    createdBy = "",
  } = ctx;

  if (!scene) errors.push({ code: "escena_inexistente", message: "No hay escena maestra para compilar." });
  if (!stage) errors.push({ code: "etapa_inexistente", message: "No hay etapa seleccionada." });
  if (!sequence) errors.push({ code: "secuencia_inexistente", message: "No hay secuencia de etapas." });

  const scope = approvedDesign?.scope;
  const selectedObject = scope?.element;
  if (scope && (scope.source_image_id !== (sourceImage?.id || sequence?.source_image_id)
    || scope.source_image_id !== scene?.source_image_id)) {
    return {
      ok: false, errors: [{ code: "alcance_fuera_de_foto", message: "La escena y la secuencia deben conservar la fotografía de la propuesta." }],
      warnings, plan: null,
    };
  }
  const scopedRows = asArray(sceneElements);
  const elementIssue = approvedProposalElementIssue(scopedRows.find((element) => element.id === scope?.element?.id), approvedDesign || {});
  if (elementIssue) {
    return {
      ok: false, errors: [{ code: "objeto_aprobado_requiere_revision", message: elementIssue }],
      warnings, plan: null,
    };
  }
  const elements = scope
    ? proposalElements(scopedRows, approvedDesign, system?.system_key || sequence?.system_key,
      Number(system?.version || sequence?.system_version) || 0)
    : sceneElements;
  const validation = validateSceneAgainstSystem({
    scene, elements, system, systemStages, systemElements,
  });
  validation.errors.forEach((issue) => errors.push(issue));
  validation.warnings.forEach((issue) => warnings.push(issue));

  if (errors.length) return { ok: false, errors, warnings, plan: null };

  const resolvedOperation = STAGE_OPERATIONS.includes(operation)
    ? operation
    : STAGE_OPERATIONS.includes(stage.operation)
      ? stage.operation
      : "construct";

  const stateStages = asArray(systemStages).length
    ? asArray(systemStages)
    : asArray(stages).map((s) => ({ stage_key: s.stage_key, stage_name: s.stage_name, stage_order: s.stage_order }));

  const snapshots = resolveStageStates(asArray(elements), stateStages);
  const stageOrder = Number(stage.stage_order) || 0;
  const cabinet = asArray(elements).filter((item) => item.typology_key === "mueble_tablaroca"
    && !item.is_deleted && item.status !== "archivado");
  const furniturePhase = cabinet.length && isFurnitureSequence(stateStages)
    ? FURNITURE_PHASES[stageOrder - 1]
    : null;
  if (cabinet.length && /(?:^|_)(muro|barda|plafon)(?:_|$)/i.test(system?.system_key || sequence?.system_key || "")) {
    errors.push({ code: "sistema_incompatible_mueble", message: "El proceso de este mueble requiere un sistema compatible con mobiliario." });
    return { ok: false, errors, warnings, plan: null };
  }
  const snapshot = snapshots.find((s) => Number(s.stage_order) === stageOrder)
    || snapshots.find((s) => String(s.stage_key) === String(stage.stage_key))
    || null;

  if (!snapshot) {
    errors.push({ code: "estado_no_calculable", message: `No se pudo calcular el estado constructivo de la etapa ${stageOrder}.` });
    return { ok: false, errors, warnings, plan: null };
  }
  if (furniturePhase && cabinet.some((part) => !snapshot.present.some((item) => item.id === part.id))) {
    errors.push({ code: "mueble_fuera_de_fase", message: "El mueble debe permanecer instalado desde la fase de bastidor." });
    return { ok: false, errors, warnings, plan: null };
  }

  const byId = new Map(asArray(elements).map((element) => [element.id, element]));
  const withDetails = (items) => (items || []).map((item) => {
    const full = byId.get(item.id);
    return { ...brief(full || item), hidden_by: item.hidden_by || [] };
  });

  const visibleElements = withDetails(snapshot.visible);
  const installedElements = withDetails(snapshot.present);
  const concealedElements = withDetails(snapshot.hidden);
  const removedElements = (snapshot.states || [])
    .filter((state) => state.presence === "retirado")
    .map((state) => brief(byId.get(state.id) || state));

  const geometryElements = visibleElements.map((element) => {
    const stored = byId.get(element.id);
    // La configuración funcional visible también participa en la huella.
    const configuration = scope?.element?.id === element.id
      ? approvedDesign.elementConfiguration : projectElementConfiguration(stored);
    return {
      id: element.id,
      key: element.key,
      label: element.label,
      bounds: elementBounds(stored),
      ...(configuration ? { configuration } : {}),
    };
  });
  const missingGeometry = geometryElements.filter((item) => !item.bounds);
  if (missingGeometry.length) {
    warnings.push({
      code: "geometria_incompleta",
      message: `Sin geometría declarada para: ${missingGeometry.map((item) => item.label || item.key).join(", ")}. Se planifica con la zona marcada; no se deducen medidas.`,
    });
  }

  const interventionRegions = scope
    ? scope.target_regions.filter((region) => region.type !== "conservar") : asArray(scene.intervention_regions);
  const protectedRegions = scope
    ? scope.target_regions.filter((region) => region.type === "conservar") : asArray(scene.protected_regions);
  const regionBounds = boundsOfPoints(interventionRegions.flatMap((region) => region.points || []));
  const bounds = unionBounds([
    ...geometryElements.map((item) => item.bounds),
    regionBounds,
  ]);

  const sourceResolution = {
    width: Number(sourceImage?.width) || Number(scene.image_width) || 0,
    height: Number(sourceImage?.height) || Number(scene.image_height) || 0,
  };

  const maskReference = approvedDesign ? approvedDesign.maskUri : sequence?.mask_uri || "";
  const maskWidth = Number(scope ? scope.mask_size.width : sequence?.mask_width) || 0;
  const maskHeight = Number(scope ? scope.mask_size.height : sequence?.mask_height) || 0;
  if (maskReference && (!maskWidth || !maskHeight)) {
    warnings.push({ code: "mascara_sin_dimensiones", message: "La máscara no declara dimensiones: no se puede comprobar su correspondencia con la fotografía." });
  }

  const referenceImages = [];
  if (referenceVariant?.image_uri) {
    referenceImages.push({ kind: "variant", id: referenceVariant.id || "", reference: referenceVariant.image_uri });
  }
  if (referenceVariant?.image_url && !referenceVariant?.image_uri) {
    referenceImages.push({ kind: "variant_publica", id: referenceVariant.id || "", reference: referenceVariant.image_url });
  }

  const stageTemplate = asArray(systemStages).find(
    (item) => String(item.stage_key) === String(stage.stage_key),
  ) || null;

  const plan = buildPlanDocument({
    visual_session_id: session?.id || stage.visual_session_id || "",
    visual_project_id: session?.visual_project_id || stage.visual_project_id || "",
    client_email: session?.client_email || "",
    project_id: project?.id || "",
    scene_id: scene.id,
    scene_version: Number(scene.version) || 1,
    source_image_id: sourceImage?.id || scene.source_image_id || sequence?.source_image_id || "",
    source_image_reference: sourceImage?.file_uri || sourceImage?.file_url || scene.source_image_uri || "",
    source_image_resolution: sourceResolution,
    stage_sequence_id: sequence.id,
    stage_id: stage.id,
    stage_key: stage.stage_key || stageTemplate?.stage_key || "",
    stage_order: stageOrder,
    stage_name: stage.stage_name || stageTemplate?.stage_name || `Etapa ${stageOrder}`,
    construction_system_id: system?.id || "",
    construction_system_version: Number(system?.version) || 0,
    construction_system_key: system?.system_key || sequence?.system_key || "",
    building_element_ids: asArray(elements).filter((e) => !e.is_deleted).map((e) => e.id),
    operation: resolvedOperation,
    geometry: {
      bounds,
      elements: geometryElements,
      coverage_norm: bounds ? Number((bounds.w * bounds.h).toFixed(5)) : 0,
      ...(selectedObject?.typology_key === "barra" || selectedObject?.guide_region_id ? { selected_object: {
        ...selectedObject,
        ...(approvedDesign.elementConfiguration ? { configuration: approvedDesign.elementConfiguration } : {}),
      } } : {}),
    },
    intervention_regions: interventionRegions,
    protected_regions: protectedRegions,
    binary_mask_reference: maskReference,
    binary_mask_size: { width: maskWidth, height: maskHeight },
    stage_state: {
      stage_key: stage.stage_key || stageTemplate?.stage_key || "",
      stage_order: stageOrder,
      stage_name: stage.stage_name || stageTemplate?.stage_name || "",
      operation: resolvedOperation,
      present: installedElements,
      visible: visibleElements,
      hidden: concealedElements,
      appearing: snapshot.appearing || [],
      closing: snapshot.closing || [],
      retired: snapshot.retired || [],
      ...(furniturePhase ? { furniture_phase: {
        ...furniturePhase,
        element_ids: cabinet.map((item) => item.id),
        reference_variant_id: referenceVariant?.id || "",
      } } : {}),
    },
    visible_elements: visibleElements,
    physically_installed_elements: installedElements,
    concealed_elements: concealedElements,
    removed_elements: removedElements,
    material_configuration: approvedDesign ? approvedDesign.materials
      : asArray(materials).length ? asArray(materials) : (sequence?.materials || []),
    camera_constraints: {
      preserve_perspective: true,
      note: "Conservar encuadre, perspectiva y escala de la fotografía original.",
    },
    visual_constraints: {
      zone: zone || session?.zone_name || sequence?.zone || "",
      instructions: approvedDesign ? approvedDesign.instructions : instructions || sequence?.instructions || "",
      preserve_items: approvedDesign ? approvedDesign.preserve
        : asArray(preserve).length ? asArray(preserve) : (sequence?.preserve_items || []),
      measurements: approvedDesign ? approvedDesign.measurements
        : Object.keys(measurements || {}).length ? measurements : (sequence?.measurements || {}),
      total_stages: Number(sequence?.stages_total) || asArray(stages).length,
      project_title: projectTitle || project?.title || "",
    },
    reference_images: referenceImages,
    provider_id: provider,
    model_id: engineConfig?.models?.[resolvedOperation] || "",
    model_version: provider === "replicate_api" ? (engineConfig?.replicate_version || "") : "",
    workflow_version: RENDERPLAN_WORKFLOW_VERSION,
    generation_parameters: {
      mask_polarity: provider === "replicate_api" ? (engineConfig?.mask_polarity || "white_is_hole") : "",
      mask_supplied: !!maskReference,
      chain_input: Number(stageOrder) > 1 ? "etapa_anterior" : "escena_maestra",
      seed: null,
    },
    created_at: now,
    created_by: createdBy,
    warnings,
  });

  plan.stage_state.requires = Array.isArray(stageTemplate?.requires) ? stageTemplate.requires : [];

  const prompt = buildRenderPrompt(plan);
  plan.prompt_text = prompt.text;
  plan.prompt_sections = prompt.sections;

  const capability = checkCapabilities({
    provider,
    operation: resolvedOperation,
    requirements: requirementsFromPlan(plan),
  });
  capability.errors.forEach((issue) => errors.push(issue));
  capability.warnings.forEach((issue) => warnings.push(issue));

  const withCost = applyEstimate(plan, engineConfig);
  Object.assign(plan, withCost);
  plan.warnings = warnings;

  const docValidation = validatePlanDocument(plan);
  docValidation.errors.forEach((issue) => errors.push(issue));

  const providerRequest = {
    prompt: plan.prompt_text,
    operation: resolvedOperation,
    provider,
    model: plan.model_id,
    modelVersion: plan.model_version,
    image: plan.source_image_reference ? { kind: "private_reference", reference: plan.source_image_reference } : null,
    mask: plan.binary_mask_reference
      ? { kind: "private_reference", reference: plan.binary_mask_reference, polarity: plan.generation_parameters.mask_polarity || "white_is_hole" }
      : null,
    parameters: plan.generation_parameters,
    notes: capability.capabilities?.region_preservation === "instruccion"
      ? "El proveedor no garantiza geométricamente la zona: la máscara solo informa el recorte."
      : "",
  };

  return {
    ok: errors.length === 0,
    errors,
    warnings: plan.warnings,
    plan,
    provider_request: providerRequest,
    capabilities: capability.capabilities || null,
  };
}

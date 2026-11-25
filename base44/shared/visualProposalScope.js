import { GEOMETRY_SHAPES, normalizeShape, validateGeometry, polygonAreaNorm } from "./sceneEngine/geometry.js";
import { stageRange } from "./sceneEngine/states.js";
import { RELATION_TYPES } from "./sceneEngine/relations.js";
import { OPERATION_BY_INTERVENTION } from "./visualStudioPrompt.js";

const MAX_REGIONS = 100;
const MAX_POINTS = 8192;
const validCoordinate = (coordinate) => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1;
const safeLabel = (value) => typeof value === "string" ? value.replace(/[\r\n]/g, " ").trim().slice(0, 120) : "";
const validSize = (value) => Number.isSafeInteger(value) && value > 0;

function regionGeometry(region) {
  const shape = normalizeShape(region?.shape);
  const points = region?.points;
  if (!GEOMETRY_SHAPES.includes(shape) || !Array.isArray(points) || points.length > MAX_POINTS
    || points.some((point) => !validCoordinate(point?.x) || !validCoordinate(point?.y))
    || validateGeometry(shape, points)
    || (["rect", "line"].includes(shape) && points.length !== 2)) return null;

  const first = points[0];
  const last = points[1];
  if ((shape === "rect" && (first.x === last.x || first.y === last.y))
    || (shape === "polygon" && polygonAreaNorm(points) === 0)
    || (["brush", "line"].includes(shape) && points.every(({ x, y }) => x === first.x && y === first.y))) return null;

  return { shape, points: points.map(({ x, y }) => ({ x, y })) };
}

export function matchesProposalContour(candidate, stored, tolerance = 0) {
  return candidate.shape === normalizeShape(stored?.shape) && candidate.points.length === stored?.points?.length
    && candidate.points.every(({ x, y }, index) => (
      Math.abs(x - stored.points[index].x) <= tolerance && Math.abs(y - stored.points[index].y) <= tolerance
    ));
}

function matchedElement({ region, element, scene, source, session, elementId }) {
  if (!elementId) return null;
  if (!element || element.id !== elementId || element.is_deleted || element.status === "archivado" || !scene || scene.is_deleted
    || element.visual_scene_id !== scene.id || scene.visual_session_id !== session.id
    || scene.source_image_id !== source.id
    || (element.visual_session_id && element.visual_session_id !== session.id)
    || (scene.visual_project_id && scene.visual_project_id !== session.visual_project_id)
    || (element.visual_project_id && element.visual_project_id !== session.visual_project_id)
    || !region) {
    throw new Error("El objeto seleccionado no corresponde a una zona de esta fotografía. Revisa la selección.");
  }
  const system = element.technical_meta?.system;
  return {
    id: element.id,
    label: safeLabel(element.label),
    typology_key: safeLabel(element.typology_key),
    system_id: system?.key === element.system_key ? safeLabel(system?.id) : "",
    system_key: safeLabel(element.system_key),
    geometry: { shape: region.shape, points: region.points },
  };
}

export function buildProposalScope({ source, session, body, operation, storedRegions, element, scene }) {
  if (!session || !source || source.is_deleted || source.is_original === false
    || source.id !== body.source_image_id || source.visual_session_id !== session.id
    || (source.visual_project_id && source.visual_project_id !== session.visual_project_id)
    || (body.source_image_uri && source.file_uri !== body.source_image_uri)
    || (body.source_image_url && source.file_url !== body.source_image_url)
    || (!source.file_uri && !source.file_url)) {
    throw new Error("La fotografía original no corresponde a esta sesión.");
  }

  const width = Number(body.mask_width);
  const height = Number(body.mask_height);
  if (typeof body.mask_uri !== "string" || !body.mask_uri.trim() || body.mask_url
    || body.mask_operation !== operation || !validSize(width) || !validSize(height)
    || (Number(source.width) > 0 && Number(source.width) !== width)
    || (Number(source.height) > 0 && Number(source.height) !== height)) {
    throw new Error("La máscara debe corresponder a la acción y al tamaño de la fotografía original.");
  }

  const raw = body.target_regions;
  if (!Array.isArray(raw) || !raw.length || raw.length > MAX_REGIONS) {
    throw new Error("Selecciona las zonas marcadas en la fotografía antes de generar.");
  }

  const ownRegions = storedRegions.filter((row) => !row.is_deleted
    && row.source_image_id === source.id && row.visual_session_id === session.id);
  const matchedIds = new Set();
  const targetRegions = raw.map((region) => {
    const geometry = regionGeometry(region);
    if (!geometry) throw new Error("La geometría de una zona debe tener un contorno válido dentro de la fotografía.");
    if (OPERATION_BY_INTERVENTION[region.type] !== operation && region.type !== "conservar") {
      throw new Error("Una zona seleccionada no corresponde a la acción elegida.");
    }
    // Un ID es preferible. Para marcas antiguas, se admite una coincidencia
    // única por forma y vértices dentro de la misma fotografía.
    const matches = ownRegions.filter((stored) => stored.type === region.type
      && (!region.id || stored.id === region.id) && matchesProposalContour(geometry, stored));
    const stored = matches[0];
    if (matches.length !== 1 || matchedIds.has(stored.id)) {
      throw new Error("Una zona seleccionada no coincide con la zona guardada. Revisa los contornos en Diseñar.");
    }
    matchedIds.add(stored.id);
    return {
      id: stored.id, type: stored.type, label: safeLabel(stored.label),
      element_id: stored.element_id || "", ...geometry,
    };
  });

  const active = targetRegions.filter((region) => region.type !== "conservar");
  if (!active.length || active.reduce((total, region) => total + region.points.length, 0) > MAX_POINTS) {
    throw new Error("Selecciona al menos una zona válida para la acción elegida.");
  }
  if (ownRegions.some((region) => region.type === "conservar" && !matchedIds.has(region.id))) {
    throw new Error("Falta una zona a conservar. Revisa la selección en Diseñar.");
  }

  const elementId = body.target_element_id || "";
  const elementRegion = elementId && active.find((region) => region.element_id === elementId)
    || (elementId && active.find((region) => !region.element_id && matchesProposalContour(region, element?.geometry, 0.00001)));
  const selectedElement = matchedElement({ region: elementRegion, element, scene, source, session, elementId });
  if (selectedElement) elementRegion.element_id = selectedElement.id;

  return {
    version: 1,
    source_image_id: source.id,
    operation,
    mask_size: { width, height },
    target_regions: targetRegions,
    element: selectedElement,
  };
}

export function projectProposalElementStage(element) {
  const { appears, partial, closes, removed } = stageRange(element);
  return {
    element_type: safeLabel(element.element_type),
    element_key: safeLabel(element.element_key),
    element_code: safeLabel(element.element_code),
    material: safeLabel(element.material),
    finish: safeLabel(element.finish),
    color_hex: safeLabel(element.color_hex),
    appears_stage: appears,
    partial_stage: partial,
    closes_stage: closes,
    removed_stage: removed,
    relations: (Array.isArray(element.relations) ? element.relations : [])
      .filter((item) => RELATION_TYPES.includes(item?.type) && typeof item.target_id === "string" && item.target_id)
      .map(({ type, target_id }) => ({ type, target_id })),
    depends_on: (Array.isArray(element.depends_on) ? element.depends_on : []).filter((id) => typeof id === "string" && id),
  };
}

export function approvedProposalElementIssue(element, { scope, elementStage } = {}) {
  if (!scope?.element) return "";
  if (!elementStage) return "La propuesta aprobada requiere revisión porque no conserva las etapas del objeto.";
  if (!element || element.id !== scope.element.id || element.is_deleted || element.status === "archivado") {
    return "El objeto de la propuesta aprobada ya no está disponible. Revisa la propuesta antes de preparar etapas.";
  }
  return "";
}

export async function loadApprovedProposalDesign(sr, variant) {
  if (!variant || variant.is_deleted || variant.status !== "aprobada") {
    throw new Error("Aprueba la propuesta antes de preparar las etapas.");
  }
  const rows = variant.image_uri
    ? await sr.entities.AIProcessingJob.filter({
      visual_session_id: variant.visual_session_id, output_uri: variant.image_uri, status: "completado",
    }, { sort: "-created_date", limit: 10 })
    : [];
  const jobs = Array.isArray(rows) ? rows : rows?.items || [];
  // Una copia autorizada conserva la imagen privada de la propuesta original.
  const job = jobs.find((item) => item.visual_variant_id && item.engine_meta?.design_scope);
  if (!job && !variant.design_scope) return null;
  const meta = job?.engine_meta;
  const scope = meta?.design_scope;
  if (scope?.version !== 1 || !job?.mask_url || !scope.target_regions?.length
    || !validSize(scope.mask_size?.width) || !validSize(scope.mask_size?.height)) {
    throw new Error("No se pudo recuperar el alcance guardado de la propuesta.");
  }
  if (scope.source_image_id !== variant.source_image_id || meta.source_image_id !== variant.source_image_id) {
    throw new Error("La propuesta no corresponde a la fotografía seleccionada.");
  }
  const design = {
    scope, maskUri: job.mask_url, instructions: meta.instructions || "",
    materials: meta.materials || [], preserve: meta.preserve_items || [], measurements: meta.measurements || {},
    elementConfiguration: meta.design_element_configuration ?? null,
    elementStage: meta.design_element_stage ?? null,
  };
  if (scope.element) {
    const selected = design.elementStage
      ? await sr.entities.BuildingElement.get(scope.element.id).catch((error) => error.status === 404 ? null : Promise.reject(error))
      : null;
    const issue = approvedProposalElementIssue(selected, design);
    if (issue) throw new Error(issue);
    if (selected.visual_session_id && selected.visual_session_id !== variant.visual_session_id) {
      throw new Error("El objeto de la propuesta aprobada pertenece a otra sesión.");
    }
  }
  return design;
}

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { publicVisualStage } from '../../shared/renderEngine/presentation.js';
import { loadApprovedProposalDesign, matchesProposalContour } from '../../shared/visualProposalScope.js';
import { canTrackVisualWork } from '../../shared/visualWorkTracking.js';
import { resolveVisualTarget, sanitizeMessage } from '../../shared/visualStudioAccess.js';
import {
  COORDINATE_SYSTEM, geometrySummary, orientationFor, validateGeometry,
} from '../../shared/sceneEngine/geometry.js';
import { resolveStageStates } from '../../shared/sceneEngine/states.js';
import { validateRelations, RELATION_TYPES } from '../../shared/sceneEngine/relations.js';
import { validateElementStageRules, canReorder, normalizeStages } from '../../shared/sceneEngine/dependencies.js';
import {
  diffRegions, summarizeDiff, hasChanges, outdatedElements, affectedStageOrders, regionsSignature,
} from '../../shared/sceneEngine/sync.js';
import { buildSceneExport } from '../../shared/sceneEngine/contracts.js';
import {
  buildAutoProposal, autoKey, findRelationCycles, findReciprocalPairs,
} from '../../shared/sceneEngine/autoScene.js';
import { buildFunctionalGeometry, deriveDimensions, filterClassOnlyKeys } from '../../shared/sceneEngine/functionalGeometry.js';
import { measurementErrors, MEASUREMENT_SOURCES as MEASURE_SOURCES } from '../../shared/constructionCore.js';
import { prepareSceneFromProposal as runPrepareScene } from '../../shared/sceneEngine/prepareScene.js';

// BID Scene Engine — Fase 2.
//
// Acciones:
//   save_element    → crea o actualiza un elemento constructivo (con relaciones).
//   archive_element → retira un elemento de la escena (eliminación lógica).
//   sync_preview    → compara regiones del editor contra el snapshot de la escena.
//   sync_apply      → aplica la sincronización elegida, con versión optimista.
//   states          → estados constructivos por etapa (presencia y visibilidad).
//   reorder_stage   → reordena una etapa si no rompe dependencias obligatorias.
//   export          → escena en JSON con contrato v2 (o v1 por transformación).
//   estado          → lectura de la escena y sus elementos.
//
// No genera imágenes ni consume IA.

const MAX_HISTORY = 40;
const ELEMENT_TYPES = [
  'muro', 'perfil_metalico', 'panel_yeso', 'panel_cementicio', 'columna', 'viga', 'cubierta',
  'piso', 'recubrimiento', 'puerta', 'ventana', 'demolicion', 'otro',
];
const MEASUREMENT_SOURCES = ['sin_escala', 'declarada', 'calibrada'];
const SYNC_MODES = ['regiones', 'geometria', 'conservar'];

function asList(rows) {
  if (Array.isArray(rows)) return rows;
  if (rows && Array.isArray(rows.items)) return rows.items;
  return [];
}

// Resumen de escena para respuestas de escritura: el snapshot completo de
// regiones solo viaja en la lectura (`estado`) y en la exportación.
function sceneSummary(scene) {
  if (!scene) return null;
  return {
    id: scene.id,
    scene_code: scene.scene_code,
    version: Number(scene.version) || 1,
    sync_status: scene.sync_status || 'sincronizada',
    elements_count: Number(scene.elements_count) || 0,
    intervention_regions_count: (scene.intervention_regions || []).length,
    protected_regions_count: (scene.protected_regions || []).length,
    scale: scene.scale || { source: 'sin_escala' },
    history: (scene.history || []).slice(-5),
  };
}

function historyEntry(user, action, detail) {
  return {
    when: new Date().toISOString(),
    by: user?.full_name || user?.email || '',
    action,
    detail: String(detail || '').slice(0, 400),
  };
}

async function sceneForImage(sr, sessionId, sourceImageId) {
  const rows = await sr.entities.VisualScene
    .filter({ visual_session_id: sessionId, source_image_id: sourceImageId })
    .catch(() => []);
  return asList(rows).filter((s) => !s.is_deleted)[0] || null;
}

async function latestScene(sr, sessionId) {
  const rows = await sr.entities.VisualScene
    .filter({ visual_session_id: sessionId }, { sort: '-created_date', limit: 1 })
    .catch(() => []);
  return asList(rows).filter((s) => !s.is_deleted)[0] || null;
}

async function sceneElements(sr, sceneId) {
  const rows = await sr.entities.BuildingElement
    .filter({ visual_scene_id: sceneId }, { sort: 'created_date', limit: 200 })
    .catch(() => []);
  return asList(rows).filter((e) => !e.is_deleted);
}

// Regiones actuales del editor, separadas como las guarda la escena.
async function editorRegions(sr, sessionId, sourceImageId) {
  // Mismo orden que usa el editor (order_index): el índice de región de un
  // elemento debe apuntar a la misma marca que ve el usuario en pantalla.
  const rows = await sr.entities.EditRegion
    .filter({ visual_session_id: sessionId, source_image_id: sourceImageId }, 'order_index')
    .catch(() => []);
  const list = asList(rows);
  const toRegion = (r) => ({
    label: r.label || '',
    type: r.type || '',
    shape: r.shape || '',
    points: r.points || [],
  });
  return {
    all: list,
    intervention: list.filter((r) => r.type !== 'conservar').map(toRegion),
    protected: list.filter((r) => r.type === 'conservar').map(toRegion),
  };
}

async function ensureScene(base44, user, session, sourceImage) {
  const sr = base44.asServiceRole;
  const existing = await sceneForImage(sr, session.id, sourceImage.id);
  if (existing) return existing;

  const width = Number(sourceImage.width) || 0;
  const height = Number(sourceImage.height) || 0;
  const regions = await editorRegions(sr, session.id, sourceImage.id);

  return await base44.entities.VisualScene.create({
    visual_session_id: session.id,
    visual_project_id: session.visual_project_id || '',
    client_email: session.client_email || '',
    scene_code: `ESC-${String(session.id).slice(-6).toUpperCase()}`,
    version: 1,
    source_image_id: sourceImage.id,
    source_image_uri: sourceImage.file_uri || '',
    image_width: width,
    image_height: height,
    image_orientation: orientationFor(width, height),
    coordinate_system: COORDINATE_SYSTEM,
    scale: { source: 'sin_escala', confidence: 'sin_dato' },
    intervention_regions: regions.intervention,
    protected_regions: regions.protected,
    identified_objects: [],
    extra_source_image_ids: [],
    sync_status: 'sincronizada',
    sync: {
      checked_at: new Date().toISOString(),
      regions_signature: regionsSignature(regions.intervention),
      differences: { added: 0, removed: 0, changed: 0 },
      elements_outdated: 0,
    },
    elements_count: 0,
    status: 'activa',
    created_by_name: user?.full_name || user?.email || '',
    history: [historyEntry(user, 'escena_creada', `Escena maestra de ${width}×${height} px`)],
  });
}

async function bumpScene(base44, sr, scene, user, action, detail, extra = {}) {
  const count = await sr.entities.BuildingElement
    .count({ visual_scene_id: scene.id, is_deleted: { $ne: true } })
    .catch(() => 0);
  const history = [...(scene.history || []), historyEntry(user, action, detail)].slice(-MAX_HISTORY);
  return await base44.entities.VisualScene.update(scene.id, {
    version: (Number(scene.version) || 1) + 1,
    elements_count: count,
    history,
    ...extra,
  });
}

async function recordVersion(base44, user, { scene, changeType, reason, mode, regions, elementsAffected = [], stagesAffected = [] }) {
  return await base44.entities.SceneVersion.create({
    visual_scene_id: scene.id,
    visual_session_id: scene.visual_session_id,
    version: Number(scene.version) || 1,
    previous_version: Math.max(0, (Number(scene.version) || 1) - 1),
    change_type: changeType,
    reason: String(reason || '').slice(0, 400),
    author_name: user?.full_name || user?.email || '',
    regions_intervention: regions?.intervention || scene.intervention_regions || [],
    regions_protected: regions?.protected || scene.protected_regions || [],
    elements_affected: elementsAffected,
    stages_affected: stagesAffected,
    sync_mode: SYNC_MODES.includes(mode) ? mode : undefined,
  });
}

// `technical_meta` es un objeto libre en el esquema: aquí se acota a valores
// primitivos y a listas cortas de objetos planos, para que no entre cualquier
// cosa y para que la configuración quepa sin romper el registro.
const META_MAX_KEYS = 40;
const META_SCALARS = ['string', 'number', 'boolean'];

function scalarOrNull(value, limit = 300) {
  if (value === null || value === undefined) return null;
  if (!META_SCALARS.includes(typeof value)) return null;
  return typeof value === 'string' ? value.slice(0, limit) : value;
}

function sanitizeTechnicalMeta(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  Object.keys(raw).slice(0, META_MAX_KEYS).forEach((key) => {
    const name = String(key).slice(0, 40);
    const value = raw[key];
    if (value === null || value === undefined) return;

    if (META_SCALARS.includes(typeof value)) {
      out[name] = scalarOrNull(value);
      return;
    }
    if (Array.isArray(value)) {
      out[name] = value
        .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
        .slice(0, 20)
        .map((item) => {
          const entry = {};
          Object.keys(item).slice(0, 8).forEach((field) => {
            const scalar = scalarOrNull(item[field], 120);
            if (scalar !== null) entry[String(field).slice(0, 40)] = scalar;
          });
          return entry;
        });
      return;
    }
    if (typeof value === 'object') {
      const nested = {};
      Object.keys(value).slice(0, 8).forEach((field) => {
        const scalar = scalarOrNull(value[field], 120);
        if (scalar !== null) nested[String(field).slice(0, 40)] = scalar;
      });
      out[name] = nested;
    }
  });
  return out;
}

function elementPayload({ scene, session, user, element, summary }) {
  const source = MEASUREMENT_SOURCES.includes(element?.measurement_source)
    ? element.measurement_source
    : 'sin_escala';

  const typologyKey = String(element?.typology_key || '').slice(0, 60);
  const measurements = (Array.isArray(element?.measurements) ? element.measurements : [])
    .slice(0, 40)
    .map((measure) => ({
      key: String(measure?.key || '').slice(0, 60),
      value: Number(measure?.value),
      unit: String(measure?.unit || '').slice(0, 12),
      source: MEASURE_SOURCES.includes(String(measure?.source)) ? String(measure.source) : 'declarada',
      verified: measure?.verified === true,
      source_id: String(measure?.source_id || '').slice(0, 60),
    }));

  const technical = sanitizeTechnicalMeta(element?.technical_meta);
  if (Number.isInteger(Number(element?.region_index)) && Number(element?.region_index) >= 0) {
    technical.region_index = Number(element.region_index);
  }

  // La geometría funcional se deriva en el servidor: la clase nunca la decide
  // el navegador y un campo de otra clase no llega a guardarse.
  const functionalGeometry = buildFunctionalGeometry({
    typologyKey,
    measurements,
    technicalMeta: technical,
  });
  // Lo que se guarda tampoco puede llevar campos de otra clase: un tocador no
  // conserva un nicho vertical ni aunque el cliente lo mande.
  const storedMeta = filterClassOnlyKeys(technical, functionalGeometry.geometry_class);
  const derived = deriveDimensions(functionalGeometry);
  const dims = element?.dimensions || {};

  return {
    visual_scene_id: scene.id,
    visual_session_id: session.id,
    visual_project_id: session.visual_project_id || '',
    client_email: session.client_email || '',
    element_type: ELEMENT_TYPES.includes(element?.element_type) ? element.element_type : 'otro',
    element_key: String(element?.element_key || '').slice(0, 60),
    label: String(element?.label || '').slice(0, 120),
    system_key: String(element?.system_key || '').slice(0, 60),
    system_label: String(element?.system_label || '').slice(0, 120),
    typology_key: typologyKey,
    component_key: String(element?.component_key || '').slice(0, 60),
    measurements,
    geometry: summary,
    // Con medidas capturadas, las dimensiones generales se derivan de la clase
    // funcional. Sin medidas se conserva lo que mande el cliente, para que los
    // elementos anteriores sigan guardándose igual.
    dimensions: derived || {
      width_m: Number(dims.width_m) || 0,
      height_m: Number(dims.height_m) || 0,
      depth_m: Number(dims.depth_m) || 0,
      thickness_m: Number(dims.thickness_m) || 0,
    },
    measurement_source: source,
    confidence: source === 'calibrada' ? 'alta' : source === 'declarada' ? 'media' : 'sin_dato',
    material: String(element?.material || '').slice(0, 120),
    finish: String(element?.finish || '').slice(0, 120),
    color_hex: String(element?.color_hex || '').slice(0, 12),
    appears_stage: Math.max(1, Number(element?.appears_stage) || 1),
    partial_stage: Math.max(0, Number(element?.partial_stage) || 0),
    closes_stage: Math.max(0, Number(element?.closes_stage) || 0),
    removed_stage: Math.max(0, Number(element?.removed_stage) || 0),
    relations: Array.isArray(element?.relations)
      ? element.relations
        .filter((r) => r && RELATION_TYPES.includes(r.type) && r.target_id)
        .slice(0, 40)
        .map((r) => ({ type: r.type, target_id: r.target_id }))
      : [],
    depends_on: Array.isArray(element?.depends_on) ? element.depends_on.slice(0, 20) : [],
    technical_meta: { ...storedMeta, functional_geometry: functionalGeometry },
    notes: String(element?.notes || '').slice(0, 600),
    created_by_name: user?.full_name || user?.email || '',
  };
}

// Marca como desactualizadas (sin borrar) las etapas afectadas de la secuencia.
async function markStagesStale(sr, scene, orders, reason) {
  if (!orders.length) return 0;
  const sequences = asList(await sr.entities.StageSequence.filter({ visual_session_id: scene.visual_session_id }));
  let count = 0;
  for (const sequence of sequences.filter((row) => !row.is_deleted && (row.scene_id
    ? row.scene_id === scene.id
    : !!scene.source_image_id && row.source_image_id === scene.source_image_id))) {
    const rows = await sr.entities.VisualStage.filter({ stage_sequence_id: sequence.id }, { limit: 100 });
    for (const stage of asList(rows).filter((row) => orders.includes(Number(row.stage_order)) && row.image_uri)) {
      await sr.entities.VisualStage.update(stage.id, { stale: true, stale_reason: String(reason || '').slice(0, 300) });
      count += 1;
    }
  }
  return count;
}

// La escritura de la preparación vive en el módulo compartido; aquí solo se le
// pasan los helpers de escena de este archivo. El flujo real y la preparación
// de prueba usan la misma implementación.
const prepareSceneFromProposal = (args) => runPrepareScene({
  ...args,
  ensureScene, bumpScene, recordVersion, elementPayload, sceneSummary,
});

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'estado');
    const sr = base44.asServiceRole;

    if (action === 'progress_access' || action === 'progress_add') {
      const write = action === 'progress_add';
      const access = await resolveVisualTarget(base44, user, body?.session_id || '', { write });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session, project, obra } = access;
      const variant = body?.variant_id ? await sr.entities.VisualVariant.get(String(body.variant_id)).catch(() => null) : null;
      const approval = variant?.visual_session_id === session.id && variant?.visual_project_id === project?.id ? variant : null;
      const orderId = project?.order_id || obra?.order_id;
      const order = orderId ? await sr.entities.ServiceOrder.get(orderId).catch(() => null) : null;
      const available = !!project && (!orderId || !!order) && canTrackVisualWork(approval, order, obra);
      if (!write) {
        const editing = available && await resolveVisualTarget(base44, user, session.id, { write: true });
        return Response.json({ available, can_upload: !!editing && !editing.error });
      }
      if (!available) return Response.json({ error: 'El seguimiento requiere una propuesta aprobada y una obra confirmada.' }, { status: 409 });
      const fileUri = String(body?.file_uri || '');
      const stage = String(body?.stage || '');
      if (!fileUri || /^https?:/i.test(fileUri) || !['durante', 'final'].includes(stage)) {
        return Response.json({ error: 'Agrega una fotografía privada y elige el momento del avance.' }, { status: 400 });
      }
      const photo = await sr.entities.ProgressPhoto.create({
        visual_project_id: project.id, variant_id: approval.id, file_uri: fileUri,
        client_email: session.client_email || project.client_email || "", stage,
        taken_by_name: user.full_name || user.email || "", taken_at: new Date().toISOString(),
      });
      return Response.json({ id: photo.id });
    }

    if (action === 'sync_region_geometry') {
      const access = await resolveVisualTarget(base44, user, body?.session_id || '', { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const sourceId = String(body?.source_image_id || '');
      const scene = sourceId ? await sceneForImage(sr, access.session.id, sourceId) : null;
      if (!scene) return Response.json({ error: 'No se encontró la ficha de esa fotografía.' }, { status: 404 });
      const ids = Array.isArray(body?.region_ids) ? [...new Set(body.region_ids.map(String))].slice(0, 100) : [];
      const changes = [];
      for (const id of ids) {
        const region = await sr.entities.EditRegion.get(id);
        if (!region || region.visual_session_id !== access.session.id || region.source_image_id !== sourceId || !region.element_id) {
          return Response.json({ error: 'La zona no corresponde a esta fotografía.' }, { status: 409 });
        }
        const element = await sr.entities.BuildingElement.get(region.element_id);
        if (!element || element.is_deleted || element.visual_scene_id !== scene.id
          || validateGeometry(region.shape, region.points)) {
          return Response.json({ error: 'No se pudo vincular la geometría guardada a la figura.' }, { status: 409 });
        }
        const geometry = geometrySummary({
          shape: region.shape, points: region.points, imageWidth: scene.image_width,
          imageHeight: scene.image_height, pixelsPerMeter: scene?.scale?.pixels_per_meter,
        });
        changes.push({ element, geometry, regionIndex: Number(region.order_index) || 0 });
      }
      for (const { element, geometry, regionIndex } of changes) {
        await sr.entities.BuildingElement.update(element.id, {
          geometry, version: (Number(element.version) || 1) + 1,
          technical_meta: { ...element.technical_meta, region_index: regionIndex },
        });
      }
      if (changes.length) {
        const updated = await bumpScene(base44, sr, scene, user, 'elemento_actualizado', 'Geometría de la figura actualizada desde la fotografía.');
        await recordVersion(base44, user, {
          scene: updated, changeType: 'elemento_actualizado', elementsAffected: changes.map(({ element }) => element.id),
        });
      }
      return Response.json({ saved: changes.length });
    }

    // ── save_element ────────────────────────────────────────────────────────
    if (action === 'save_element') {
      const access = await resolveVisualTarget(base44, user, body?.session_id || '', { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const sourceImageId = body?.source_image_id || session.active_source_image_id || '';
      const sourceImage = sourceImageId
        ? await sr.entities.SourceImage.get(sourceImageId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
        : null;
      if (!sourceImage || sourceImage.visual_session_id !== session.id) {
        return Response.json({ error: 'La fotografía no pertenece a esta sesión' }, { status: 400 });
      }

      const element = body?.element || {};
      const invalid = validateGeometry(element?.geometry?.shape, element?.geometry?.points);
      if (invalid) return Response.json({ error: invalid }, { status: 400 });

      const scene = await ensureScene(base44, user, session, sourceImage);
      const siblings = await sceneElements(sr, scene.id);
      const editorRegion = body?.edit_region_id
        ? await sr.entities.EditRegion.get(String(body.edit_region_id)).catch(() => null)
        : null;
      if (body?.edit_region_id && (!editorRegion || editorRegion.visual_session_id !== session.id
        || editorRegion.source_image_id !== sourceImage.id)) {
        return Response.json({ error: 'La figura no corresponde a esta fotografía.' }, { status: 409 });
      }
      if (editorRegion?.element_id && body?.element_id && editorRegion.element_id !== body.element_id) {
        return Response.json({ error: 'La figura ya está vinculada con otro elemento.' }, { status: 409 });
      }
      const stableRegionKey = editorRegion?.editor_key || editorRegion?.id;
      const editorElementId = body?.element_id || editorRegion?.element_id
        || (stableRegionKey && siblings.find((item) => item.technical_meta?.editor_region_key === stableRegionKey)?.id);

      const relationErrors = validateRelations(element?.relations || [], {
        elementIds: siblings.map((e) => e.id),
        selfId: editorElementId || '',
      });
      if (relationErrors.length) {
        return Response.json({ error: 'Revisa las relaciones del elemento', detail: relationErrors.join(' ') }, { status: 400 });
      }

      const stageErrors = validateElementStageRules([{
        label: element?.label || 'Elemento',
        appears_stage: element?.appears_stage,
        partial_stage: element?.partial_stage,
        closes_stage: element?.closes_stage,
        removed_stage: element?.removed_stage,
      }]);
      if (stageErrors.length) {
        return Response.json({ error: 'Revisa las etapas del elemento', detail: stageErrors.map((e) => e.message).join(' ') }, { status: 400 });
      }

      // El elemento existente se carga ANTES de armar el payload: un guardado
      // parcial no puede borrar medidas, tipología ni configuración guardadas.
      let current = null;
      if (editorElementId) {
        current = await sr.entities.BuildingElement
          .get(editorElementId)
          .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
        if (!current || current.is_deleted || current.visual_scene_id !== scene.id) {
          return Response.json({ error: 'Elemento no encontrado' }, { status: 404 });
        }
      }

      if (stableRegionKey) element.technical_meta = { ...element.technical_meta, editor_region_key: stableRegionKey };
      const effective = current
        ? {
          ...element,
          typology_key: element?.typology_key ?? current.typology_key ?? '',
          component_key: element?.component_key ?? current.component_key ?? '',
          measurements: Array.isArray(element?.measurements)
            ? element.measurements
            : (Array.isArray(current.measurements) ? current.measurements : []),
          technical_meta: {
            ...(current.technical_meta && typeof current.technical_meta === 'object' ? current.technical_meta : {}),
            ...(element?.technical_meta && typeof element.technical_meta === 'object' ? element.technical_meta : {}),
          },
          dimensions: element?.dimensions || current.dimensions || {},
        }
        : element;

      // ── Configuración constructiva del elemento ───────────────────────────
      // Medidas: valor numérico, unidad reconocida, procedencia declarada y
      // estado de verificación. Una medida declarada no puede nacer verificada.
      const measureList = Array.isArray(effective?.measurements) ? effective.measurements : [];
      if (measureList.length > 40) {
        return Response.json({ error: 'El elemento tiene demasiadas medidas' }, { status: 400 });
      }
      const negative = measureList.find((m) => Number(m?.value) < 0);
      const measureIssues = [
        ...measurementErrors(measureList),
        negative ? `La medida ${String(negative.key || '')} no puede ser negativa` : '',
      ].filter(Boolean);
      if (measureIssues.length) {
        return Response.json(
          { error: 'Revisa las medidas del elemento', detail: measureIssues.join(' ') },
          { status: 400 },
        );
      }

      // Tipología: debe existir en la biblioteca y estar activa.
      const typologyKey = String(effective?.typology_key || '').trim().slice(0, 60);
      if (typologyKey) {
        const typologyRows = await sr.entities.ConstructionTypology
          .filter({ key: typologyKey }, { limit: 1 })
          .catch(() => []);
        const typology = asList(typologyRows)[0] || null;
        if (!typology || typology.active === false) {
          return Response.json(
            { error: 'La tipología no existe o está inactiva', detail: `Tipología: ${typologyKey}` },
            { status: 400 },
          );
        }
      }

      // Componentes: solo piezas reales de la biblioteca. La obligatoriedad la
      // declara la biblioteca; si no la declara, se guarda sin inventarla.
      const selectedComponents = Array.isArray(effective?.technical_meta?.components)
        ? effective.technical_meta.components
        : [];
      const componentKeys = [...new Set([
        String(effective?.component_key || '').trim(),
        ...selectedComponents.map((c) => String(c?.component_key || '').trim()),
      ].filter(Boolean))].slice(0, 40);
      if (componentKeys.length) {
        const componentRows = await sr.entities.ConstructionComponent
          .filter({ key: { $in: componentKeys } }, { limit: 60 })
          .catch(() => []);
        const found = asList(componentRows);
        const foundKeys = new Set(found.map((c) => c.key));
        const unknown = componentKeys.filter((key) => !foundKeys.has(key));
        const inactive = found.filter((c) => c.active === false).map((c) => c.key);
        if (unknown.length || inactive.length) {
          return Response.json(
            {
              error: 'Componente no válido en la biblioteca',
              detail: [
                ...unknown.map((key) => `no existe: ${key}`),
                ...inactive.map((key) => `inactivo: ${key}`),
              ].join(' '),
            },
            { status: 400 },
          );
        }
      }

      const summary = geometrySummary({
        shape: element?.geometry?.shape,
        points: element?.geometry?.points,
        imageWidth: scene.image_width,
        imageHeight: scene.image_height,
        pixelsPerMeter: scene?.scale?.pixels_per_meter,
      });
      const payload = elementPayload({ scene, session, user, element: effective, summary });

      let saved = null;
      let changeType = 'elemento_agregado';
      if (current) {
        saved = await base44.entities.BuildingElement.update(current.id, {
          ...payload,
          status: current.status || 'propuesto',
          element_code: current.element_code || '',
          version: (Number(current.version) || 1) + 1,
          created_by_name: current.created_by_name || payload.created_by_name,
        });
        changeType = 'elemento_actualizado';
      } else {
        const existingCount = await sr.entities.BuildingElement
          .count({ visual_scene_id: scene.id, is_deleted: { $ne: true } })
          .catch(() => 0);
        saved = await base44.entities.BuildingElement.create({
          ...payload,
          element_code: `EL-${String((Number(existingCount) || 0) + 1).padStart(2, '0')}`,
          status: 'propuesto',
          version: 1,
          is_deleted: false,
        });
      }

      if (editorRegion && editorRegion.element_id !== saved.id) {
        await sr.entities.EditRegion.update(editorRegion.id, { element_id: saved.id });
      }
      const updatedScene = await bumpScene(
        base44, sr, scene, user,
        changeType === 'elemento_agregado' ? 'elemento_agregado' : 'elemento_actualizado',
        `${saved.element_code || ''} ${saved.label || saved.element_type} · aparece en etapa ${saved.appears_stage}`,
      );
      await recordVersion(base44, user, {
        scene: updatedScene,
        changeType,
        reason: '',
        elementsAffected: [saved.id],
      });

      return Response.json({ scene: sceneSummary(updatedScene), element: saved });
    }

    // ── archive_element ─────────────────────────────────────────────────────
    if (action === 'archive_element') {
      const elementId = body?.element_id || '';
      if (!elementId) return Response.json({ error: 'Falta el elemento' }, { status: 400 });

      const element = await sr.entities.BuildingElement
        .get(elementId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!element) return Response.json({ error: 'Elemento no encontrado' }, { status: 404 });

      const access = await resolveVisualTarget(base44, user, element.visual_session_id, { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });

      await base44.entities.BuildingElement.update(elementId, {
        status: 'archivado',
        is_deleted: true,
        deleted_at: new Date().toISOString(),
        deleted_by: user.full_name || user.email || '',
      });

      const scene = await sr.entities.VisualScene.get(element.visual_scene_id).catch(() => null);
      const updatedScene = scene
        ? await bumpScene(base44, sr, scene, user, 'elemento_archivado', element.element_code || element.element_type)
        : null;
      if (updatedScene) {
        await recordVersion(base44, user, {
          scene: updatedScene,
          changeType: 'elemento_archivado',
          elementsAffected: [elementId],
        });
      }

      return Response.json({ ok: true, scene: sceneSummary(updatedScene) });
    }

    // ── auto_prepare: escena automática desde la fotografía y las regiones ──
    //
    // Sin `confirm` solo propone: no crea escena, elementos ni etapas. Con
    // `confirm` crea de forma idempotente lo que falte, sin tocar elementos
    // manuales ni sobrescribir geometría editada. Nunca genera imágenes ni
    // consume cuota de IA.
    if (action === 'auto_prepare') {
      const access = await resolveVisualTarget(base44, user, body?.session_id || '', { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const sourceImageId = body?.source_image_id || session.active_source_image_id || '';
      const sourceImage = sourceImageId
        ? await sr.entities.SourceImage.get(sourceImageId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
        : null;
      if (!sourceImage || sourceImage.visual_session_id !== session.id) {
        return Response.json({ error: 'La fotografía no pertenece a esta sesión' }, { status: 400 });
      }

      let approvedDesign = null;
      if (body?.approved_variant_id) {
        const variant = await sr.entities.VisualVariant.get(String(body.approved_variant_id)).catch(() => null);
        if (!variant || variant.visual_session_id !== session.id || variant.source_image_id !== sourceImage.id) {
          return Response.json({ error: 'La propuesta no pertenece a esta fotografía.' }, { status: 409 });
        }
        try {
          approvedDesign = await loadApprovedProposalDesign(sr, variant);
        } catch {
          return Response.json({ error: 'No se pudo recuperar el diseño aprobado.' }, { status: 409 });
        }
      }
      const targetRegions = approvedDesign?.scope?.target_regions;
      const regions = targetRegions ? {
        all: targetRegions,
        intervention: targetRegions.filter((region) => region.type !== 'conservar'),
        protected: targetRegions.filter((region) => region.type === 'conservar'),
      } : await editorRegions(sr, session.id, sourceImage.id);
      if (!regions.intervention.length) {
        return Response.json({ error: 'Marca primero la zona de la obra sobre la fotografía.' }, { status: 409 });
      }

      // Sistema: solo versiones publicadas. Sin sistema NO se prepara nada: la
      // elección es explícita y el rechazo ocurre antes de escribir (ver abajo).
      const requestedId = String(body?.system_id || '');
      const requestedKey = String(body?.system_key || '');
      let system = requestedId
        ? await sr.entities.ConstructionSystem.get(requestedId).catch(() => null)
        : null;
      if (!system && requestedKey) {
        const rows = await sr.entities.ConstructionSystem
          .filter({ system_key: requestedKey, status: 'publicado' }, { sort: '-version', limit: 1 })
          .catch(() => []);
        system = asList(rows)[0] || null;
      }
      if (system && system.status !== 'publicado') system = null;

      // La elección de sistema es explícita: nunca se prepara con un sistema
      // elegido por descarte. Sin sistema no hay escena ni elementos.
      if (!system) {
        return Response.json(
          {
            error: 'Elige un sistema constructivo publicado antes de preparar la escena.',
            code: 'sistema_requerido',
          },
          { status: 400 },
        );
      }
      if (system.is_test === true) {
        return Response.json(
          {
            error: 'Ese sistema está marcado como prueba y no se usa en proyectos.',
            code: 'sistema_de_prueba',
          },
          { status: 400 },
        );
      }

      const systemKey = String(system?.system_key || requestedKey);
      const templates = system
        ? asList(await sr.entities.ConstructionStageTemplate
          .filter({ system_id: system.id, active: true }, { sort: 'stage_order', limit: 100 })
          .catch(() => []))
        : asList(await sr.entities.ConstructionStageTemplate
          .filter({ system_key: systemKey, active: true }, { sort: 'stage_order', limit: 100 })
          .catch(() => []));

      const definitions = asList(await sr.entities.ConstructionSystemElement
        .filter({ system_id: system.id }, { sort: 'element_key', limit: 300 })
        .catch(() => []));

      // Sin etapas declaradas no hay proceso constructivo que preparar.
      if (!templates.length) {
        return Response.json(
          {
            error: 'El sistema elegido no declara etapas. Elige otro o define sus etapas en la biblioteca.',
            code: 'sistema_sin_etapas',
          },
          { status: 400 },
        );
      }

      // Sin elementos declarados no se crea una escena vacía en silencio: se
      // avisa y se deja continuar solo con las etapas, que es el flujo heredado.
      if (!definitions.length) {
        return Response.json(
          {
            error: 'El sistema elegido no declara elementos: no se puede preparar una escena con componentes.',
            code: 'sistema_sin_elementos',
            system: { id: system.id, name: system.name, version: Number(system.version) || 1 },
            stages_count: templates.length,
            can_prepare_stages_only: true,
          },
          { status: 409 },
        );
      }

      const scene = await sceneForImage(sr, session.id, sourceImage.id);
      const sceneParts = scene ? await sceneElements(sr, scene.id) : [];
      const siblings = approvedDesign ? sceneParts.filter((item) => {
        if (item.id === approvedDesign.scope.element?.id) return true;
        if (item.system_key !== systemKey || Number(item.technical_meta?.system_version) !== Number(system.version)) return false;
        const target = regions.intervention[Number(item.technical_meta?.region_index)];
        return !!target && matchesProposalContour(item.geometry, target, 0.00001);
      }) : sceneParts;
      const proposal = buildAutoProposal({
        regions: regions.intervention,
        systemElements: definitions,
        templates,
        existingElements: siblings,
      });

      let sync = null;
      if (scene) {
        const diff = diffRegions(scene.intervention_regions || [], regions.intervention);
        const summary = {
          added: diff.added?.length || 0,
          removed: diff.removed?.length || 0,
          changed: diff.changed?.length || 0,
        };
        sync = {
          version: Number(scene.version) || 1,
          status: scene.sync_status || 'sincronizada',
          summary,
          needs_review: !approvedDesign && hasChanges(summary),
        };
      }

      const systemPayload = system
        ? { id: system.id, name: system.name, version: Number(system.version) || 1, key: system.system_key }
        : null;

      if (!body?.confirm) {
        return Response.json({
          prepared: false,
          scene: scene ? sceneSummary(scene) : null,
          will_create_scene: !scene,
          system: systemPayload,
          stages_count: templates.length,
          proposal: {
            elements: proposal.proposals.map((item) => ({
              element_key: item.element_key,
              label: item.label,
              element_type: item.element_type,
              region_index: item.region_index,
              appears_stage: item.appears_stage,
            })),
            count: proposal.proposals.length,
            reused: proposal.skipped.filter((item) => item.reason === 'existente').length,
            manual: proposal.skipped.filter((item) => item.reason === 'manual').length,
            ambiguities: proposal.ambiguities,
          },
          sync,
          needs_confirmation: proposal.proposals.length > 0 || proposal.ambiguities.length > 0,
          note: 'Vista previa: no se creó nada y no se consumió ninguna generación.',
        });
      }

      // ── creación idempotente ─────────────────────────────────────────────
      return Response.json(await prepareSceneFromProposal({
        base44, sr, user, session, sourceImage, system, systemKey,
        regions, templates, proposal, scene, siblings, sync, systemPayload,
      }));
    }

    // ── simulate_prepare: simulación administrativa, sin escribir nada ──────
    //
    // Usa exactamente el mismo compilador que auto_prepare (buildAutoProposal)
    // pero no escribe: ni escena, ni versión, ni elementos, ni etapas, ni
    // planes, ni cuota. Solo administradores y solo con entorno Test verificado.
    // No relaja el guard `sistema_de_prueba` de las operaciones reales: la
    // inspección de un sistema de prueba ocurre únicamente aquí.
    if (action === 'simulate_prepare') {
      const dataEnv = String(req.headers.get('X-Data-Env') || '').toLowerCase();
      const environment = dataEnv === 'dev'
        ? { code: 'test', label: 'TEST', verified: true }
        : dataEnv === 'prod'
          ? { code: 'production', label: 'PRODUCCIÓN', verified: true }
          : { code: 'unknown', label: 'Entorno no verificado', verified: false };

      if (environment.code !== 'test') {
        return Response.json(
          {
            error: 'La simulación constructiva solo se permite en Test.',
            code: 'simulacion_solo_test',
            environment,
          },
          { status: 403 },
        );
      }
      if (user?.role !== 'admin') {
        return Response.json(
          {
            error: 'Solo un administrador puede simular la preparación.',
            code: 'simulacion_solo_admin',
            environment,
          },
          { status: 403 },
        );
      }

      const sessionId = String(body?.session_id || '');
      const imageId = String(body?.source_image_id || '');
      const systemId = String(body?.system_id || '');
      const systemKeyInput = String(body?.system_key || '');
      if (!sessionId || !imageId || (!systemId && !systemKeyInput)) {
        return Response.json(
          {
            error: 'La simulación requiere sesión, fotografía y sistema explícitos.',
            code: 'simulacion_incompleta',
          },
          { status: 400 },
        );
      }

      // Lectura: sin permiso de escritura.
      const access = await resolveVisualTarget(base44, user, sessionId);
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const sourceImage = await sr.entities.SourceImage.get(imageId).catch(() => null);
      if (!sourceImage || sourceImage.visual_session_id !== session.id) {
        return Response.json(
          { error: 'La fotografía no pertenece a esta sesión', code: 'fotografia_invalida' },
          { status: 400 },
        );
      }

      // Cualquier versión: la simulación sirve justamente para revisar una
      // definición antes de publicarla. Se advierte si no es preparable.
      let system = systemId
        ? await sr.entities.ConstructionSystem.get(systemId).catch(() => null)
        : null;
      if (!system && systemKeyInput) {
        const rows = await sr.entities.ConstructionSystem
          .filter({ system_key: systemKeyInput }, { sort: '-version', limit: 1 })
          .catch(() => []);
        system = asList(rows)[0] || null;
      }
      if (!system) {
        return Response.json({ error: 'Sistema no encontrado', code: 'sistema_no_encontrado' }, { status: 404 });
      }

      const templates = asList(await sr.entities.ConstructionStageTemplate
        .filter({ system_id: system.id, active: true }, { sort: 'stage_order', limit: 100 })
        .catch(() => []));
      const definitions = asList(await sr.entities.ConstructionSystemElement
        .filter({ system_id: system.id }, { sort: 'element_key', limit: 300 })
        .catch(() => []));
      const regions = await editorRegions(sr, session.id, sourceImage.id);
      const scene = await sceneForImage(sr, session.id, sourceImage.id);
      const siblings = scene ? await sceneElements(sr, scene.id) : [];

      const warnings = [];
      const base = {
        simulation: true,
        environment,
        system: {
          id: system.id,
          key: system.system_key,
          name: system.name,
          version: Number(system.version) || 1,
          status: system.status,
          is_test: system.is_test === true,
        },
        stages_count: templates.length,
        definitions_count: definitions.length,
        regions_count: regions.intervention.length,
        would_write: false,
        preparable_for_real: system.status === 'publicado' && system.is_test !== true,
      };

      if (system.status !== 'publicado') {
        warnings.push({
          code: 'sistema_no_publicado',
          message: `La versión ${base.system.version} está en ${system.status}: la preparación real la rechazaría con sistema_requerido.`,
        });
      }
      if (system.is_test === true) {
        warnings.push({
          code: 'sistema_de_prueba',
          message: 'Está marcada como prueba: la preparación real la rechaza con sistema_de_prueba. La simulación sí la inspecciona.',
        });
      }

      const reject = (code, message, extra = {}) => Response.json(
        { ...base, status: 'rechazada', code, message, warnings, ...extra },
        { status: 200 },
      );

      if (!templates.length) {
        return reject('sistema_sin_etapas', 'El sistema no declara etapas: no hay proceso constructivo que preparar.');
      }
      if (!regions.intervention.length) {
        return reject('regiones_requeridas', 'No hay zonas de intervención marcadas sobre la fotografía.');
      }
      if (!definitions.length) {
        return reject('sistema_sin_elementos', 'El sistema no declara elementos: no se puede preparar una escena con componentes.');
      }

      const proposal = buildAutoProposal({
        regions: regions.intervention,
        systemElements: definitions,
        templates,
        existingElements: siblings,
      });

      const cycles = findRelationCycles(proposal.proposals);
      const reciprocal = findReciprocalPairs(proposal.proposals);
      if (reciprocal.length) {
        warnings.push({
          code: 'relaciones_reciprocas',
          message: `Pares que se describen mutuamente (unión física, no ciclo de orden): ${reciprocal.join(', ')}.`,
        });
      }

      if (cycles.length) {
        return reject(
          'relaciones_circulares',
          'Las relaciones de orden entre componentes forman un ciclo y no se pueden instanciar.',
          { relation_cycles: cycles },
        );
      }

      proposal.ambiguities.forEach((item) => {
        warnings.push({ code: item.code, message: item.message });
      });

      const scale = scene?.scale || null;
      const calibrated = !!scale?.pixels_per_meter && scale?.source === 'calibrada';
      const relationsTotal = proposal.proposals
        .reduce((total, item) => total + (item.relations?.length || 0), 0);

      return Response.json({
        ...base,
        status: 'valida',
        code: null,
        proposal: {
          count: proposal.proposals.length,
          reused: proposal.skipped.filter((i) => i.reason === 'existente').length,
          manual: proposal.skipped.filter((i) => i.reason === 'manual').length,
        },
        relations: {
          total: relationsTotal,
          cycles: [],
          reciprocal,
        },
        regions_used: [...new Set(proposal.proposals.map((item) => item.region_index))]
          .map((index) => ({
            index,
            shape: regions.intervention[index]?.shape || '',
            points: (regions.intervention[index]?.points || []).length,
          })),
        components: proposal.proposals.map((item) => ({
          element_key: item.element_key,
          label: item.label,
          element_type: item.element_type,
          region_index: item.region_index,
          appears_stage: item.appears_stage,
          relations: (item.relations || []).map((r) => `${r.type}→${r.target_key}`),
        })),
        measurements: {
          scale_source: scale?.source || 'sin_escala',
          calibrated,
          area_m2_available: calibrated,
          note: calibrated
            ? 'La escala está calibrada: las áreas en m² son verificables.'
            : 'Sin calibración no se emiten medidas métricas: solo geometría normalizada.',
        },
        warnings,
        note: 'Simulación: no se escribió ningún registro ni se consumió cuota.',
      });
    }

    // ── prepare_test: preparación constructiva real de un fixture en Test ────
    //
    // El guard `sistema_de_prueba` de auto_prepare queda intacto: no se relaja y
    // no existe ningún parámetro que lo desactive. Este es un camino
    // administrativo distinto que exige lo contrario (el sistema DEBE estar
    // marcado como prueba), administrador, entorno Test verificado por cabecera
    // y confirmación explícita. Escribe por el mismo camino que el flujo real y
    // deja auditoría.
    if (action === 'prepare_test') {
      const dataEnv = String(req.headers.get('X-Data-Env') || '').toLowerCase();
      const environment = dataEnv === 'dev'
        ? { code: 'test', label: 'TEST', verified: true }
        : dataEnv === 'prod'
          ? { code: 'production', label: 'PRODUCCIÓN', verified: true }
          : { code: 'unknown', label: 'Entorno no verificado', verified: false };

      if (environment.code !== 'test') {
        return Response.json(
          { error: 'La preparación de prueba solo se permite en Test.', code: 'preparacion_solo_test', environment },
          { status: 403 },
        );
      }
      if (user?.role !== 'admin') {
        return Response.json(
          {
            error: 'Solo un administrador puede ejecutar la preparación de prueba.',
            code: 'preparacion_solo_admin',
            environment,
          },
          { status: 403 },
        );
      }
      if (body?.confirm !== true) {
        return Response.json(
          {
            error: 'La preparación de prueba exige confirmación explícita.',
            code: 'confirmacion_requerida',
            environment,
          },
          { status: 400 },
        );
      }

      const access = await resolveVisualTarget(base44, user, body?.session_id || '', { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const sourceImageId = body?.source_image_id || session.active_source_image_id || '';
      const sourceImage = sourceImageId
        ? await sr.entities.SourceImage.get(sourceImageId).catch(() => null)
        : null;
      if (!sourceImage || sourceImage.visual_session_id !== session.id) {
        return Response.json({ error: 'La fotografía no pertenece a esta sesión' }, { status: 400 });
      }

      const requestedId = String(body?.system_id || '');
      const requestedKey = String(body?.system_key || '');
      if (!requestedId && !requestedKey) {
        return Response.json({ error: 'Indica el sistema de prueba', code: 'sistema_requerido' }, { status: 400 });
      }
      let system = requestedId
        ? await sr.entities.ConstructionSystem.get(requestedId).catch(() => null)
        : null;
      if (!system && requestedKey) {
        const rows = await sr.entities.ConstructionSystem
          .filter({ system_key: requestedKey }, { sort: '-version', limit: 1 })
          .catch(() => []);
        system = asList(rows)[0] || null;
      }
      if (!system) {
        return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
      }

      // Inverso exacto del guard comercial: aquí solo se admiten fixtures.
      if (system.is_test !== true) {
        return Response.json(
          {
            error: 'Esta preparación solo admite sistemas marcados como prueba. El flujo real es auto_prepare.',
            code: 'sistema_no_es_prueba',
          },
          { status: 400 },
        );
      }
      if (system.status !== 'publicado') {
        return Response.json(
          {
            error: 'El sistema de prueba debe estar publicado para validar el mismo contrato que el flujo real.',
            code: 'sistema_requerido',
          },
          { status: 400 },
        );
      }

      const systemKey = String(system.system_key || requestedKey);
      const regions = await editorRegions(sr, session.id, sourceImage.id);
      if (!regions.intervention.length) {
        return Response.json(
          { error: 'Marca primero la zona de la obra sobre la fotografía.', code: 'regiones_requeridas' },
          { status: 409 },
        );
      }

      const templates = asList(await sr.entities.ConstructionStageTemplate
        .filter({ system_id: system.id, active: true }, { sort: 'stage_order', limit: 100 })
        .catch(() => []));
      const definitions = asList(await sr.entities.ConstructionSystemElement
        .filter({ system_id: system.id }, { sort: 'element_key', limit: 300 })
        .catch(() => []));
      if (!templates.length) {
        return Response.json(
          { error: 'El sistema de prueba no declara etapas.', code: 'sistema_sin_etapas' },
          { status: 400 },
        );
      }
      if (!definitions.length) {
        return Response.json(
          { error: 'El sistema de prueba no declara elementos.', code: 'sistema_sin_elementos' },
          { status: 409 },
        );
      }

      const scene = await sceneForImage(sr, session.id, sourceImage.id);
      const siblings = scene ? await sceneElements(sr, scene.id) : [];
      const proposal = buildAutoProposal({
        regions: regions.intervention,
        systemElements: definitions,
        templates,
        existingElements: siblings,
      });

      const cycles = findRelationCycles(proposal.proposals);
      if (cycles.length) {
        return Response.json(
          {
            error: 'Las relaciones de orden del sistema de prueba forman un ciclo.',
            code: 'relaciones_circulares',
            relation_cycles: cycles,
          },
          { status: 400 },
        );
      }

      let sync = null;
      if (scene) {
        const diff = diffRegions(scene.intervention_regions || [], regions.intervention);
        const summary = {
          added: diff.added?.length || 0,
          removed: diff.removed?.length || 0,
          changed: diff.changed?.length || 0,
        };
        sync = {
          version: Number(scene.version) || 1,
          status: scene.sync_status || 'sincronizada',
          summary,
          needs_review: hasChanges(summary),
        };
      }

      const systemPayload = {
        id: system.id,
        name: system.name,
        version: Number(system.version) || 1,
        key: system.system_key,
      };

      const prepared = await prepareSceneFromProposal({
        base44, sr, user, session, sourceImage, system, systemKey,
        regions, templates, proposal, scene, siblings, sync, systemPayload,
      });

      await sr.entities.OpAuditLog.create({
        entity: 'VisualScene',
        entity_id: prepared.scene?.id || '',
        action: 'create',
        field: 'prepare_test',
        old_value: '',
        new_value: String(prepared.created || 0),
        actor: user.full_name || user.email || '',
        timestamp: new Date().toISOString(),
        description: `Preparación de prueba ${system.system_key} v${Number(system.version) || 1} · ${prepared.created || 0} elemento(s) creados · ${prepared.reused || 0} reutilizados`,
      }).catch(() => {});

      return Response.json({
        ...prepared,
        test_mode: {
          environment,
          system_is_test: true,
          commercial_guard: 'intacto: auto_prepare sigue rechazando sistemas de prueba',
        },
      });
    }

    // ── sync_preview: diferencias sin escribir nada ─────────────────────────
    if (action === 'sync_preview') {
      const access = await resolveVisualTarget(base44, user, body?.session_id || '');
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const scene = await latestScene(sr, session.id);
      if (!scene) return Response.json({ error: 'Esta sesión todavía no tiene escena' }, { status: 404 });

      const current = await editorRegions(sr, session.id, scene.source_image_id);
      const interventionDiff = diffRegions(scene.intervention_regions || [], current.intervention);
      const protectedDiff = diffRegions(scene.protected_regions || [], current.protected);
      const summary = {
        added: (interventionDiff.added?.length || 0) + (protectedDiff.added?.length || 0),
        removed: (interventionDiff.removed?.length || 0) + (protectedDiff.removed?.length || 0),
        changed: (interventionDiff.changed?.length || 0) + (protectedDiff.changed?.length || 0),
        unchanged: summarizeDiff(interventionDiff).unchanged,
      };

      const elements = await sceneElements(sr, scene.id);
      const outdated = outdatedElements(elements, current.intervention);
      const sequences = await sr.entities.StageSequence
        .filter({ visual_session_id: session.id }, { sort: '-created_date', limit: 1 })
        .catch(() => []);
      const sequence = asList(sequences)[0] || null;
      const stagesAffected = affectedStageOrders(outdated, sequence?.stages_total || 0);

      return Response.json({
        scene: {
          id: scene.id,
          scene_code: scene.scene_code,
          version: Number(scene.version) || 1,
          sync_status: scene.sync_status || 'sincronizada',
        },
        summary,
        changes: hasChanges(summary),
        intervention: {
          added: interventionDiff.added?.slice(0, 20) || [],
          removed: interventionDiff.removed?.slice(0, 20) || [],
          changed: interventionDiff.changed?.slice(0, 20) || [],
        },
        protected: {
          added: protectedDiff.added?.slice(0, 20) || [],
          removed: protectedDiff.removed?.slice(0, 20) || [],
          changed: protectedDiff.changed?.slice(0, 20) || [],
        },
        outdated_elements: outdated.map((e) => ({ id: e.id, code: e.element_code || '', label: e.label || e.element_type })),
        stages_affected: stagesAffected,
        elements_count: elements.length,
        sequence_id: sequence?.id || '',
      });
    }

    // ── sync_apply: aplicar la sincronización elegida ───────────────────────
    if (action === 'sync_apply') {
      const mode = String(body?.mode || '');
      if (!SYNC_MODES.includes(mode)) {
        return Response.json({ error: 'Elige un modo de sincronización válido' }, { status: 400 });
      }

      const access = await resolveVisualTarget(base44, user, body?.session_id || '', { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const scene = await latestScene(sr, session.id);
      if (!scene) return Response.json({ error: 'Esta sesión todavía no tiene escena' }, { status: 404 });

      // Control de versión optimista: no se pisa un cambio de otro usuario.
      const expected = body?.expected_version;
      if (expected !== undefined && expected !== null && Number(expected) !== Number(scene.version)) {
        return Response.json(
          {
            error: 'La escena cambió desde que abriste la revisión. Vuelve a comparar antes de sincronizar.',
            current_version: Number(scene.version) || 1,
          },
          { status: 409 },
        );
      }

      const current = await editorRegions(sr, session.id, scene.source_image_id);
      const elements = await sceneElements(sr, scene.id);
      const outdated = outdatedElements(elements, current.intervention);
      const sequences = await sr.entities.StageSequence
        .filter({ visual_session_id: session.id }, { sort: '-created_date', limit: 1 })
        .catch(() => []);
      const sequence = asList(sequences)[0] || null;
      const stagesAffected = affectedStageOrders(outdated, sequence?.stages_total || 0);
      const reason = String(body?.reason || '').slice(0, 400);

      let elementsUpdated = 0;
      if (mode === 'geometria') {
        for (const element of outdated) {
          const index = Number(element?.technical_meta?.region_index);
          if (!Number.isInteger(index) || index < 0 || index >= current.intervention.length) continue;
          const region = current.intervention[index];
          const summary = geometrySummary({
            shape: region.shape,
            points: region.points,
            imageWidth: scene.image_width,
            imageHeight: scene.image_height,
            pixelsPerMeter: scene?.scale?.pixels_per_meter,
          });
          await base44.entities.BuildingElement.update(element.id, {
            geometry: summary,
            version: (Number(element.version) || 1) + 1,
          });
          elementsUpdated += 1;
        }
      }

      const keepSnapshot = mode === 'conservar';
      const extra = keepSnapshot
        ? { sync_status: 'revisada' }
        : {
          sync_status: 'sincronizada',
          intervention_regions: current.intervention,
          protected_regions: current.protected,
          sync: {
            checked_at: new Date().toISOString(),
            regions_signature: regionsSignature(current.intervention),
            differences: {
              added: (diffRegions(scene.intervention_regions || [], current.intervention).added || []).length,
              removed: (diffRegions(scene.intervention_regions || [], current.intervention).removed || []).length,
              changed: (diffRegions(scene.intervention_regions || [], current.intervention).changed || []).length,
            },
            last_mode: mode,
            elements_outdated: Math.max(0, outdated.length - elementsUpdated),
          },
        };

      const updatedScene = await bumpScene(
        base44, sr, scene, user,
        mode === 'conservar' ? 'sincronizacion_conservada' : 'sincronizacion_aplicada',
        mode === 'conservar'
          ? `Cambios conservados. ${reason || 'Sin motivo indicado.'}`
          : `Modo ${mode}. ${reason || 'Sin motivo indicado.'}`,
        extra,
      );

      const staleMarked = mode === 'conservar' ? 0 : await markStagesStale(
        sr, scene, stagesAffected,
        `Cambio de región en la escena v${updatedScene.version}`,
      );

      await recordVersion(base44, user, {
        scene: updatedScene,
        changeType: mode === 'conservar'
          ? 'cambios_conservados'
          : mode === 'geometria' ? 'geometria_actualizada' : 'regiones_sincronizadas',
        reason,
        mode,
        regions: keepSnapshot ? undefined : current,
        elementsAffected: outdated.map((e) => e.id),
        stagesAffected,
      });

      return Response.json({
        scene: sceneSummary(updatedScene),
        applied: mode,
        elements_updated: elementsUpdated,
        stages_affected: stagesAffected,
        stages_marked: staleMarked,
        summary: summarizeDiff(diffRegions(scene.intervention_regions || [], current.intervention)),
      });
    }

    // ── states ──────────────────────────────────────────────────────────────
    if (action === 'states') {
      const sequenceId = body?.sequence_id || '';
      if (!sequenceId) return Response.json({ error: 'Falta la secuencia' }, { status: 400 });

      const sequence = await sr.entities.StageSequence
        .get(sequenceId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!sequence) return Response.json({ error: 'Secuencia no encontrada' }, { status: 404 });

      const access = await resolveVisualTarget(base44, user, sequence.visual_session_id);
      if (access.error) return Response.json({ error: access.error }, { status: access.status });

      const scene = sequence.source_image_id
        ? await sceneForImage(sr, sequence.visual_session_id, sequence.source_image_id)
        : await latestScene(sr, sequence.visual_session_id);
      const elements = scene ? await sceneElements(sr, scene.id) : [];
      const stageRows = await sr.entities.VisualStage
        .filter({ stage_sequence_id: sequenceId }, { sort: 'stage_order', limit: 50 })
        .catch(() => []);

      return Response.json({
        scene: scene
          ? { id: scene.id, scene_code: scene.scene_code, version: scene.version, sync_status: scene.sync_status || 'sincronizada' }
          : null,
        elements_count: elements.length,
        stages: resolveStageStates(elements, asList(stageRows)),
      });
    }

    // ── reorder_stage ───────────────────────────────────────────────────────
    if (action === 'reorder_stage') {
      const stageId = body?.stage_id || '';
      const direction = String(body?.direction || '');
      if (!stageId || !['up', 'down'].includes(direction)) {
        return Response.json({ error: 'Falta la etapa o la dirección' }, { status: 400 });
      }

      const stage = await sr.entities.VisualStage
        .get(stageId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!stage) return Response.json({ error: 'Etapa no encontrada' }, { status: 404 });

      const sequence = await sr.entities.StageSequence
        .get(stage.stage_sequence_id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!sequence) return Response.json({ error: 'Secuencia no encontrada' }, { status: 404 });

      const access = await resolveVisualTarget(base44, user, sequence.visual_session_id, { write: true });
      if (access.error) return Response.json({ error: access.error }, { status: access.status });

      const rows = await sr.entities.VisualStage
        .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 50 })
        .catch(() => []);
      const stages = asList(rows);
      const templates = await sr.entities.ConstructionStageTemplate
        .filter({ system_key: sequence.system_key }, { limit: 100 })
        .catch(() => []);
      const requiresByKey = new Map(asList(templates).map((t) => [t.stage_key || '', t.requires || []]));

      const graph = normalizeStages(stages.map((s) => ({
        stage_key: s.stage_key || `etapa_${s.stage_order}`,
        stage_name: s.stage_name,
        stage_order: s.stage_order,
        requires: requiresByKey.get(s.stage_key || '') || [],
      })));

      const movingKey = stage.stage_key || `etapa_${stage.stage_order}`;
      const targetOrder = direction === 'up'
        ? Number(stage.stage_order) - 1
        : Number(stage.stage_order) + 1;
      const check = canReorder(graph, movingKey, targetOrder);
      if (!check.allowed) {
        return Response.json(
          {
            error: 'Ese movimiento rompe una dependencia obligatoria entre etapas',
            violations: check.violations,
          },
          { status: 400 },
        );
      }

      const newOrderByKey = new Map((check.order || []).map((key, index) => [key, index + 1]));
      for (const row of stages) {
        const key = row.stage_key || `etapa_${row.stage_order}`;
        const next = newOrderByKey.get(key);
        if (next && next !== Number(row.stage_order)) {
          await sr.entities.VisualStage.update(row.id, { stage_order: next });
        }
      }

      const refreshed = await sr.entities.VisualStage
        .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 50 })
        .catch(() => []);

      const stageList = asList(refreshed);
      return Response.json({ ok: true, stages: user.role === 'admin' ? stageList : stageList.map(publicVisualStage) });
    }

    // ── export ──────────────────────────────────────────────────────────────
    if (action === 'export') {
      const access = await resolveVisualTarget(base44, user, body?.session_id || '');
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const scene = await latestScene(sr, session.id);
      if (!scene) return Response.json({ error: 'Esta sesión todavía no tiene escena' }, { status: 404 });

      const elements = await sceneElements(sr, scene.id);
      const stageRows = body?.sequence_id
        ? await sr.entities.VisualStage
          .filter({ stage_sequence_id: body.sequence_id }, { sort: 'stage_order', limit: 50 })
          .catch(() => [])
        : [];

      const sequences = await sr.entities.StageSequence
        .filter({ visual_session_id: session.id }, { sort: '-created_date', limit: 1 })
        .catch(() => []);
      const sequence = asList(sequences)[0] || null;
      const system = sequence?.system_id
        ? await sr.entities.ConstructionSystem.get(sequence.system_id).catch(() => null)
        : null;

      return Response.json({
        export: buildSceneExport({
          scene,
          elements,
          stageStates: resolveStageStates(elements, asList(stageRows)),
          system,
          contract: body?.contract === 'v1' ? 'v1' : 'v2',
        }),
      });
    }

    // ── estado ──────────────────────────────────────────────────────────────
    const access = await resolveVisualTarget(base44, user, body?.session_id || '');
    if (access.error) return Response.json({ error: access.error }, { status: access.status });
    const { session } = access;

    const scene = await latestScene(sr, session.id);
    if (!scene) return Response.json({ scene: null, elements: [], versions: [] });

    const elements = await sceneElements(sr, scene.id);
    const versionRows = await sr.entities.SceneVersion
      .filter({ visual_scene_id: scene.id }, { sort: '-created_date', limit: 10 })
      .catch(() => []);

    return Response.json({ scene, elements, versions: asList(versionRows) });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}

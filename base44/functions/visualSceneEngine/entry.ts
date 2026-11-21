import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveVisualTarget, sanitizeMessage } from '../../shared/visualStudioAccess.js';
import {
  COORDINATE_SYSTEM, geometrySummary, orientationFor, validateGeometry,
} from '../../shared/sceneEngine/geometry.js';
import { resolveStageStates } from '../../shared/sceneEngine/states.js';
import { buildSceneExport } from '../../shared/sceneEngine/contracts.js';

// BID Scene Engine — escena maestra y elementos constructivos (Fase 1).
//
// Acciones:
//   save_element    → crea o actualiza un elemento constructivo y su escena.
//   archive_element → retira un elemento de la escena (eliminación lógica).
//   states          → calcula qué elementos se ven en cada etapa de una secuencia.
//   export          → devuelve la escena en JSON con contrato versionado.
//   estado          → lee la escena y sus elementos de una sesión.
//
// No genera imágenes ni consume IA: es la arquitectura propia de datos.
// La geometría se guarda normalizada (0 a 1) y las medidas reales solo se
// calculan cuando la escena tiene escala calibrada.

const MAX_HISTORY = 40;
const ELEMENT_TYPES = [
  'muro', 'perfil_metalico', 'panel_yeso', 'columna', 'viga', 'cubierta',
  'piso', 'recubrimiento', 'puerta', 'ventana', 'demolicion', 'otro',
];
const MEASUREMENT_SOURCES = ['sin_escala', 'declarada', 'calibrada'];

function historyEntry(user, action, detail) {
  return {
    when: new Date().toISOString(),
    by: user?.full_name || user?.email || '',
    action,
    detail: String(detail || '').slice(0, 400),
  };
}

// Las consultas con opciones ({ sort, limit }) devuelven una página
// { items, next_cursor, has_more }; las consultas sin opciones, un arreglo.
function asList(rows) {
  if (Array.isArray(rows)) return rows;
  if (rows && Array.isArray(rows.items)) return rows.items;
  return [];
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

async function ensureScene(base44, user, session, sourceImage) {
  const sr = base44.asServiceRole;
  const existing = await sceneForImage(sr, session.id, sourceImage.id);
  if (existing) return existing;

  const width = Number(sourceImage.width) || 0;
  const height = Number(sourceImage.height) || 0;

  // Snapshot de las regiones marcadas en el editor: intervención y protegidas.
  const regionRows = await sr.entities.EditRegion
    .filter({ visual_session_id: session.id, source_image_id: sourceImage.id })
    .catch(() => []);
  const regions = asList(regionRows);
  const toRegion = (r) => ({
    label: r.label || '',
    type: r.type || '',
    shape: r.shape || '',
    points: r.points || [],
  });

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
    intervention_regions: regions.filter((r) => r.type !== 'conservar').map(toRegion),
    protected_regions: regions.filter((r) => r.type === 'conservar').map(toRegion),
    identified_objects: [],
    extra_source_image_ids: [],
    elements_count: 0,
    status: 'activa',
    created_by_name: user?.full_name || user?.email || '',
    history: [historyEntry(user, 'escena_creada', `Escena maestra de ${width}×${height} px`)],
  });
}

async function bumpScene(base44, sr, scene, user, action, detail) {
  const count = await sr.entities.BuildingElement
    .count({ visual_scene_id: scene.id, is_deleted: { $ne: true } })
    .catch(() => 0);
  const history = [...(scene.history || []), historyEntry(user, action, detail)].slice(-MAX_HISTORY);
  return await base44.entities.VisualScene.update(scene.id, {
    version: (Number(scene.version) || 1) + 1,
    elements_count: count,
    history,
  });
}

function elementPayload({ scene, session, user, element, summary }) {
  const dims = element?.dimensions || {};
  const source = MEASUREMENT_SOURCES.includes(element?.measurement_source)
    ? element.measurement_source
    : 'sin_escala';

  return {
    visual_scene_id: scene.id,
    visual_session_id: session.id,
    visual_project_id: session.visual_project_id || '',
    client_email: session.client_email || '',
    element_type: ELEMENT_TYPES.includes(element?.element_type) ? element.element_type : 'otro',
    label: String(element?.label || '').slice(0, 120),
    system_key: String(element?.system_key || '').slice(0, 60),
    system_label: String(element?.system_label || '').slice(0, 120),
    geometry: summary,
    dimensions: {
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
    closes_stage: Math.max(0, Number(element?.closes_stage) || 0),
    depends_on: Array.isArray(element?.depends_on) ? element.depends_on.slice(0, 20) : [],
    technical_meta: element?.technical_meta && typeof element.technical_meta === 'object'
      ? element.technical_meta
      : {},
    notes: String(element?.notes || '').slice(0, 600),
    created_by_name: user?.full_name || user?.email || '',
  };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'estado');
    const sr = base44.asServiceRole;

    // ── save_element: crear o actualizar un elemento constructivo ───────────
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
      const shape = element?.geometry?.shape;
      const points = element?.geometry?.points;
      const invalid = validateGeometry(shape, points);
      if (invalid) return Response.json({ error: invalid }, { status: 400 });

      const scene = await ensureScene(base44, user, session, sourceImage);
      const summary = geometrySummary({
        shape,
        points,
        imageWidth: scene.image_width,
        imageHeight: scene.image_height,
        pixelsPerMeter: scene?.scale?.pixels_per_meter,
      });
      const payload = elementPayload({ scene, session, user, element, summary });

      let saved = null;
      if (body?.element_id) {
        const current = await sr.entities.BuildingElement
          .get(body.element_id)
          .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
        if (!current || current.visual_scene_id !== scene.id) {
          return Response.json({ error: 'Elemento no encontrado' }, { status: 404 });
        }
        saved = await base44.entities.BuildingElement.update(current.id, {
          ...payload,
          status: current.status || 'propuesto',
          element_code: current.element_code || '',
          version: (Number(current.version) || 1) + 1,
          created_by_name: current.created_by_name || payload.created_by_name,
        });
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

      const updatedScene = await bumpScene(
        base44, sr, scene, user,
        body?.element_id ? 'elemento_actualizado' : 'elemento_agregado',
        `${saved.element_code || ''} ${saved.label || saved.element_type} · aparece en etapa ${saved.appears_stage}`,
      );

      return Response.json({ scene: updatedScene, element: saved });
    }

    // ── archive_element: eliminación lógica del elemento ────────────────────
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

      const scene = await sr.entities.VisualScene
        .get(element.visual_scene_id)
        .catch(() => null);
      const updatedScene = scene
        ? await bumpScene(base44, sr, scene, user, 'elemento_archivado', element.element_code || element.element_type)
        : null;

      return Response.json({ ok: true, scene: updatedScene });
    }

    // ── states: elementos visibles por etapa ────────────────────────────────
    if (action === 'states') {
      const sequenceId = body?.sequence_id || '';
      if (!sequenceId) return Response.json({ error: 'Falta la secuencia' }, { status: 400 });

      const sequence = await sr.entities.StageSequence
        .get(sequenceId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!sequence) return Response.json({ error: 'Secuencia no encontrada' }, { status: 404 });

      const access = await resolveVisualTarget(base44, user, sequence.visual_session_id);
      if (access.error) return Response.json({ error: access.error }, { status: access.status });

      const scene = await latestScene(sr, sequence.visual_session_id);
      const elements = scene ? await sceneElements(sr, scene.id) : [];
      const stageRows = await sr.entities.VisualStage
        .filter({ stage_sequence_id: sequenceId }, { sort: 'stage_order', limit: 50 })
        .catch(() => []);

      return Response.json({
        scene: scene ? { id: scene.id, scene_code: scene.scene_code, version: scene.version } : null,
        elements_count: elements.length,
        stages: resolveStageStates(elements, asList(stageRows)),
      });
    }

    // ── export: documento versionado de la escena ───────────────────────────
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

      return Response.json({
        export: buildSceneExport({
          scene,
          elements,
          stageStates: resolveStageStates(elements, asList(stageRows)),
        }),
      });
    }

    // ── estado: lectura de la escena de la sesión ───────────────────────────
    const access = await resolveVisualTarget(base44, user, body?.session_id || '');
    if (access.error) return Response.json({ error: access.error }, { status: access.status });
    const { session } = access;

    const scene = await latestScene(sr, session.id);
    if (!scene) return Response.json({ scene: null, elements: [] });

    const elements = await sceneElements(sr, scene.id);
    return Response.json({ scene, elements });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}
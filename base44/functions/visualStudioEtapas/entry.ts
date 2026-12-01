import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { publicVisualStage } from '../../shared/renderEngine/presentation.js';
import { buildStagePrompt } from '../../shared/visualStudioStagePrompt.js';
import { resolveStageStates } from '../../shared/sceneEngine/states.js';
import { loadApprovedProposalDesign } from '../../shared/visualProposalScope.js';
import {
  loadAccessProfile, canAccessVisual, signVisualFile, sanitizeMessage,
} from '../../shared/visualStudioAccess.js';
import {
  loadEngineConfig, submitJob, operationRoute, OPERATIONS_BY_PROVIDER, OPERATION_LABELS,
} from '../../shared/visualEngine/index.js';
import { storePrivateImage } from '../../shared/visualEngine/result.js';
import { checkGenerationQuota } from '../../shared/visualEngine/quota.js';
import {
  reserveGeneration, markCompleted, markFailed, markSent, markUnknownBilling, markCancelled,
} from '../../shared/visualEngine/usageBudget.js';
import { evaluateStageGeneration } from '../../shared/visualEngine/generationPolicy.js';
import { estimateCost } from '../../shared/visualEngine/replicate.js';

// BID Visual Studio AI — etapas constructivas.
//
// Acciones:
//   plan    → crea la secuencia y una etapa pendiente por cada plantilla del sistema.
//   generar → genera UNA etapa (la imagen base es la etapa anterior ya generada).
//   estado  → devuelve la secuencia y sus etapas.
//
// Reutiliza el motor y el enrutamiento por operación existentes: cada etapa
// declara su operación (construct | finish | repair) y esa operación decide el
// proveedor. La máscara y la fotografía son las mismas de la sesión.
// Una etapa por llamada: evita timeouts y permite mostrar el avance en pantalla.

const STAGE_OPERATIONS = ['construct', 'finish', 'repair'];

function useCompiledPlan(planId) {
  return Response.json({
    error: 'Genera esta etapa desde su plan en Etapas.', code: 'usar_plan_render', plan_id: planId,
  }, { status: 409 });
}

async function resolveAccess(base44, user, sessionId, write = true) {
  const sr = base44.asServiceRole;
  const session = sessionId
    ? await sr.entities.VisualSession.get(sessionId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
    : null;
  if (!session) return { error: 'Sesión visual no encontrada', status: 404 };

  const project = session.visual_project_id
    ? await sr.entities.VisualProject.get(session.visual_project_id).catch(() => null)
    : null;
  const obra = project?.project_id
    ? await sr.entities.OpProject.get(project.project_id).catch(() => null)
    : null;

  const profile = await loadAccessProfile(base44, user);
  const allowed = await canAccessVisual(base44, user, profile, {
    is_deleted: !!session.is_deleted,
    project_is_deleted: !!project?.is_deleted,
    project_created_by_id: project?.created_by_id || '',
    client_email: project?.client_email || '',
    project_id: project?.project_id || '',
    responsible_email: obra?.responsible_email || '',
  }, { write });

  if (!allowed) return { error: 'Forbidden', status: 403 };
  return { session, project, obra };
}

// Contexto para la política compartida de generación: etapas reales, planes de
// la secuencia, escena, sistema y plantillas que declaran dependencias.
async function loadGenerationGuard(sr, sequence) {
  const asRows = (rows) => (Array.isArray(rows) ? rows : (rows?.items || []));
  const stages = asRows(await sr.entities.VisualStage
    .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 100 })
    .catch(() => []));
  const plans = asRows(await sr.entities.RenderPlan
    .filter({ stage_sequence_id: sequence.id }, { limit: 200 }));
  const scene = sequence.scene_id
    ? await sr.entities.VisualScene.get(sequence.scene_id).catch(() => null)
    : null;
  const system = sequence.system_id
    ? await sr.entities.ConstructionSystem.get(sequence.system_id).catch(() => null)
    : null;
  const templates = system
    ? asRows(await sr.entities.ConstructionStageTemplate
      .filter({ system_id: system.id, active: true }, { limit: 100 }).catch(() => []))
    : asRows(await sr.entities.ConstructionStageTemplate
      .filter({ system_key: sequence.system_key || '', active: true }, { limit: 100 }).catch(() => []));
  return { stages, plans, scene, system, templates };
}

// Crea la secuencia y sus etapas a partir de las plantillas del sistema.
//
// Un solo camino para el flujo comercial (plan) y la planificación de prueba
// (plan_test). Con reuseExisting solo reutiliza una secuencia equivalente de la
// misma sesión, sistema y versión, y completa las etapas que falten. No llama a
// ningún proveedor: no genera imágenes ni consume cuota.
async function ensureSequenceWithStages({
  base44, sr, user, session, librarySystem, systemKey, ordered, variant, payload, scene, reuseExisting,
}) {
  const stagePayload = (tpl, index, sequenceId) => ({
    stage_sequence_id: sequenceId,
    visual_session_id: session.id,
    visual_project_id: session.visual_project_id || '',
    visual_variant_id: variant?.id || '',
    client_email: session.client_email || '',
    system_key: systemKey,
    system_label: tpl.system_label || systemKey,
    stage_key: tpl.stage_key || '',
    stage_name: tpl.stage_name,
    stage_description: tpl.stage_description || '',
    stage_order: Number(tpl.stage_order) || index + 1,
    operation: STAGE_OPERATIONS.includes(tpl.operation) ? tpl.operation : 'construct',
    status: 'pendiente',
    created_by_name: user.full_name || user.email,
  });

  if (reuseExisting) {
    const rows = await sr.entities.StageSequence
      .filter({
        visual_session_id: session.id,
        system_id: librarySystem?.id || '',
        system_version: librarySystem ? Number(librarySystem.version) || 1 : 0,
        ...(variant ? { visual_variant_id: variant.id, source_image_id: payload.source_image_id } : {}),
      }, { sort: '-created_date', limit: 5 });
    const existing = (Array.isArray(rows) ? rows : rows?.items || []).find((sequence) => !sequence.is_deleted) || null;

    if (existing) {
      const current = await sr.entities.VisualStage
        .filter({ stage_sequence_id: existing.id }, { sort: 'stage_order', limit: 100 });
      const list = Array.isArray(current) ? current : current?.items || [];
      const knownKeys = new Set(list.filter((stage) => stage.stage_key).map((stage) => stage.stage_key));
      const knownOrders = new Set(list.map((stage) => Number(stage.stage_order)));
      const added = [];
      for (const [index, tpl] of ordered.entries()) {
        const row = stagePayload(tpl, index, existing.id);
        if (knownKeys.has(row.stage_key) || knownOrders.has(row.stage_order)) continue;
        added.push(await sr.entities.VisualStage.create(row));
        if (row.stage_key) knownKeys.add(row.stage_key);
        knownOrders.add(row.stage_order);
      }
      const recovered = existing.status === 'pendiente'
        ? await sr.entities.StageSequence.update(existing.id, { status: 'en_proceso' })
        : existing;
      return {
        sequence: { ...existing, ...recovered },
        stages: [...list, ...added].sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0)),
        reused: true,
        created_stages: added.length,
      };
    }
  }

  const sequence = await base44.entities.StageSequence.create({
    visual_session_id: session.id,
    visual_project_id: session.visual_project_id || '',
    visual_variant_id: variant?.id || '',
    scene_id: scene?.id || '',
    system_id: librarySystem?.id || '',
    system_version: librarySystem ? Number(librarySystem.version) || 1 : 0,
    client_email: session.client_email || '',
    system_key: systemKey,
    system_label: ordered[0].system_label || systemKey,
    mode: 'final_stages',
    stages_total: ordered.length,
    stages_completed: 0,
    status: 'pendiente',
    instructions: String(payload?.instructions || '').trim(),
    materials: Array.isArray(payload?.materials) ? payload.materials : [],
    preserve_items: Array.isArray(payload?.preserve) ? payload.preserve : [],
    measurements: payload?.measurements || {},
    source_image_id: payload?.source_image_id || session.active_source_image_id || '',
    mask_uri: payload?.mask_uri || '',
    mask_width: Number(payload?.mask_width) || 0,
    mask_height: Number(payload?.mask_height) || 0,
    zone: payload?.zone || session.zone_name || '',
    created_by_name: user.full_name || user.email,
  });

  const stages = [];
  for (const [index, tpl] of ordered.entries()) {
    stages.push(await sr.entities.VisualStage.create(stagePayload(tpl, index, sequence.id)));
  }

  await sr.entities.StageSequence.update(sequence.id, { status: 'en_proceso' });

  return {
    sequence: { ...sequence, status: 'en_proceso' },
    stages,
    reused: false,
    created_stages: stages.length,
  };
}

async function refreshSequence(sr, sequenceId) {
  const rows = await sr.entities.VisualStage.filter({ stage_sequence_id: sequenceId });
  const list = Array.isArray(rows) ? rows : [];
  const completed = list.filter((s) => s.status === 'completado').length;
  const failed = list.some((s) => s.status === 'error');
  const sequence = await sr.entities.StageSequence.get(sequenceId).catch(() => null);
  const status = completed >= (sequence?.stages_total || list.length) && list.length
    ? 'completado'
    : failed
      ? 'error'
      : 'en_proceso';
  await sr.entities.StageSequence.update(sequenceId, {
    stages_completed: completed,
    status,
  }).catch(() => null);
  return { stages: list, stages_completed: completed, status };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'estado');
    const sr = base44.asServiceRole;

    // ── plan: crear la secuencia con sus etapas ─────────────────────────────
    if (action === 'plan') {
      const sessionId = body?.session_id || '';
      const access = await resolveAccess(base44, user, sessionId);
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session, project } = access;

      const variant = body?.visual_variant_id
        ? await sr.entities.VisualVariant.get(body.visual_variant_id).catch(() => null)
        : null;
      if (!variant) {
        return Response.json(
          { error: 'Genera primero la propuesta final: las etapas se vinculan a esa variante.' },
          { status: 400 },
        );
      }
      if (variant.is_deleted || variant.visual_session_id !== session.id) {
        return Response.json({ error: 'La variante no pertenece a esta sesión' }, { status: 400 });
      }
      if (variant.status !== 'aprobada') {
        return Response.json({ error: 'Aprueba la propuesta antes de preparar las etapas' }, { status: 409 });
      }
      let approvedDesign;
      try {
        approvedDesign = await loadApprovedProposalDesign(sr, variant);
      } catch (error) {
        return Response.json({ error: sanitizeMessage(error?.message || error, 200) }, { status: 409 });
      }
      const recorded = approvedDesign?.scope.element;

      // Biblioteca versionada: si llega system_id se usa ESA versión publicada
      // (las secuencias quedan fijadas a ella). Sin system_id se mantiene el
      // comportamiento anterior con las plantillas planas por system_key.
      const requestedSystemId = String(body?.system_id || recorded?.system_id || '').trim();
      if (recorded?.system_id && requestedSystemId !== recorded.system_id) {
        return Response.json({ error: 'El sistema debe corresponder al sistema guardado en la propuesta.' }, { status: 409 });
      }
      const librarySystem = requestedSystemId
        ? await sr.entities.ConstructionSystem
          .get(requestedSystemId)
          .catch((e) => (e.status === 404 ? null : Promise.reject(e)))
        : null;
      if (requestedSystemId && !librarySystem) {
        return Response.json({ error: 'La versión del sistema constructivo no existe' }, { status: 400 });
      }
      if (librarySystem && librarySystem.status !== 'publicado') {
        return Response.json({ error: 'Solo se usan versiones publicadas del sistema constructivo' }, { status: 400 });
      }

      const systemKey = String(librarySystem?.system_key || body?.system_key || recorded?.system_key || '').trim();
      if (!systemKey) return Response.json({ error: 'Elige el sistema constructivo' }, { status: 400 });
      if (recorded?.system_key && systemKey !== recorded.system_key) {
        return Response.json({ error: 'El sistema debe corresponder al sistema guardado en la propuesta.' }, { status: 409 });
      }

      const templates = librarySystem
        ? await sr.entities.ConstructionStageTemplate
          .filter({ system_id: librarySystem.id, active: true })
          .catch(() => [])
        : await sr.entities.ConstructionStageTemplate
          .filter({ system_key: systemKey, active: true })
          .catch(() => []);
      const ordered = (Array.isArray(templates) ? templates : [])
        .sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0));
      if (!ordered.length) {
        return Response.json({ error: 'Ese sistema constructivo no tiene etapas configuradas' }, { status: 400 });
      }

      const requestedSource = String(body?.source_image_id || '');
      if (variant.source_image_id && requestedSource && requestedSource !== variant.source_image_id) {
        return Response.json({ error: 'La variante pertenece a otra fotografía' }, { status: 400 });
      }
      const sourceId = variant.source_image_id || requestedSource || session.active_source_image_id || '';
      if (sourceId) {
        const source = await sr.entities.SourceImage.get(sourceId).catch(() => null);
        if (!source || source.is_deleted || source.visual_session_id !== session.id) {
          return Response.json({ error: 'La fotografía no pertenece a esta sesión' }, { status: 400 });
        }
        if (!variant.source_image_id && variant.source_image_uri && source.file_uri !== variant.source_image_uri) {
          return Response.json({ error: 'La variante pertenece a otra fotografía' }, { status: 400 });
        }
        if (!variant.source_image_id && !variant.source_image_uri) {
          const rows = await sr.entities.SourceImage.filter({
            visual_session_id: session.id, is_deleted: { $ne: true },
          }, { limit: 2 });
          const available = Array.isArray(rows) ? rows : rows?.items || [];
          if (available.length !== 1 || available[0].id !== sourceId) {
            return Response.json({ error: 'La propuesta no tiene una fotografía identificada' }, { status: 409 });
          }
        }
      }
      const sceneRows = await sr.entities.VisualScene
        .filter({ visual_session_id: session.id, source_image_id: sourceId }, { sort: '-created_date', limit: 5 })
        .catch(() => []);
      const scene = (Array.isArray(sceneRows) ? sceneRows : sceneRows?.items || []).find((row) => !row.is_deleted) || null;

      const prepared = await ensureSequenceWithStages({
        base44, sr, user, session, librarySystem, systemKey, ordered, variant,
        payload: {
          ...body,
          source_image_id: sourceId,
          ...(approvedDesign ? {
            mask_uri: approvedDesign.maskUri,
            mask_width: approvedDesign.scope.mask_size.width,
            mask_height: approvedDesign.scope.mask_size.height,
            instructions: approvedDesign.instructions,
            materials: approvedDesign.materials,
            preserve: approvedDesign.preserve,
            measurements: approvedDesign.measurements,
          } : {}),
        },
        scene, reuseExisting: true,
      });

      return Response.json({
        sequence: prepared.sequence,
        stages: user.role === 'admin' ? prepared.stages : prepared.stages.map(publicVisualStage),
        project_id: project?.id || '',
      });
    }

    // ── plan_test: planificación constructiva sin generación ────────────────
    //
    // Crea o reutiliza la secuencia y sus etapas a partir de las plantillas del
    // sistema de prueba. No requiere una variante generada, no llama a ningún
    // proveedor, no crea imágenes, no inicia trabajos y no reserva ni consume
    // cuota. El flujo comercial (plan) no se modifica: sigue exigiendo variante.
    // Solo administradores, solo entorno Test verificado y con confirmación.
    if (action === 'plan_test') {
      const dataEnv = String(req.headers.get('X-Data-Env') || '').toLowerCase();
      const environment = dataEnv === 'dev'
        ? { code: 'test', label: 'TEST', verified: true }
        : dataEnv === 'prod'
          ? { code: 'production', label: 'PRODUCCIÓN', verified: true }
          : { code: 'unknown', label: 'Entorno no verificado', verified: false };

      if (environment.code !== 'test') {
        return Response.json(
          { error: 'La planificación de prueba solo se permite en Test.', code: 'planificacion_solo_test', environment },
          { status: 403 },
        );
      }
      if (user?.role !== 'admin') {
        return Response.json(
          {
            error: 'Solo un administrador puede ejecutar la planificación de prueba.',
            code: 'planificacion_solo_admin',
            environment,
          },
          { status: 403 },
        );
      }
      if (body?.confirm !== true) {
        return Response.json(
          {
            error: 'La planificación de prueba exige confirmación explícita.',
            code: 'confirmacion_requerida',
            environment,
          },
          { status: 400 },
        );
      }

      const access = await resolveAccess(base44, user, body?.session_id || '');
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      const { session } = access;

      const systemId = String(body?.system_id || '');
      if (!systemId) {
        return Response.json({ error: 'Indica el sistema de prueba', code: 'sistema_requerido' }, { status: 400 });
      }
      const librarySystem = await sr.entities.ConstructionSystem.get(systemId).catch(() => null);
      if (!librarySystem) {
        return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
      }
      if (librarySystem.is_test !== true) {
        return Response.json(
          {
            error: 'Esta planificación solo admite sistemas marcados como prueba. El flujo comercial es plan.',
            code: 'sistema_no_es_prueba',
          },
          { status: 400 },
        );
      }
      if (librarySystem.status !== 'publicado') {
        return Response.json(
          { error: 'El sistema de prueba debe estar publicado para planificar.', code: 'sistema_requerido' },
          { status: 400 },
        );
      }

      const systemKey = String(librarySystem.system_key || '');
      const templates = await sr.entities.ConstructionStageTemplate
        .filter({ system_id: librarySystem.id, active: true })
        .catch(() => []);
      const ordered = (Array.isArray(templates) ? templates : templates?.items || [])
        .sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0));
      if (!ordered.length) {
        return Response.json({ error: 'El sistema de prueba no declara etapas', code: 'sistema_sin_etapas' }, { status: 400 });
      }

      // Dependencias: toda etapa requerida debe existir y ejecutarse antes.
      const orderByKey = new Map(ordered.map((tpl) => [String(tpl.stage_key || ''), Number(tpl.stage_order) || 0]));
      const dependencyErrors = [];
      ordered.forEach((tpl) => {
        (Array.isArray(tpl.requires) ? tpl.requires : []).forEach((requiredKey) => {
          const requiredOrder = orderByKey.get(String(requiredKey));
          if (!requiredOrder) {
            dependencyErrors.push(`${tpl.stage_name} requiere "${requiredKey}", que no existe en el sistema.`);
          } else if (requiredOrder >= (Number(tpl.stage_order) || 0)) {
            dependencyErrors.push(`${tpl.stage_name} requiere "${requiredKey}", que no se ejecuta antes.`);
          }
        });
      });
      if (dependencyErrors.length) {
        return Response.json(
          { error: 'Las dependencias entre etapas no son válidas', code: 'dependencias_invalidas', detail: dependencyErrors },
          { status: 400 },
        );
      }

      const sceneRows = await sr.entities.VisualScene
        .filter({ visual_session_id: session.id }, { sort: '-created_date', limit: 1 })
        .catch(() => []);
      const scene = (Array.isArray(sceneRows) ? sceneRows : sceneRows?.items || [])[0] || null;
      if (!scene) {
        return Response.json(
          { error: 'Prepara primero la escena constructiva: sin escena no hay nada que planificar.', code: 'escena_requerida' },
          { status: 409 },
        );
      }
      const elementRows = await sr.entities.BuildingElement
        .filter({ visual_scene_id: scene.id }, { limit: 200 })
        .catch(() => []);
      const elements = (Array.isArray(elementRows) ? elementRows : elementRows?.items || []).filter((e) => !e.is_deleted);

      const prepared = await ensureSequenceWithStages({
        base44, sr, user, session, librarySystem, systemKey, ordered, variant: null,
        payload: body, scene, reuseExisting: true,
      });

      const stageStates = resolveStageStates(elements, prepared.stages);

      await sr.entities.OpAuditLog.create({
        entity: 'StageSequence',
        entity_id: prepared.sequence.id,
        action: prepared.reused ? 'update' : 'create',
        field: 'plan_test',
        old_value: '',
        new_value: String(prepared.stages.length),
        actor: user.full_name || user.email || '',
        timestamp: new Date().toISOString(),
        description: `Planificación de prueba ${systemKey} v${Number(librarySystem.version) || 1} · ${prepared.reused ? 'secuencia reutilizada' : 'secuencia creada'} · ${prepared.created_stages} etapa(s) creadas`,
      }).catch(() => {});

      return Response.json({
        planned: true,
        environment,
        system: {
          id: librarySystem.id,
          key: systemKey,
          name: librarySystem.name,
          version: Number(librarySystem.version) || 1,
          is_test: true,
        },
        scene: {
          id: scene.id,
          version: Number(scene.version) || 1,
          elements: elements.length,
        },
        sequence: {
          id: prepared.sequence.id,
          status: prepared.sequence.status,
          stages_total: prepared.sequence.stages_total,
          reused: prepared.reused,
        },
        stages: prepared.stages.map((stage) => ({
          id: stage.id,
          key: stage.stage_key,
          name: stage.stage_name,
          order: stage.stage_order,
          operation: stage.operation,
          status: stage.status,
        })),
        dependencies: ordered.map((tpl) => ({
          stage_key: tpl.stage_key,
          requires: Array.isArray(tpl.requires) ? tpl.requires : [],
        })),
        stage_states: stageStates.map((state) => ({
          stage_order: state.stage_order,
          stage_key: state.stage_key,
          stage_name: state.stage_name,
          present: (state.present || []).map((item) => item.key || item.id),
          visible: (state.visible || []).map((item) => item.key || item.id),
          appearing: state.appearing || [],
          hidden: (state.hidden || []).map((item) => item.key || item.id),
          retired: state.retired || [],
        })),
        created_stages: prepared.created_stages,
        note: 'Planificación sin generación: no se creó ninguna imagen, no se inició ningún trabajo y no se reservó ni consumió cuota.',
      });
    }

    // ── generar: una etapa ─────────────────────────────────────────────────
    if (action === 'generar') {
      if (user.role !== 'admin') {
        return Response.json({ error: 'Usa la confirmación de imágenes en Etapas.' }, { status: 403 });
      }
      const stageId = body?.stage_id || '';
      if (!stageId) return Response.json({ error: 'Falta la etapa' }, { status: 400 });

      const stage = await sr.entities.VisualStage
        .get(stageId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!stage) return Response.json({ error: 'Etapa no encontrada' }, { status: 404 });
      const sequence = await sr.entities.StageSequence
        .get(stage.stage_sequence_id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!sequence) return Response.json({ error: 'Secuencia no encontrada' }, { status: 404 });

      const access = await resolveAccess(base44, user, sequence.visual_session_id);
      if (access.error) return Response.json({ error: access.error }, { status: access.status });
      if (stage.status === 'completado') {
        if (stage.image_uri || stage.image_url) return Response.json({ stage, already_done: true });
        return Response.json({ error: 'La etapa figura como terminada y requiere revisar su imagen.', code: 'imagen_sin_vinculo' }, { status: 409 });
      }
      if (stage.status === 'generando') {
        return Response.json({ error: 'La etapa ya tiene una generación en curso.', code: 'etapa_en_curso' }, { status: 409 });
      }
      const { session } = access;

      // Política compartida: una etapa constructiva solo se genera si su
      // planificación está vigente y sus dependencias están satisfechas. Se
      // comprueba antes de reservar cuota.
      const guard = evaluateStageGeneration({
        stage,
        sequence,
        ...(await loadGenerationGuard(sr, sequence)),
        access: { canGenerate: true },
      });
      if (!guard.ok) {
        return Response.json({
          error: guard.error,
          code: guard.code,
          detail: guard.detail,
          mode: guard.mode,
          dependencies: guard.dependencies,
        }, { status: 409 });
      }

      if (guard.plan_id) return useCompiledPlan(guard.plan_id);

      if (sequence.visual_variant_id) {
        const variant = await sr.entities.VisualVariant.get(sequence.visual_variant_id)
          .catch((error) => error.status === 404 ? null : Promise.reject(error));
        if (!variant || variant.visual_session_id !== session.id
          || (variant.source_image_id && variant.source_image_id !== sequence.source_image_id)) {
          return Response.json({ error: 'La propuesta aprobada no corresponde a la fotografía de la etapa.' }, { status: 409 });
        }
        try {
          if (await loadApprovedProposalDesign(sr, variant)) {
            return Response.json({
              error: 'Prepara el plan de esta propuesta antes de generar sus etapas.', code: 'plan_requerido',
            }, { status: 409 });
          }
        } catch (error) {
          return Response.json({ error: sanitizeMessage(error?.message || error, 200) }, { status: 409 });
        }
      }

      const engine = await loadEngineConfig(base44);
      if (!engine.enabled) {
        return Response.json({ error: 'El motor de IA visual está desactivado en Configuración.' }, { status: 503 });
      }

      const operation = STAGE_OPERATIONS.includes(stage.operation) ? stage.operation : 'construct';
      const route = operationRoute(engine, operation);
      if (!route.supported) {
        const message = `${OPERATION_LABELS[operation] || operation} usa ${route.provider}, que solo ejecuta: ${(OPERATIONS_BY_PROVIDER[route.provider] || []).map((key) => OPERATION_LABELS[key] || key).join(', ')}.`;
        await sr.entities.VisualStage.update(stage.id, { status: 'error', error_message: message });
        return Response.json({ error: 'Esta etapa no puede generarse con el motor asignado', detail: message }, { status: 400 });
      }
      if (!route.configured) {
        const detail = route.provider === 'replicate_api'
          ? 'Falta el secreto REPLICATE_API_TOKEN.'
          : 'Faltan los secretos COMFYUI_BASE_URL y COMFYUI_API_KEY.';
        await sr.entities.VisualStage.update(stage.id, { status: 'error', error_message: detail });
        return Response.json({ error: 'El motor asignado a esta etapa no está configurado', detail }, { status: 503 });
      }

      const quota = await checkGenerationQuota({ sr, user, config: engine, provider: route.provider });
      if (!quota.allowed) {
        return Response.json({ error: quota.message, code: quota.code, usage: quota.usage }, { status: 429 });
      }

      // Imagen base: la etapa anterior ya generada; si es la primera, la foto original.
      let baseUri = '';
      if (Number(stage.stage_order) > 1) {
        const previousRows = await sr.entities.VisualStage
          .filter({ stage_sequence_id: sequence.id, stage_order: Number(stage.stage_order) - 1 })
          .catch(() => []);
        const previous = (Array.isArray(previousRows) ? previousRows : [])[0];
        if (!previous?.image_uri) {
          return Response.json(
            { error: `Primero genera la etapa ${Number(stage.stage_order) - 1}: cada etapa parte de la anterior.` },
            { status: 409 },
          );
        }
        baseUri = previous.image_uri;
      } else if (sequence.source_image_id) {
        const source = await sr.entities.SourceImage.get(sequence.source_image_id).catch(() => null);
        if (!source || source.is_deleted || source.visual_session_id !== session.id) {
          return Response.json({ error: 'La fotografía no pertenece a la sesión de la etapa.' }, { status: 409 });
        }
        baseUri = source?.file_uri || source?.file_url || '';
      }

      const baseUrl = baseUri.startsWith('http') ? baseUri : await signVisualFile(base44, baseUri, 900);
      if (!baseUrl) return Response.json({ error: 'No se pudo preparar la imagen base de la etapa' }, { status: 400 });

      const maskUrl = await signVisualFile(base44, sequence.mask_uri, 900);
      if (!maskUrl) {
        return Response.json({ error: 'No se pudo preparar la máscara de la etapa.' }, { status: 400 });
      }

      const template = await sr.entities.ConstructionStageTemplate
        .filter({ system_key: stage.system_key, stage_order: Number(stage.stage_order) })
        .catch(() => []);
      const hint = (Array.isArray(template) ? template : [])[0]?.prompt_hint || '';

      const prompt = buildStagePrompt({
        system_label: stage.system_label || sequence.system_label,
        stage_name: stage.stage_name,
        stage_description: stage.stage_description,
        stage_order: stage.stage_order,
        total_stages: sequence.stages_total,
        operation,
        instructions: sequence.instructions,
        materials: sequence.materials ?? [],
        preserve: sequence.preserve_items ?? [],
        measurements: sequence.measurements ?? {},
        zone: sequence.zone || session.zone_name || '',
        prompt_hint: hint,
      });

      const modelForOperation = engine.models?.[operation] || '';
      const modelVersion = route.provider === 'replicate_api' ? engine.replicate_version || '' : '';
      const startedAt = new Date().toISOString();

      // Cuota GLOBAL: cada etapa es una generación real. Una secuencia de cuatro
      // etapas consume cuatro unidades, no una. Se reserva justo antes de enviar.
      const reservation = await reserveGeneration({
        sr,
        user,
        provider: route.provider,
        operation,
        kind: 'stage',
        model: modelForOperation,
        refs: {
          visual_project_id: sequence.visual_project_id || '',
          visual_session_id: sequence.visual_session_id || '',
          stage_sequence_id: sequence.id,
          visual_stage_id: stage.id,
        },
      });
      if (!reservation.allowed) {
        return Response.json(
          { error: reservation.message, code: reservation.code, usage: reservation.usage },
          { status: 429 },
        );
      }
      const usageEventId = reservation.event?.id || '';

      await sr.entities.VisualStage.update(stage.id, {
        status: 'generando',
        prompt,
        provider: route.provider,
        model: modelForOperation,
        model_version: modelVersion,
        started_at: startedAt,
        error_message: '',
      });

      // Revalidación previa al envío: entre la reserva y este punto la escena o
      // las dependencias pudieron cambiar. Si ya no procede, se libera la unidad
      // reservada y la etapa vuelve a pendiente.
      const updatedContext = await loadGenerationGuard(sr, sequence).catch(() => null);
      const recheck = updatedContext && evaluateStageGeneration({
        stage: await sr.entities.VisualStage.get(stage.id).catch(() => stage),
        sequence,
        ...updatedContext,
        access: { canGenerate: true },
      });
      if (!recheck?.ok || recheck.plan_id) {
        await markCancelled(sr, usageEventId, {
          reason: 'dejo_de_ser_vigente',
          remoteStateKnown: true,
        }).catch(() => null);
        await sr.entities.VisualStage.update(stage.id, {
          status: 'pendiente',
          error_message: '',
        }).catch(() => null);
        if (!recheck) return Response.json({ error: 'No se pudo verificar la planificación de la etapa.' }, { status: 500 });
        if (recheck.plan_id) return useCompiledPlan(recheck.plan_id);
        return Response.json({
          error: recheck.error,
          code: recheck.code,
          detail: recheck.detail,
          dependencies: recheck.dependencies,
        }, { status: 409 });
      }

      const outcome = await submitJob({
        base44,
        config: engine,
        provider: route.provider,
        request: {
          prompt,
          imageUrl: baseUrl,
          maskUrl,
          operation,
          model: modelForOperation,
          modelVersion,
          maskPolarity: engine.mask_polarity || 'white_is_hole',
          projectId: sequence.visual_project_id || '',
          sessionId: session.id,
        },
      });

      const duration = Math.max(0, Date.now() - new Date(startedAt).getTime());

      if (outcome.status === 'failed') {
        const message = sanitizeMessage(outcome.error || 'El motor no pudo generar la etapa', 900);
        await sr.entities.VisualStage.update(stage.id, {
          status: 'error',
          error_message: message,
          duration_ms: duration,
          finished_at: new Date().toISOString(),
        });
        await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
        await refreshSequence(sr, sequence.id);
        return Response.json({ error: 'No se pudo generar la etapa', detail: message, stage_id: stage.id }, { status: 502 });
      }

      if (outcome.status === 'processing') {
        const message = `El motor asignado (${route.provider}) responde de forma asíncrona y las etapas todavía no consultan trabajos en curso. Asigna un motor síncrono para esta operación.`;
        await sr.entities.VisualStage.update(stage.id, {
          status: 'error',
          error_message: message,
          provider_job_id: outcome.provider_job_id || '',
          duration_ms: duration,
          finished_at: new Date().toISOString(),
        });
        // El trabajo ya viajó al proveedor: no se libera la unidad.
        await markSent(sr, usageEventId, { providerJobId: outcome.provider_job_id || '' }).catch(() => null);
        await markUnknownBilling(sr, usageEventId, { message }).catch(() => null);
        await refreshSequence(sr, sequence.id);
        return Response.json({ error: message, stage_id: stage.id }, { status: 501 });
      }

      let imageUri;
      try {
        imageUri = await storePrivateImage(sr, outcome.result_url, `etapa-${stage.stage_order}-${session.id}`);
      } catch (error) {
        const message = sanitizeMessage(error?.message || error, 400);
        await sr.entities.VisualStage.update(stage.id, {
          status: 'error', error_message: message, duration_ms: duration, finished_at: new Date().toISOString(),
        });
        await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
        await refreshSequence(sr, sequence.id);
        return Response.json({ error: 'La imagen de la etapa no se pudo guardar.', stage_id: stage.id }, { status: 502 });
      }

      const cost = outcome.cost || {};
      const gpuSeconds = Number(outcome.gpu_seconds);
      const updated = await sr.entities.VisualStage.update(stage.id, {
        status: 'completado',
        image_uri: imageUri,
        provider: route.provider,
        model: outcome.model || modelForOperation,
        model_version: outcome.model_version || modelVersion,
        duration_ms: duration,
        gpu_seconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
        cost_value: typeof cost.value === 'number' ? cost.value : undefined,
        cost_unit: cost.unit || '',
        cost_currency: cost.currency || '',
        cost_estimate_value: estimateCost(gpuSeconds, engine.gpu_price_per_second) ?? undefined,
        cost_estimate_currency: 'USD',
        finished_at: new Date().toISOString(),
        error_message: '',
      });

      await markCompleted(sr, usageEventId, {
        estimatedUsd: estimateCost(gpuSeconds, engine.gpu_price_per_second) ?? undefined,
        observedUsd: cost.currency === 'USD' && typeof cost.value === 'number' ? cost.value : undefined,
        gpuSeconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
        model: outcome.model || modelForOperation,
      }).catch(() => null);

      const summary = await refreshSequence(sr, sequence.id);

      return Response.json({
        stage: updated,
        sequence_id: sequence.id,
        stages_completed: summary.stages_completed,
        stages_total: sequence.stages_total,
        status: summary.status,
      });
    }

    // ── estado: lectura de la secuencia ────────────────────────────────────
    const sequenceId = body?.sequence_id || '';
    if (!sequenceId) return Response.json({ error: 'Falta la secuencia' }, { status: 400 });

    const sequence = await sr.entities.StageSequence
      .get(sequenceId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!sequence) return Response.json({ error: 'Secuencia no encontrada' }, { status: 404 });

    const access = await resolveAccess(base44, user, sequence.visual_session_id, false);
    if (access.error) return Response.json({ error: access.error }, { status: access.status });

    const rows = await sr.entities.VisualStage.filter({ stage_sequence_id: sequenceId });
    const stages = (Array.isArray(rows) ? rows : [])
      .sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0));

    return Response.json({ sequence, stages: user.role === 'admin' ? stages : stages.map(publicVisualStage) });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}

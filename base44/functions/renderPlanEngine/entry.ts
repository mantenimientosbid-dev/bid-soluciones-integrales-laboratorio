import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  resolveVisualTarget, signVisualFile, sanitizeMessage,
} from '../../shared/visualStudioAccess.js';
import { loadEngineConfig, operationRoute } from '../../shared/visualEngine/index.js';
import { checkGenerationQuota } from '../../shared/visualEngine/quota.js';
import {
  compileRenderPlan, validateSceneAgainstSystem,
} from '../../shared/renderEngine/compiler.js';
import { listCapabilities, capabilitiesFor } from '../../shared/renderEngine/capabilities.js';
import { invalidateRenderPlans, CHANGE_TYPES } from '../../shared/renderEngine/invalidation.js';
import { summarizeBudget } from '../../shared/renderEngine/budget.js';
import { qualityIndicators, stageConsistency } from '../../shared/renderEngine/quality.js';
import { toPortablePlan, RENDERPLAN_CONTRACT_VERSION } from '../../shared/renderEngine/contracts.js';
import { planValidityReport, supersessionUpdates } from '../../shared/renderEngine/validity.js';
import { evaluatePlanExecution, evaluateStageGeneration } from '../../shared/visualEngine/generationPolicy.js';
import { publicRenderPlan } from '../../shared/renderEngine/presentation.js';
import { loadApprovedProposalDesign } from '../../shared/visualProposalScope.js';

// BID Construction Engine — Fase 3: motor de planificación de renders.
//
// Acciones:
//   capabilities   → registro de capacidades declaradas por proveedor.
//   validate_scene → escena contra sistema versionado (correcciones 0.2 / 0.3).
//   plan_stages    → compila RenderPlan por etapa seleccionada (sin generar nada).
//   invalidate     → marca selectivamente lo que debe regenerarse.
//   list           → planes de una secuencia.
//   detail         → un plan con previsualizaciones firmadas de corta vida.
//   approve        → aprobación o rechazo humano con motivo.
//   quality_check  → indicadores de calidad sobre metadatos del resultado.
//
// Esta función NUNCA llama a un proveedor de imágenes: solo planifica, valida,
// estima e invalida. La ejecución real vive en visualStudioEtapas y queda para
// una prueba autorizada.

const OPERATIONS = ['remove', 'finish', 'construct', 'repair'];

function asList(rows) {
  if (Array.isArray(rows)) return rows;
  if (rows && Array.isArray(rows.items)) return rows.items;
  return [];
}

async function loadSequence(sr, sessionId, sequenceId) {
  if (sequenceId) {
    const sequence = await sr.entities.StageSequence
      .get(sequenceId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!sequence) return null;
    return sequence.visual_session_id === sessionId && !sequence.is_deleted ? sequence : null;
  }
  const rows = await sr.entities.StageSequence
    .filter({ visual_session_id: sessionId }, { sort: '-created_date', limit: 5 })
    .catch(() => []);
  return asList(rows)[0] || null;
}

async function loadSceneContext(sr, sessionId, sequence) {
  const sceneRows = sequence?.scene_id
    ? [await sr.entities.VisualScene.get(sequence.scene_id).catch(() => null)].filter(Boolean)
    : asList(await sr.entities.VisualScene
      .filter({
        visual_session_id: sessionId,
        ...(sequence?.source_image_id ? { source_image_id: sequence.source_image_id } : {}),
      }, { sort: '-created_date', limit: 1 })
      .catch(() => []));

  const scene = sceneRows.find((row) => !row.is_deleted && row.visual_session_id === sessionId
    && (!sequence?.source_image_id || row.source_image_id === sequence.source_image_id)) || null;
  if (!scene) return { scene: null, elements: [], system: null, systemStages: [], systemElements: [] };

  const elements = asList(await sr.entities.BuildingElement
    .filter({ visual_scene_id: scene.id }, { sort: 'element_code', limit: 300 })
    .catch(() => []));

  const system = sequence?.system_id
    ? await sr.entities.ConstructionSystem.get(sequence.system_id).catch(() => null)
    : null;

  const systemStages = system
    ? asList(await sr.entities.ConstructionStageTemplate
      .filter({ system_id: system.id, active: true }, { sort: 'stage_order', limit: 100 })
      .catch(() => []))
    : asList(await sr.entities.ConstructionStageTemplate
      .filter({ system_key: sequence?.system_key || '', active: true }, { sort: 'stage_order', limit: 100 })
      .catch(() => []));

  const systemElements = system
    ? asList(await sr.entities.ConstructionSystemElement
      .filter({ system_id: system.id }, { sort: 'element_key', limit: 300 })
      .catch(() => []))
    : [];

  return { scene, elements, system, systemStages, systemElements };
}

function mergeStageOrders(systemStages, sequenceStages) {
  const byOrder = new Map(asList(systemStages).map((s) => [Number(s.stage_order) || 0, s]));
  asList(sequenceStages).forEach((stage) => {
    const order = Number(stage.stage_order) || 0;
    if (order && !byOrder.has(order)) {
      byOrder.set(order, {
        stage_key: stage.stage_key || '',
        stage_name: stage.stage_name || `Etapa ${order}`,
        stage_order: order,
      });
    }
  });
  return [...byOrder.values()].sort((a, b) => Number(a.stage_order) - Number(b.stage_order));
}

export default async function (req) {
  let admin = false;
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'list');
    const sr = base44.asServiceRole;
    admin = user.role === 'admin';
    if (!admin && !['list', 'plan_stages'].includes(action)) {
      return Response.json({ error: 'Herramienta reservada para administración' }, { status: 403 });
    }

    // ── capabilities: registro declarado (solo lectura) ─────────────────────
    if (action === 'capabilities') {
      const engine = await loadEngineConfig(base44);
      return Response.json({
        contract: RENDERPLAN_CONTRACT_VERSION,
        providers: listCapabilities(),
        routes: {
          remove: operationRoute(engine, 'remove'),
          finish: operationRoute(engine, 'finish'),
          construct: operationRoute(engine, 'construct'),
          repair: operationRoute(engine, 'repair'),
        },
        engine: { enabled: engine.enabled, models: engine.models, provider: engine.provider },
      });
    }

    // ── detail / approve: se resuelven por el plan, no por el id recibido ───
    if (action === 'detail' || action === 'approve' || action === 'quality_check') {
      const planId = String(body?.plan_id || '');
      if (!planId) return Response.json({ error: 'Falta el plan' }, { status: 400 });
      const plan = await sr.entities.RenderPlan
        .get(planId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!plan) return Response.json({ error: 'Plan no encontrado' }, { status: 404 });

      // El acceso se calcula desde la sesión del plan: nunca desde un id enviado.
      const target = await resolveVisualTarget(base44, user, plan.visual_session_id, { write: action === 'approve' });
      if (target.error) return Response.json({ error: target.error }, { status: target.status });

      if (action === 'approve') {
        if (plan.approval_status === 'aprobada') {
          return Response.json({ error: 'Este plan ya está aprobado: un plan aprobado no se reescribe.' }, { status: 409 });
        }
        const decision = String(body?.decision || '');
        if (!['aprobada', 'rechazada', 'ajustes'].includes(decision)) {
          return Response.json({ error: 'Decisión no válida' }, { status: 400 });
        }
        const updated = await sr.entities.RenderPlan.update(plan.id, {
          approval_status: decision,
          approval_reason: String(body?.reason || '').slice(0, 600),
          approval_by_name: user.full_name || user.email || '',
          approval_at: new Date().toISOString(),
        });
        return Response.json({ plan: updated, portable: toPortablePlan(updated) });
      }

      if (action === 'quality_check') {
        const stageId = String(body?.stage_id || plan.stage_id || '');
        const stage = stageId
          ? await sr.entities.VisualStage.get(stageId).catch(() => null)
          : null;
        const indicators = qualityIndicators({ plan, result: stage });
        const basePlan = Number(plan.stage_order) > 1
          ? asList(await sr.entities.RenderPlan
            .filter({ stage_sequence_id: plan.stage_sequence_id, stage_order: Number(plan.stage_order) - 1 }, { limit: 1 })
            .catch(() => []))[0] || null
          : null;
        return Response.json({
          plan_id: plan.id,
          indicators,
          consistency: stageConsistency({ basePlan, plan, result: stage }),
        });
      }

      const sourceUrl = plan.source_image_reference
        ? (String(plan.source_image_reference).startsWith('http')
          ? plan.source_image_reference
          : await signVisualFile(base44, plan.source_image_reference, 900))
        : '';
      const maskUrl = plan.binary_mask_reference
        ? await signVisualFile(base44, plan.binary_mask_reference, 900)
        : '';

      return Response.json({
        plan,
        portable: toPortablePlan(plan),
        preview: { source_url: sourceUrl, mask_url: maskUrl },
        capabilities: capabilitiesFor(plan.provider_id),
      });
    }

    // ── a partir de aquí todo cuelga de una sesión visual ──────────────────
    const sessionId = String(body?.session_id || '');
    if (!sessionId) return Response.json({ error: 'Falta la sesión visual' }, { status: 400 });

    const write = action === 'plan_stages' || action === 'invalidate';
    const target = await resolveVisualTarget(base44, user, sessionId, { write });
    if (target.error) return Response.json({ error: target.error }, { status: target.status });
    const { session, project } = target;

    const sequence = await loadSequence(sr, session.id, String(body?.sequence_id || ''));
    if (!sequence) return Response.json({ error: 'No hay secuencia de etapas para esta sesión' }, { status: 404 });

    const context = await loadSceneContext(sr, session.id, sequence);
    const stages = asList(await sr.entities.VisualStage
      .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 100 })
      .catch(() => []));

    // ── validate_scene ─────────────────────────────────────────────────────
    if (action === 'validate_scene') {
      const report = validateSceneAgainstSystem({
        scene: context.scene,
        elements: context.elements,
        system: context.system,
        systemStages: context.systemStages,
        systemElements: context.systemElements,
      });
      return Response.json({
        session_id: session.id,
        sequence_id: sequence.id,
        scene: context.scene
          ? { id: context.scene.id, version: context.scene.version, sync_status: context.scene.sync_status, elements: context.elements.length }
          : null,
        system: context.system
          ? { id: context.system.id, name: context.system.name, version: context.system.version, status: context.system.status }
          : null,
        report,
      });
    }

    // ── list ───────────────────────────────────────────────────────────────
    if (action === 'list') {
      const plans = asList(await sr.entities.RenderPlan
        .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 200 }));
      if (!admin) return Response.json({ plans: plans.map(publicRenderPlan) });
      return Response.json({
        sequence_id: sequence.id,
        scene_id: context.scene?.id || '',
        scene_version: context.scene?.version || 0,
        sync_status: context.scene?.sync_status || '',
        plans,
        contract: RENDERPLAN_CONTRACT_VERSION,
      });
    }

    // ── validity: clasificación de vigencia (solo lectura) ─────────────────
    if (action === 'validity') {
      const plans = asList(await sr.entities.RenderPlan
        .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 200 })
        .catch(() => []));
      const report = planValidityReport({ plans, sceneVersion: context.scene?.version || 0 });
      return Response.json({
        sequence_id: sequence.id,
        scene_id: context.scene?.id || '',
        sync_status: context.scene?.sync_status || '',
        ...report,
        contract: RENDERPLAN_CONTRACT_VERSION,
      });
    }

    // ── preflight: veredicto de generación (solo lectura) ──────────────────
    // Aplica la misma política que las rutas reales, sin reservar cuota, sin
    // crear trabajos y sin escribir nada.
    if (action === 'preflight') {
      const planId = String(body?.plan_id || '');
      const stageId = String(body?.stage_id || '');
      const plans = asList(await sr.entities.RenderPlan
        .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 200 })
        .catch(() => []));
      const base = {
        stages,
        plans,
        templates: context.systemStages,
        scene: context.scene,
        system: context.system,
        access: { canGenerate: true },
      };

      let result;
      if (planId) {
        const plan = plans.find((row) => row.id === planId) || null;
        if (!plan) return Response.json({ error: 'El plan no pertenece a esta secuencia' }, { status: 404 });
        result = evaluatePlanExecution({
          plan,
          stage: stages.find((row) => row.id === plan.stage_id) || null,
          ...base,
        });
      } else {
        const stage = stages.find((row) => row.id === stageId) || null;
        if (!stage) return Response.json({ error: 'Falta la etapa o el plan' }, { status: 400 });
        result = evaluateStageGeneration({ stage, sequence, ...base });
      }

      return Response.json({
        ...result,
        sequence_id: sequence.id,
        scene_id: context.scene?.id || '',
        scene_version: context.scene?.version || 0,
        note: 'Veredicto de solo lectura: no se reservó cuota, no se creó ningún trabajo y no se llamó a ningún proveedor.',
        contract: RENDERPLAN_CONTRACT_VERSION,
      });
    }

    // ── invalidate ─────────────────────────────────────────────────────────
    if (action === 'invalidate') {
      const change = body?.change || {};
      if (!CHANGE_TYPES.includes(String(change?.type || ''))) {
        return Response.json(
          { error: `Tipo de cambio no válido. Válidos: ${CHANGE_TYPES.join(', ')}` },
          { status: 400 },
        );
      }

      const plans = asList(await sr.entities.RenderPlan
        .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 200 })
        .catch(() => []));
      if (!plans.length) {
        return Response.json({ error: 'No hay planes compilados para esta secuencia' }, { status: 409 });
      }

      const result = invalidateRenderPlans({
        plans,
        elements: context.elements,
        change,
      });
      if (!result.ok) return Response.json({ error: result.error }, { status: 400 });

      const recordIdByPlanId = new Map(plans.map((plan) => [plan.render_plan_id, plan.id]));
      let applied = 0;
      if (body?.apply && result.affected.length) {
        const reason = String(body?.reason || `Cambio de ${change.type}${change.element_key ? ` en ${change.element_key}` : ''}`).slice(0, 300);
        for (const item of result.affected) {
          const recordId = recordIdByPlanId.get(item.render_plan_id);
          if (!recordId) continue;
          await sr.entities.RenderPlan.update(recordId, {
            execution_status: 'desactualizado',
            stale_reason: reason,
          }).catch(() => null);
          applied += 1;
        }
        // Las etapas conservan su imagen: solo se marcan para revisión.
        const stageIds = new Set(result.affected.map((item) => item.stage_id).filter(Boolean));
        for (const stageId of stageIds) {
          await sr.entities.VisualStage.update(stageId, {
            stale: true,
            stale_reason: reason,
            pending_render: true,
          }).catch(() => null);
        }
      }

      return Response.json({
        ...result,
        applied,
        applied_note: applied
          ? 'Los planes afectados se marcaron como desactualizados y sus etapas para regenerar. No se borró ninguna imagen.'
          : 'No se aplicó nada: la revisión no marca cambios por sí sola.',
      });
    }

    // ── plan_stages ────────────────────────────────────────────────────────
    if (action === 'plan_stages') {
      if (!stages.length) return Response.json({ error: 'La secuencia no tiene etapas' }, { status: 409 });

      const requested = Array.isArray(body?.stage_ids) && body.stage_ids.length
        ? stages.filter((stage) => body.stage_ids.includes(stage.id))
        : stages;
      if (!requested.length) return Response.json({ error: 'No se seleccionó ninguna etapa válida' }, { status: 400 });

      const engine = await loadEngineConfig(base44);
      if (!engine.enabled) {
        return Response.json({ error: 'El motor de IA visual está desactivado en Configuración.' }, { status: 503 });
      }

      const sourceImage = sequence.source_image_id
        ? await sr.entities.SourceImage.get(sequence.source_image_id).catch(() => null)
        : null;
      const variant = sequence.visual_variant_id
        ? await sr.entities.VisualVariant.get(sequence.visual_variant_id).catch(() => null)
        : null;
      if ((sequence.source_image_id && (!sourceImage || sourceImage.is_deleted || sourceImage.visual_session_id !== session.id))
        || (sequence.visual_variant_id && (!variant || variant.is_deleted || variant.status !== 'aprobada'
          || variant.visual_session_id !== session.id
          || (variant.source_image_id && variant.source_image_id !== sequence.source_image_id)))) {
        return Response.json({ error: 'La secuencia tiene referencias fuera de la propuesta o la fotografía.' }, { status: 409 });
      }
      let approvedDesign = null;
      if (variant) {
        try {
          approvedDesign = await loadApprovedProposalDesign(sr, variant);
        } catch (error) {
          return Response.json({ error: sanitizeMessage(error?.message || error, 200) }, { status: 409 });
        }
        const recorded = approvedDesign?.scope.element;
        if ((recorded?.system_id && recorded.system_id !== sequence.system_id)
          || (recorded?.system_key && recorded.system_key !== sequence.system_key)) {
          return Response.json({ error: 'El sistema de la secuencia no corresponde al sistema guardado en la propuesta.' }, { status: 409 });
        }
      }

      const systemStages = mergeStageOrders(context.systemStages, stages);
      // Solo se permite simular el enrutamiento hacia un proveedor registrado.
      const providerOverride = admin && ['base44_native', 'replicate_api', 'comfyui_self_hosted']
        .includes(String(body?.provider_override || ''))
        ? String(body.provider_override)
        : '';

      const compiled = [];
      const failures = [];

      for (const stage of requested) {
        const operation = OPERATIONS.includes(stage.operation) ? stage.operation : 'construct';
        const route = operationRoute(engine, operation);
        const provider = providerOverride || route.provider;

        const outcome = compileRenderPlan({
          scene: context.scene,
          elements: context.elements,
          system: context.system,
          systemStages,
          systemElements: context.systemElements,
          sequence,
          stage,
          stages,
          session,
          project,
          engineConfig: engine,
          provider,
          operation,
          instructions: sequence.instructions || '',
          materials: sequence.materials || [],
          preserve: sequence.preserve_items || [],
          measurements: sequence.measurements || {},
          zone: sequence.zone || session.zone_name || '',
          projectTitle: project?.title || '',
          sourceImage,
          referenceVariant: variant,
          approvedDesign,
          createdBy: user.full_name || user.email || '',
        });

        if (outcome.ok && outcome.plan) {
          compiled.push({ stage, plan: outcome.plan, provider_request: outcome.provider_request });
        } else {
          const review = outcome.errors.find((issue) => issue.code === 'objeto_aprobado_requiere_revision');
          if (review) return Response.json({ error: review.message, code: review.code }, { status: 409 });
          failures.push({
            stage_id: stage.id,
            stage_name: stage.stage_name,
            stage_order: stage.stage_order,
            operation,
            provider,
            errors: outcome.errors,
            warnings: outcome.warnings,
          });
        }
      }

      // Cuotas por proveedor (sin consumir nada).
      const providers = [...new Set(compiled.map((item) => item.plan.provider_id))];
      const quotas = [];
      for (const provider of providers) {
        quotas.push(await checkGenerationQuota({ sr, user, config: engine, provider }));
      }
      const blockingQuota = quotas.find((quota) => !quota.allowed) || null;

      const budget = summarizeBudget({
        plans: compiled.map((item) => item.plan),
        config: engine,
        usage: quotas[0] ? { usage: quotas[0].usage, limits: quotas[0].usage?.limits } : null,
        projectLimitUsd: Number(body?.project_limit_usd) || 0,
      });

      // Persistencia idempotente: el mismo plan no se duplica.
      let persisted = [];
      let duplicates = 0;
      if (body?.persist && compiled.length) {
        for (const item of compiled) {
          const existing = asList(await sr.entities.RenderPlan
            .filter({ idempotency_key: item.plan.idempotency_key }, { limit: 1 }));
          if (existing.length) {
            duplicates += 1;
            persisted.push(existing[0]);
            continue;
          }
          const created = await sr.entities.RenderPlan.create({
            ...item.plan,
            visual_session_id: session.id,
            visual_project_id: session.visual_project_id || '',
            client_email: session.client_email || '',
            execution_status: 'planificado',
            approval_status: 'pendiente',
          });
          persisted.push(created);
        }
      }

      // ── Control de vigencia ──────────────────────────────────────────────
      // Al compilar sobre la versión vigente, los planes de versiones anteriores
      // dejan de ser ejecutables: se marcan y se anota qué plan los sustituye.
      // No se borra ninguno, no se toca un trabajo en vuelo y no se reescribe el
      // resultado de un plan completado.
      let supersession = { marked: 0, kept_historical: 0, omitted_in_flight: 0, unchanged: 0, updates: [] };
      if (body?.persist) {
        const allPlans = asList(await sr.entities.RenderPlan
          .filter({ stage_sequence_id: sequence.id }, { sort: 'stage_order', limit: 200 })
          .catch(() => []));
        const pass = supersessionUpdates({ plans: allPlans, sceneVersion: context.scene?.version || 0 });
        for (const item of pass.updates) {
          await sr.entities.RenderPlan.update(item.id, item.patch).catch(() => null);
        }
        supersession = {
          marked: pass.updates.filter((item) => !item.keep_result).length,
          kept_historical: pass.updates.filter((item) => item.keep_result).length,
          omitted_in_flight: pass.omitted.length,
          unchanged: pass.unchanged,
          updates: pass.updates.map((item) => ({ id: item.id, stage_key: item.stage_key, ...item.patch })),
        };
      }

      if (!admin) {
        return Response.json({
          persisted: persisted.map(publicRenderPlan),
          failed: failures.length,
          blocked: !!blockingQuota || budget.blocked,
        });
      }
      return Response.json({
        contract: RENDERPLAN_CONTRACT_VERSION,
        session_id: session.id,
        sequence_id: sequence.id,
        scene: context.scene
          ? { id: context.scene.id, version: context.scene.version, sync_status: context.scene.sync_status, elements: context.elements.length }
          : null,
        system: context.system
          ? { id: context.system.id, name: context.system.name, version: context.system.version, status: context.system.status }
          : null,
        requested: requested.length,
        compiled: compiled.length,
        failed: failures.length,
        plans: compiled.map((item) => item.plan),
        failures,
        budget,
        quotas,
        blocked: !!blockingQuota || budget.blocked,
        blocked_reason: blockingQuota?.message || (budget.blocked ? 'La selección excede un límite configurado.' : ''),
        persisted: body?.persist ? persisted : [],
        duplicates,
        supersession,
        execution_note: body?.persist
          ? 'Planes guardados. No se envió nada a ningún proveedor: la ejecución real se habilita en la prueba autorizada.'
          : 'Vista previa del plan. No se guardó nada ni se envió nada al proveedor.',
      });
    }

    return Response.json({ error: 'Acción no reconocida' }, { status: 400 });
  } catch (error) {
    const message = admin ? sanitizeMessage(error?.message || error, 500) : 'No se pudo preparar el proceso.';
    return Response.json({ error: message }, { status: 500 });
  }
}

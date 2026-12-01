import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveVisualTarget, signVisualFile, sanitizeMessage } from '../../shared/visualStudioAccess.js';
import {
  loadEngineConfig, submitJob, pollJob, operationRoute,
  OPERATIONS_BY_PROVIDER, OPERATION_LABELS, INTERVENTION_BY_OPERATION,
} from '../../shared/visualEngine/index.js';
import { storePrivateImage, durationMs } from '../../shared/visualEngine/result.js';
import { downloadHeaders, estimateCost } from '../../shared/visualEngine/replicate.js';
import { checkGenerationQuota } from '../../shared/visualEngine/quota.js';
import {
  reserveGeneration, markSent, markCompleted, markFailed, markCancelled,
  markUnknownBilling, quotaSnapshot, loadPeriodByKey,
} from '../../shared/visualEngine/usageBudget.js';
import { validatePlanDocument, RENDERPLAN_CONTRACT_VERSION } from '../../shared/renderEngine/contracts.js';
import { capabilitiesFor } from '../../shared/renderEngine/capabilities.js';
import { evaluatePlanExecution, resolveStageDependencies } from '../../shared/visualEngine/generationPolicy.js';
import { publicRenderExecution } from '../../shared/renderEngine/presentation.js';
import { buildRenderPrompt } from '../../shared/renderEngine/prompt.js';
import { loadApprovedProposalDesign } from '../../shared/visualProposalScope.js';

// BID Construction Engine — ejecutor de RenderPlan.
//
// Acciones:
//   execute → ejecuta UN plan ya compilado (una etapa). Reserva la cuota global,
//             crea o reutiliza el trabajo, envía y liquida.
//   status  → consulta un trabajo asíncrono y, si terminó, guarda el resultado.
//   quota   → cuota global disponible para el panel (solo conteos).
//   jobs    → trabajos anteriores de la sesión, con su vínculo al plan.
//
// Reglas:
//  - Un plan se ejecuta una sola vez: el trabajo queda vinculado en el plan y
//    una segunda solicitud devuelve el mismo trabajo, sin reservar otra unidad.
//  - Un plan desactualizado, de otra versión de escena/sistema o con el
//    enrutamiento cambiado no se envía.
//  - Un plan aprobado que ya tiene imagen no se sobrescribe.
//  - Si el estado remoto es desconocido, NO se reenvía: la unidad queda como
//    potencialmente facturada y el plan queda en error para revisión.
//  - Este archivo no crea variantes ni cotizaciones: solo etapa, plan y trabajo.

const MAX_POLL_ATTEMPTS = 6;
const POLL_SAFE_STATES = ['en_cola', 'procesando'];
const SIMULATION_MODES = ['sync', 'async', 'fail'];

// Imagen mínima para las simulaciones técnicas: se guarda en almacenamiento
// privado y permite validar la vinculación sin llamar a ningún proveedor.
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';

async function uploadSimulatedImage(base44, name = 'simulacion') {
  const binary = Uint8Array.from(atob(TINY_PNG), (char) => char.charCodeAt(0));
  const up = await base44.integrations.Core.UploadPrivateFile({
    file: new File([binary], `${name}.png`, { type: 'image/png' }),
  });
  const uri = up?.file_uri || up?.data?.file_uri || '';
  if (!uri) throw new Error('No se pudo guardar la imagen simulada en almacenamiento privado');
  return uri;
}

function asList(rows) {
  if (Array.isArray(rows)) return rows;
  if (rows && Array.isArray(rows.items)) return rows.items;
  return [];
}

async function refreshSequence(sr, sequenceId) {
  if (!sequenceId) return null;
  const stages = asList(await sr.entities.VisualStage.filter({ stage_sequence_id: sequenceId }).catch(() => []));
  const completed = stages.filter((stage) => stage.status === 'completado').length;
  const failed = stages.some((stage) => stage.status === 'error');
  const sequence = await sr.entities.StageSequence.get(sequenceId).catch(() => null);
  const total = Number(sequence?.stages_total) || stages.length;
  const status = completed >= total && stages.length ? 'completado' : failed ? 'error' : 'en_proceso';
  await sr.entities.StageSequence.update(sequenceId, { stages_completed: completed, status }).catch(() => null);
  return { completed, total, status };
}

// Guarda el resultado: imagen privada → etapa → plan → trabajo → consumo.
async function applyResult({ base44, sr, engine, plan, job, outcome, simulatedImageUri = '' }) {
  const imageUri = simulatedImageUri || await storePrivateImage(
    base44,
    outcome.result_url,
    `render-plan-${plan.stage_id || plan.id}`,
    { headers: job.provider === 'replicate_api' ? downloadHeaders() : {} },
  );

  const cost = outcome.cost || {};
  const gpuSeconds = Number(outcome.gpu_seconds);
  const estimate = estimateCost(gpuSeconds, engine.gpu_price_per_second);
  const duration = durationMs(job.started_at);
  const observedUsd = cost.currency === 'USD' && typeof cost.value === 'number' ? cost.value : undefined;

  const stagePatch = {
    status: 'completado',
    image_uri: imageUri,
    provider: job.provider,
    model: outcome.model || plan.model_id || '',
    model_version: outcome.model_version || plan.model_version || '',
    duration_ms: duration,
    cost_unit: cost.unit || '',
    cost_currency: cost.currency || '',
    cost_estimate_currency: 'USD',
    finished_at: new Date().toISOString(),
    error_message: '',
    stale: false,
    stale_reason: '',
    pending_render: false,
  };
  if (Number.isFinite(gpuSeconds)) stagePatch.gpu_seconds = gpuSeconds;
  if (typeof cost.value === 'number') stagePatch.cost_value = cost.value;
  if (Number.isFinite(estimate)) stagePatch.cost_estimate_value = estimate;
  await sr.entities.VisualStage.update(plan.stage_id, stagePatch);

  const planPatch = {
    execution_status: 'completado',
    remote_state: 'completado',
    result_image_uri: imageUri,
    result_stage_id: plan.stage_id,
    executed_at: new Date().toISOString(),
    last_error: '',
    execution_claim: '',
  };
  const updatedPlan = await sr.entities.RenderPlan.update(plan.id, planPatch);

  const jobPatch = {
    status: 'completado',
    output_uri: imageUri,
    model: outcome.model || plan.model_id || '',
    model_version: outcome.model_version || plan.model_version || '',
    duration_ms: duration,
    cost_unit: cost.unit || '',
    cost_currency: cost.currency || '',
    cost_estimate_currency: 'USD',
    cost_note: cost.note || '',
    finished_at: new Date().toISOString(),
  };
  if (Number.isFinite(gpuSeconds)) jobPatch.gpu_seconds = gpuSeconds;
  if (typeof cost.value === 'number') jobPatch.cost_value = cost.value;
  if (Number.isFinite(estimate)) jobPatch.cost_estimate_value = estimate;
  await sr.entities.AIProcessingJob.update(job.id, jobPatch);

  if (plan.execution_usage_event_id) {
    await markCompleted(sr, plan.execution_usage_event_id, {
      estimatedUsd: Number.isFinite(estimate) ? estimate : undefined,
      observedUsd,
      gpuSeconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
      model: outcome.model || plan.model_id || '',
    }).catch(() => null);
  }

  const sequence = await refreshSequence(sr, plan.stage_sequence_id);
  return { image_uri: imageUri, plan: updatedPlan, sequence };
}

async function releaseReservation(sr, eventId, reason) {
  if (!eventId) return;
  // Nunca llegó al proveedor: la unidad se libera.
  await markCancelled(sr, eventId, { reason, remoteStateKnown: true }).catch(() => null);
}

// Contexto de dependencias del plan: etapas reales de la secuencia, planes,
// sistema y plantillas que declaran qué debe estar terminado antes.
async function loadDependencyContext(sr, plan) {
  const asRows = (rows) => (Array.isArray(rows) ? rows : (rows?.items || []));
  const stages = asRows(await sr.entities.VisualStage
    .filter({ stage_sequence_id: plan.stage_sequence_id }, { sort: 'stage_order', limit: 100 })
    .catch(() => []));
  const plans = asRows(await sr.entities.RenderPlan
    .filter({ stage_sequence_id: plan.stage_sequence_id }, { limit: 200 })
    .catch(() => []));
  const sequence = await sr.entities.StageSequence.get(plan.stage_sequence_id).catch(() => null);
  const system = sequence?.system_id
    ? await sr.entities.ConstructionSystem.get(sequence.system_id).catch(() => null)
    : null;
  const templates = system
    ? asRows(await sr.entities.ConstructionStageTemplate
      .filter({ system_id: system.id, active: true }, { limit: 100 }).catch(() => []))
    : asRows(await sr.entities.ConstructionStageTemplate
      .filter({ system_key: sequence?.system_key || '', active: true }, { limit: 100 }).catch(() => []));
  return {
    sequence,
    stages,
    plans,
    system,
    templates,
    stage: stages.find((row) => row.id === plan.stage_id) || null,
  };
}

// Revalidación de último momento: relee el plan y su escena justo antes de
// llamar al proveedor. Repite la verificación inicial cuando ya hay reclamo,
// trabajo y cuota reservada, para que una carrera no envíe la instrucción de
// una escena que ya cambió ni de un plan sustituido.
async function revalidateBeforeSend(sr, plan, jobId) {
  const current = await sr.entities.RenderPlan.get(plan.id).catch(() => null);
  if (!current) {
    return { ok: false, stale: true, code: 'plan_inexistente', error: 'El plan ya no existe.', detail: '' };
  }
  if (String(current.execution_job_id || '') !== String(jobId)) {
    return {
      ok: false,
      stale: false,
      code: 'ejecucion_en_curso',
      error: 'Otra solicitud tomó el plan.',
      detail: 'No se envió nada al proveedor y la unidad reservada se liberó.',
    };
  }
  if (current.execution_status === 'desactualizado' || current.superseded_by_id) {
    return {
      ok: false,
      stale: true,
      code: 'plan_desactualizado',
      error: 'El plan quedó desactualizado antes del envío.',
      detail: current.stale_reason || 'Una revisión posterior de la misma etapa lo sustituye.',
    };
  }
  if (current.scene_id) {
    const scene = await sr.entities.VisualScene.get(current.scene_id).catch(() => null);
    if (!scene) {
      return { ok: false, stale: true, code: 'escena_inexistente', error: 'La escena del plan ya no existe.', detail: '' };
    }
    if (Number(scene.version) !== Number(current.scene_version)) {
      return {
        ok: false,
        stale: true,
        code: 'plan_desactualizado',
        error: 'La escena cambió justo antes del envío.',
        detail: `El plan usa la versión ${current.scene_version} y la escena está en la ${scene.version}. Compila una nueva revisión.`,
      };
    }
  }

  // Dependencias: se releen las etapas reales justo antes de enviar.
  const context = await loadDependencyContext(sr, current);
  const dependencies = resolveStageDependencies({
    stage: context.stage,
    stages: context.stages,
    templates: context.templates,
    plans: context.plans,
  });
  if (dependencies.pending.length) {
    return {
      ok: false,
      stale: false,
      code: 'dependencia_pendiente',
      error: 'Faltan etapas previas obligatorias antes del envío.',
      detail: `Antes hay que terminar: ${dependencies.pending.map((row) => row.stage_key).join(', ')}.`,
    };
  }

  return { ok: true };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'execute');
    const dataEnv = String(req.headers.get('X-Data-Env') || '').toLowerCase();
    const environment = dataEnv === 'dev'
      ? { code: 'test', label: 'TEST', verified: true }
      : dataEnv === 'prod'
        ? { code: 'production', label: 'PRODUCCIÓN', verified: true }
        : { code: 'unknown', label: 'Entorno no verificado', verified: false };

    if (action === 'environment') return Response.json({ environment });
    if (user.role !== 'admin' && !['execute', 'status'].includes(action)) {
      return Response.json({ error: 'Herramienta reservada para administración' }, { status: 403 });
    }

    const response = await executeRenderPlan(base44, user, body, action, environment);
    if (user.role === 'admin') return response;
    const payload = await response.json();
    const retryAfter = response.headers.get('Retry-After');
    return Response.json(publicRenderExecution(payload), {
      status: response.status,
      headers: retryAfter ? { 'Retry-After': retryAfter } : undefined,
    });
  } catch {
    return Response.json({ error: 'No se pudo consultar la generación.' }, { status: 500 });
  }
}

async function executeRenderPlan(base44, user, body, action, environment) {
  // Estado del reclamo en curso: si algo falla a mitad de la ejecución (por
  // ejemplo, un límite de consultas) el plan se libera en lugar de quedar
  // colgado en "en cola" sin trabajo, imposible de reanudar.
  let claimState: any = null;
  try {
    const sr = base44.asServiceRole;

    // Simulación técnica (sin proveedor ni créditos): solo administradores.
    const simulate = SIMULATION_MODES.includes(String(body?.simulate || '')) ? String(body.simulate) : '';
    if (body?.simulate && !simulate) {
      return Response.json({ error: 'Modo de simulación no válido' }, { status: 400 });
    }
    if (simulate && user.role !== 'admin') {
      return Response.json({ error: 'La simulación está reservada al administrador' }, { status: 403 });
    }

    if (action === 'quota') {
      // Consultar la cuota NO crea el periodo: si no existe, se informa así.
      const quota = await quotaSnapshot(sr, { create: false });
      return Response.json({ quota, environment });
    }

    const planId = String(body?.plan_id || '');
    if (!planId) return Response.json({ error: 'Falta el plan' }, { status: 400 });

    const plan = await sr.entities.RenderPlan
      .get(planId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!plan) return Response.json({ error: 'Plan no encontrado' }, { status: 404 });

    // El acceso se resuelve por la sesión del plan, nunca por un id enviado.
    const target = await resolveVisualTarget(base44, user, plan.visual_session_id, { write: true });
    if (target.error) return Response.json({ error: target.error }, { status: target.status });

    const engine = await loadEngineConfig(base44);

    // ── status: consulta de un trabajo en curso ────────────────────────────
    if (action === 'status') {
      const job = plan.execution_job_id
        ? await sr.entities.AIProcessingJob.get(plan.execution_job_id).catch(() => null)
        : null;
      if (plan.execution_status === 'completado' || job?.status === 'completado') {
        return Response.json(plan.result_image_uri
          ? { plan, status: 'completado', job, image_uri: plan.result_image_uri }
          : { plan, status: 'error', job, error: 'La imagen del trabajo terminado requiere revisión.' });
      }
      if (!job) {
        return Response.json({ plan, status: plan.execution_status, job: null });
      }
      if (!POLL_SAFE_STATES.includes(job.status)) {
        return Response.json({ plan, status: job.status, job });
      }

      // Trabajo simulado: no se consulta al proveedor.
      if (job.engine_meta?.simulated) {
        const imageUri = await uploadSimulatedImage(base44, `plan-${plan.id}`);
        const applied = await applyResult({
          base44,
          sr,
          engine,
          plan,
          job,
          outcome: { status: 'completed', result_url: '', model: plan.model_id, cost: { note: 'Simulación técnica: sin ejecución real ni cargo.' }, gpu_seconds: 0 },
          simulatedImageUri: imageUri,
        });
        return Response.json({
          plan: applied.plan,
          status: 'completado',
          image_uri: applied.image_uri,
          sequence: applied.sequence,
          quota: await quotaSnapshot(sr),
          simulated: true,
        });
      }

      const outcome = await pollJob({ config: engine, job });

      if (outcome.transient) {
        const attempts = (Number(job.attempts) || 1) + 1;
        if (attempts > MAX_POLL_ATTEMPTS) {
          const message = 'No se pudo confirmar el estado del trabajo con el proveedor. No se reenviará automáticamente.';
          await sr.entities.AIProcessingJob.update(job.id, {
            status: 'error', error_message: message, attempts, finished_at: new Date().toISOString(),
          }).catch(() => null);
          if (plan.execution_usage_event_id) {
            await markUnknownBilling(sr, plan.execution_usage_event_id, { message }).catch(() => null);
          }
          const updated = await sr.entities.RenderPlan.update(plan.id, {
            execution_status: 'error', remote_state: 'desconocido', last_error: message, execution_claim: '',
          }).catch(() => plan);
          return Response.json({ plan: updated, status: 'error', error: message });
        }
        await sr.entities.AIProcessingJob.update(job.id, { attempts }).catch(() => null);
        return Response.json({ plan, status: 'procesando', job });
      }

      if (outcome.status === 'failed') {
        const message = sanitizeMessage(outcome.error || 'El motor reportó un fallo', 900);
        await sr.entities.AIProcessingJob.update(job.id, {
          status: 'error', error_message: message, finished_at: new Date().toISOString(),
        }).catch(() => null);
        if (plan.execution_usage_event_id) {
          await markFailed(sr, plan.execution_usage_event_id, { message, billable: true }).catch(() => null);
        }
        const updated = await sr.entities.RenderPlan.update(plan.id, {
          execution_status: 'error', remote_state: 'fallido', last_error: message, execution_claim: '',
        }).catch(() => plan);
        await refreshSequence(sr, plan.stage_sequence_id);
        return Response.json({ plan: updated, status: 'error', error: message });
      }

      if (outcome.status === 'cancelled') {
        await sr.entities.AIProcessingJob.update(job.id, {
          status: 'cancelado', finished_at: new Date().toISOString(),
        }).catch(() => null);
        if (plan.execution_usage_event_id) {
          await markCancelled(sr, plan.execution_usage_event_id, {
            reason: 'cancelado_por_el_proveedor', remoteStateKnown: false,
          }).catch(() => null);
        }
        const updated = await sr.entities.RenderPlan.update(plan.id, {
          execution_status: 'cancelado', remote_state: 'desconocido', execution_claim: '',
        }).catch(() => plan);
        return Response.json({ plan: updated, status: 'cancelado' });
      }

      if (outcome.status !== 'completed') {
        return Response.json({ plan, status: 'procesando', job });
      }

      const applied = await applyResult({ base44, sr, engine, plan, job, outcome });
      return Response.json({
        plan: applied.plan,
        status: 'completado',
        image_uri: applied.image_uri,
        sequence: applied.sequence,
        quota: await quotaSnapshot(sr),
      });
    }

    if (action === 'jobs') {
      const rows = asList(await sr.entities.AIProcessingJob
        .filter({ visual_session_id: plan.visual_session_id }, { sort: '-created_date', limit: 20 })
        .catch(() => []));
      return Response.json({
        jobs: rows.map((job) => ({
          id: job.id,
          status: job.status,
          provider: job.provider,
          operation: job.operation,
          render_plan_id: job.engine_meta?.render_plan_id || '',
          stage_id: job.engine_meta?.stage_id || '',
          created_date: job.created_date,
          finished_at: job.finished_at || '',
          error_message: job.error_message || '',
          cost_value: typeof job.cost_value === 'number' ? job.cost_value : null,
          cost_currency: job.cost_currency || '',
          cost_estimate_value: typeof job.cost_estimate_value === 'number' ? job.cost_estimate_value : null,
        })),
      });
    }

    if (action !== 'execute') {
      return Response.json({ error: 'Acción no reconocida' }, { status: 400 });
    }

    // ── execute ────────────────────────────────────────────────────────────
    // 1. Idempotencia: si ya hay un trabajo vivo o terminado, no se reserva otra unidad.
    if (plan.execution_job_id) {
      const existing = await sr.entities.AIProcessingJob.get(plan.execution_job_id).catch(() => null);
      if (existing && POLL_SAFE_STATES.includes(existing.status)) {
        return Response.json({
          plan, job: existing, job_id: existing.id, status: existing.status, reused: true,
          note: 'Este plan ya tiene un trabajo en curso: se reutiliza, no se reservó otra unidad.',
        });
      }
      if (existing && existing.status === 'completado') {
        return Response.json({
          error: 'Este plan ya se ejecutó y conserva su imagen.',
          code: 'plan_ya_ejecutado',
          detail: plan.approval_status === 'aprobada'
            ? 'El plan está aprobado: su imagen no se sobrescribe. Si la escena cambió, genera una nueva revisión pendiente.'
            : 'Para generar otra imagen, compila una nueva revisión del plan.',
          plan,
        }, { status: 409 });
      }
      if (existing && existing.status === 'error' && plan.remote_state === 'desconocido') {
        return Response.json({
          error: 'El estado del trabajo anterior es desconocido: no se reenvía automáticamente.',
          code: 'estado_remoto_desconocido',
          detail: 'Revisa el trabajo en el proveedor antes de volver a ejecutar. La unidad quedó como potencialmente facturada.',
          plan,
        }, { status: 409 });
      }
    }

    if (plan.approval_status === 'aprobada' && plan.result_image_uri) {
      return Response.json({
        error: 'Un plan aprobado no se sobrescribe.',
        code: 'plan_aprobado',
        detail: 'La aprobación anterior permanece como registro histórico. Si la escena cambió, compila una nueva revisión.',
        plan,
      }, { status: 409 });
    }

    // 2. Integridad y vigencia.
    if (plan.execution_status === 'desactualizado') {
      return Response.json({
        error: 'El plan está desactualizado.',
        code: 'plan_desactualizado',
        detail: plan.stale_reason || 'Revisa la escena y compila un plan nuevo.',
      }, { status: 409 });
    }
    if (plan.schema_version !== RENDERPLAN_CONTRACT_VERSION) {
      return Response.json({
        error: 'El plan no usa el contrato vigente.',
        code: 'contrato_incompatible',
        detail: `Se esperaba ${RENDERPLAN_CONTRACT_VERSION}.`,
      }, { status: 409 });
    }
    const integrity = validatePlanDocument(plan);
    if (!integrity.ok) {
      return Response.json({
        error: 'El plan no es íntegro: no se envía al motor.',
        code: 'plan_incompleto',
        detail: integrity.errors.map((issue) => issue.message).join(' · ').slice(0, 600),
        errors: integrity.errors,
      }, { status: 409 });
    }

    const stage = await sr.entities.VisualStage.get(plan.stage_id).catch(() => null);
    if (!stage) {
      return Response.json({ error: 'La etapa del plan ya no existe.', code: 'etapa_inexistente' }, { status: 409 });
    }
    if (stage.stage_sequence_id !== plan.stage_sequence_id) {
      return Response.json({ error: 'La etapa no pertenece a la secuencia del plan.', code: 'etapa_ajena' }, { status: 409 });
    }
    const sequence = await sr.entities.StageSequence.get(plan.stage_sequence_id).catch(() => null);
    if (!sequence) {
      return Response.json({ error: 'La secuencia del plan ya no existe.', code: 'secuencia_inexistente' }, { status: 409 });
    }
    if (sequence.is_deleted || sequence.visual_session_id !== plan.visual_session_id
      || (sequence.source_image_id && sequence.source_image_id !== plan.source_image_id)) {
      return Response.json({ error: 'La secuencia no corresponde a la sesión y fotografía del plan.' }, { status: 409 });
    }

    let approvedDesign = null;
    if (sequence.visual_variant_id) {
      const variant = await sr.entities.VisualVariant.get(sequence.visual_variant_id).catch(() => null);
      if (!variant || variant.visual_session_id !== plan.visual_session_id
        || (variant.source_image_id && variant.source_image_id !== plan.source_image_id)) {
        return Response.json({ error: 'La propuesta no corresponde a la fotografía del plan.' }, { status: 409 });
      }
      try {
        approvedDesign = await loadApprovedProposalDesign(sr, variant);
      } catch (error) {
        return Response.json({ error: sanitizeMessage(error?.message || error, 200) }, { status: 409 });
      }
      if (approvedDesign && (plan.reference_images || []).some((ref) => (
        (ref.kind === 'variant' && (ref.id !== variant.id || ref.reference !== variant.image_uri))
        || (ref.kind === 'variant_publica' && (ref.id !== variant.id || ref.reference !== variant.image_url))
      ))) {
        return Response.json({ error: 'La referencia de diseño del plan ya no coincide con la propuesta aprobada.' }, { status: 409 });
      }
    }
    if (approvedDesign) {
      const { scope, maskUri } = approvedDesign;
      const source = await sr.entities.SourceImage.get(plan.source_image_id).catch(() => null);
      if (!source || source.is_deleted || source.is_original === false || source.visual_session_id !== plan.visual_session_id
        || plan.source_image_reference !== (source.file_uri || source.file_url)
        || scope.source_image_id !== source.id || plan.binary_mask_reference !== maskUri
        || plan.binary_mask_size?.width !== scope.mask_size.width || plan.binary_mask_size?.height !== scope.mask_size.height
        || (Number(source.width) > 0 && Number(source.width) !== scope.mask_size.width)
        || (Number(source.height) > 0 && Number(source.height) !== scope.mask_size.height)) {
        return Response.json({ error: 'La fotografía y la máscara del plan deben corresponder a la propuesta aprobada.', code: 'alcance_no_coincide' }, { status: 409 });
      }
    }

    const scene = plan.scene_id
      ? await sr.entities.VisualScene.get(plan.scene_id).catch(() => null)
      : null;
    if (!scene) {
      return Response.json({ error: 'La escena del plan ya no existe.', code: 'escena_inexistente' }, { status: 409 });
    }
    const currentSceneVersion = Number(scene.version) || 0;
    const compiledSceneVersion = Number(plan.scene_version) || 0;
    // Sin versión en el plan o en la escena no se puede confirmar la vigencia:
    // el plan queda indeterminado, se conserva intacto y no se ejecuta. No se le
    // inventa una versión a un registro histórico.
    if (!currentSceneVersion || !compiledSceneVersion) {
      return Response.json({
        error: 'El plan no registra la versión de escena con la que se compiló.',
        code: 'plan_indeterminado',
        detail: 'Se conserva para revisión y no se ejecuta. Compila una revisión para generarlo.',
      }, { status: 409 });
    }
    if (currentSceneVersion !== compiledSceneVersion) {
      await sr.entities.RenderPlan.update(plan.id, {
        execution_status: 'desactualizado',
        stale_reason: `La escena cambió a la versión ${currentSceneVersion} después de compilar el plan.`,
      }).catch(() => null);
      return Response.json({
        error: 'La escena cambió después de compilar el plan.',
        code: 'plan_desactualizado',
        detail: `El plan usa la versión ${compiledSceneVersion} y la escena está en la ${currentSceneVersion}. Compila una nueva revisión.`,
      }, { status: 409 });
    }
    if (plan.construction_system_id) {
      const system = await sr.entities.ConstructionSystem.get(plan.construction_system_id).catch(() => null);
      if (!system || Number(system.version) !== Number(plan.construction_system_version)) {
        return Response.json({
          error: 'La versión del sistema constructivo cambió.',
          code: 'sistema_cambiado',
          detail: 'Compila una nueva revisión con la versión vigente del sistema.',
        }, { status: 409 });
      }
    }

    // 2.5 Dependencias: una etapa no se ejecuta si sus etapas previas
    // obligatorias no están realmente terminadas. Se comprueba antes de
    // reservar cuota y se repite justo antes del envío.
    const dependencyContext = await loadDependencyContext(sr, plan);
    const policyVerdict = evaluatePlanExecution({
      plan,
      plans: dependencyContext.plans,
      stage: dependencyContext.stage || stage,
      stages: dependencyContext.stages,
      templates: dependencyContext.templates,
      scene,
      system: dependencyContext.system,
      access: { canGenerate: true },
    });
    if (!policyVerdict.ok) {
      return Response.json({
        error: policyVerdict.error,
        code: policyVerdict.code,
        detail: policyVerdict.detail,
        dependencies: policyVerdict.dependencies,
      }, { status: 409 });
    }

    // 3. Operación y capacidades del proveedor.
    if (!engine.enabled) {
      return Response.json({ error: 'El motor de IA visual está desactivado en Configuración.' }, { status: 503 });
    }
    const route = operationRoute(engine, plan.operation);
    if (route.provider !== plan.provider_id) {
      return Response.json({
        error: 'El enrutamiento del motor cambió desde que se compiló el plan.',
        code: 'enrutamiento_cambiado',
        detail: `El plan apunta a ${plan.provider_id} y la operación "${OPERATION_LABELS[plan.operation] || plan.operation}" ahora usa ${route.provider}. Compila un plan nuevo.`,
      }, { status: 409 });
    }
    if (!route.supported) {
      return Response.json({
        error: 'Esta operación no está habilitada en el motor asignado.',
        detail: `${OPERATION_LABELS[plan.operation] || plan.operation} usa ${route.provider}, que solo ejecuta: ${(OPERATIONS_BY_PROVIDER[route.provider] || []).map((key) => OPERATION_LABELS[key] || key).join(', ')}.`,
        code: 'operacion_no_soportada',
      }, { status: 400 });
    }
    if (!route.configured) {
      const detail = route.provider === 'replicate_api'
        ? 'Falta el secreto REPLICATE_API_TOKEN.'
        : 'Faltan los secretos COMFYUI_BASE_URL y COMFYUI_API_KEY.';
      return Response.json({ error: 'El motor asignado no está configurado.', detail, code: 'motor_no_configurado' }, { status: 503 });
    }
    const registry = capabilitiesFor(plan.provider_id);
    if (!registry || !registry.operations.includes(plan.operation)) {
      return Response.json({
        error: 'El proveedor del plan no declara esa operación.',
        code: 'capacidad_no_declarada',
        detail: registry ? `${registry.label} ejecuta: ${registry.operations.join(', ')}.` : 'Proveedor desconocido.',
      }, { status: 400 });
    }

    // 4. Cuota por usuario (control secundario) antes de tocar la global.
    const userQuota = await checkGenerationQuota({ sr, user, config: engine, provider: route.provider });
    if (!userQuota.allowed) {
      return Response.json({ error: userQuota.message, code: userQuota.code, usage: userQuota.usage }, { status: 429 });
    }

    // Prepara los archivos antes de adquirir el reclamo o reservar una unidad.
    const sourceReference = String(plan.source_image_reference || '');
    const imageUrl = /^https?:\/\//i.test(sourceReference)
      ? sourceReference
      : await signVisualFile(base44, sourceReference, 900);
    if (!imageUrl) {
      return Response.json({ error: 'No se pudo preparar la fotografía base del plan.' }, { status: 400 });
    }
    const maskUrl = await signVisualFile(base44, plan.binary_mask_reference, 900);
    if (!maskUrl) {
      return Response.json({ error: 'No se pudo preparar la máscara del plan.', code: 'mascara_no_disponible' }, { status: 400 });
    }

    // 4b. Reclamo huérfano: el plan se tomó pero nunca se creó el trabajo (la
    // ejecución se interrumpió antes de enviar). Nada llegó al proveedor, así
    // que se libera para poder reanudar sin reservar dos veces.
    if (!plan.execution_job_id && plan.execution_status === 'en_cola') {
      await sr.entities.RenderPlan.update(plan.id, {
        execution_status: 'planificado',
        remote_state: 'sin_enviar',
        execution_claim: '',
      }).catch(() => null);
    }

    // 5. Reclamo contra doble clic y solicitudes simultáneas.
    const claim = crypto.randomUUID();
    const attempts = Number(plan.execution_attempts) || 0;
    await sr.entities.RenderPlan.update(plan.id, {
      execution_status: 'en_cola',
      execution_claim: claim,
      execution_attempts: attempts + 1,
      executed_at: new Date().toISOString(),
      last_error: '',
    });
    const claimed = await sr.entities.RenderPlan.get(plan.id);
    if (claimed.execution_claim !== claim) {
      return Response.json({
        error: 'Otra solicitud está ejecutando este plan.',
        code: 'ejecucion_en_curso',
        detail: 'No se reservó otra unidad. Espera a que termine esa ejecución.',
      }, { status: 409 });
    }

    claimState = {
      plan_id: plan.id,
      stage_id: plan.stage_id || '',
      job_id: '',
      usage_event_id: '',
      sent: false,
    };

    // 6. Reserva de la cuota global: una unidad por generación enviada.
    // En simulación se puede usar un periodo de prueba para no tocar el real.
    let simulationPeriod = null;
    if (simulate && body?.test_period_key) {
      simulationPeriod = await loadPeriodByKey(sr, String(body.test_period_key));
      if (!simulationPeriod?.is_test) {
        return Response.json({ error: 'El periodo de simulación no existe' }, { status: 404 });
      }
    }

    const reservation = await reserveGeneration({
      sr,
      user,
      provider: route.provider,
      operation: plan.operation,
      kind: 'render_plan',
      model: plan.model_id || '',
      period: simulationPeriod,
      isTest: !!simulate,
      refs: {
        visual_project_id: plan.visual_project_id || '',
        visual_session_id: plan.visual_session_id || '',
        stage_sequence_id: plan.stage_sequence_id || '',
        visual_stage_id: plan.stage_id || '',
        render_plan_id: plan.id,
      },
    });
    if (!reservation.allowed) {
      await sr.entities.RenderPlan.update(plan.id, {
        execution_status: 'planificado',
        execution_claim: '',
        last_error: reservation.message || 'Sin cuota disponible.',
      }).catch(() => null);
      return Response.json(
        { error: reservation.message, code: reservation.code, usage: reservation.usage },
        { status: 429 },
      );
    }
    const usageEventId = reservation.event?.id || '';
    if (claimState) claimState.usage_event_id = usageEventId;
    await sr.entities.RenderPlan.update(plan.id, { execution_usage_event_id: usageEventId }).catch(() => null);

    let designReferenceUrl = '';
    let designReferenceNote = '';
    if (route.provider === 'base44_native' && plan.stage_state?.furniture_phase) {
      const previous = dependencyContext.stages.find((row) =>
        Number(row.stage_order) === Number(plan.stage_order) - 1
        && row.status === 'completado' && !row.stale && (row.image_uri || row.image_url));
      if (previous) {
        designReferenceUrl = previous.image_uri
          ? await signVisualFile(base44, previous.image_uri, 900)
          : /^https?:\/\//i.test(previous.image_url) ? previous.image_url : '';
        if (designReferenceUrl) designReferenceNote = 'La segunda imagen muestra la fase anterior del mismo mueble. Conserva la forma que ya se construyó.';
      }
      if (!designReferenceUrl) {
        const variantRef = plan.reference_images?.find((item) => ['variant', 'variant_publica'].includes(item.kind));
        if (variantRef?.reference) {
          designReferenceUrl = variantRef.kind === 'variant'
            ? await signVisualFile(base44, variantRef.reference, 900)
            : /^https?:\/\//i.test(variantRef.reference) ? variantRef.reference : '';
          if (designReferenceUrl) designReferenceNote = 'La segunda imagen es la propuesta aprobada. Toma de ella la forma del mueble. Representa únicamente los componentes de la fase actual.';
        }
      }
    }

    // Usa el alcance guardado para aplicar el prompt vigente a planes estructurados ya compilados.
    const prompt = [approvedDesign ? buildRenderPrompt(plan).text : plan.prompt_text, designReferenceNote]
      .filter(Boolean).join('\n\n');

    // 8. Trabajo vinculado al plan (clave idempotente = plan + trabajo único).
    const startedAt = new Date().toISOString();
    const engineMeta = {
      visual_project_id: plan.visual_project_id || '',
      variant_label: `Etapa ${plan.stage_order || ''}`.trim(),
      source_image_id: plan.source_image_id || '',
      source_image_uri: plan.source_image_reference || '',
      intervention_type: INTERVENTION_BY_OPERATION[plan.operation] || 'remodelacion',
      instructions: plan.visual_constraints?.instructions || '',
      materials: plan.material_configuration || [],
      preserve_items: plan.visual_constraints?.preserve_items || [],
      measurements: plan.visual_constraints?.measurements || {},
      operation: plan.operation,
      engine_provider: route.provider,
      render_plan_id: plan.id,
      render_plan_ref: plan.render_plan_id,
      stage_id: plan.stage_id,
      stage_order: plan.stage_order || 0,
      usage_event_id: usageEventId,
      simulated: !!simulate,
      simulated_mode: simulate || '',
    };

    const job = await sr.entities.AIProcessingJob.create({
      visual_session_id: plan.visual_session_id,
      client_email: plan.client_email || '',
      status: 'procesando',
      provider: route.provider,
      model: plan.model_id || '',
      model_version: plan.model_version || '',
      operation: plan.operation,
      prompt,
      input_image_url: plan.source_image_reference || '',
      mask_url: plan.binary_mask_reference || '',
      attempts: 1,
      started_at: startedAt,
      engine_meta: engineMeta,
      created_by_name: user.full_name || user.email || '',
    });

    if (claimState) claimState.job_id = job.id;

    await sr.entities.RenderPlan.update(plan.id, {
      execution_job_id: job.id,
      execution_status: 'ejecutando',
      remote_state: 'enviado',
    }).catch(() => null);

    // Segunda verificación, ahora sobre el trabajo: si otra solicitud escribió
    // después, esta pierde y no envía nada. Sin operaciones atómicas la ventana
    // se reduce a la escritura y relectura inmediatas; no desaparece.
    const owner = await sr.entities.RenderPlan.get(plan.id);
    if (owner.execution_job_id !== job.id) {
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'cancelado',
        error_message: 'Ejecución duplicada: otra solicitud tomó el plan.',
        finished_at: new Date().toISOString(),
      }).catch(() => null);
      await releaseReservation(sr, usageEventId, 'ejecucion_duplicada');
      return Response.json({
        error: 'Otra solicitud está ejecutando este plan.',
        code: 'ejecucion_en_curso',
        detail: 'No se envió nada al proveedor y la unidad reservada se liberó.',
      }, { status: 409 });
    }

    // 8.5 Revalidación inmediata antes del envío externo. Entre la verificación
    // inicial y este punto otra solicitud pudo cambiar la escena o invalidar el
    // plan: si dejó de ser vigente no se envía nada y la unidad se libera.
    const guard = await revalidateBeforeSend(sr, plan, job.id);
    if (!guard.ok) {
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'cancelado',
        error_message: guard.detail || guard.error,
        finished_at: new Date().toISOString(),
      }).catch(() => null);
      await releaseReservation(sr, usageEventId, 'plan_dejo_de_ser_vigente');
      await sr.entities.RenderPlan.update(plan.id, {
        execution_status: guard.stale ? 'desactualizado' : 'planificado',
        remote_state: 'sin_enviar',
        last_error: guard.detail || guard.error,
        execution_claim: '',
        ...(guard.stale ? { stale_reason: guard.detail || guard.error } : {}),
      }).catch(() => null);
      return Response.json({ error: guard.error, code: guard.code, detail: guard.detail }, { status: 409 });
    }

    await sr.entities.VisualStage.update(plan.stage_id, {
      status: 'generando',
      provider: route.provider,
      model: plan.model_id || '',
      model_version: plan.model_version || '',
      prompt,
      started_at: startedAt,
      error_message: '',
    }).catch(() => null);

    // 9. Envío al proveedor. En simulación técnica no se llama a nadie.
    let outcome;
    if (simulate === 'fail') {
      outcome = { status: 'failed', error: 'Fallo simulado del proveedor: no se envió nada ni se generó cargo.' };
    } else if (simulate === 'async') {
      outcome = { status: 'processing', provider_job_id: `sim_${Date.now()}`, model: plan.model_id || '' };
    } else if (simulate === 'sync') {
      outcome = {
        status: 'completed',
        result_url: '',
        simulated_image_uri: await uploadSimulatedImage(base44, `plan-${plan.id}`),
        model: plan.model_id || '',
        gpu_seconds: 0,
        cost: { note: 'Simulación técnica: sin ejecución real ni cargo.' },
      };
    } else {
      // A partir de aquí el proveedor puede facturar: si algo falla, el estado
      // remoto queda desconocido y no se reenvía solo.
      if (claimState) claimState.sent = true;
      outcome = await submitJob({
        base44,
        config: engine,
        provider: route.provider,
        request: {
          prompt,
          imageUrl,
          designReferenceUrl,
          maskUrl,
          operation: plan.operation,
          model: plan.model_id || '',
          modelVersion: plan.model_version || '',
          maskPolarity: plan.generation_parameters?.mask_polarity || engine.mask_polarity || 'white_is_hole',
          projectId: plan.visual_project_id || '',
          sessionId: plan.visual_session_id || '',
        },
      });
    }

    if (outcome.status === 'failed') {
      const message = sanitizeMessage(outcome.error || 'El motor no pudo completar el trabajo', 900);
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'error',
        error_message: message,
        duration_ms: durationMs(startedAt),
        finished_at: new Date().toISOString(),
      }).catch(() => null);
      await sr.entities.VisualStage.update(plan.stage_id, {
        status: 'error', error_message: message, finished_at: new Date().toISOString(),
      }).catch(() => null);
      await sr.entities.RenderPlan.update(plan.id, {
        execution_status: 'error', remote_state: 'fallido', last_error: message, execution_claim: '',
      }).catch(() => null);
      await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
      await refreshSequence(sr, plan.stage_sequence_id);
      return Response.json(
        { error: 'No se pudo generar la etapa', detail: message, code: 'proveedor_error', plan_id: plan.id, job_id: job.id },
        { status: 502 },
      );
    }

    if (outcome.status === 'processing') {
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'procesando',
        provider_job_id: outcome.provider_job_id || '',
        model: outcome.model || plan.model_id || '',
        model_version: outcome.model_version || plan.model_version || '',
        duration_ms: durationMs(startedAt),
        engine_meta: { ...engineMeta, provider_meta: outcome.meta || {} },
      }).catch(() => null);
      await markSent(sr, usageEventId, {
        providerJobId: outcome.provider_job_id || '',
        model: outcome.model || plan.model_id || '',
      }).catch(() => null);
      return Response.json({
        status: 'procesando',
        plan_id: plan.id,
        job_id: job.id,
        provider: route.provider,
        quota: await quotaSnapshot(sr),
      });
    }

    // 10. Motor síncrono: ya hay resultado.
    const applied = await applyResult({
      base44,
      sr,
      engine,
      plan: { ...plan, execution_usage_event_id: usageEventId },
      job,
      outcome,
      simulatedImageUri: outcome.simulated_image_uri || '',
    });

    return Response.json({
      status: 'completado',
      plan: applied.plan,
      plan_id: plan.id,
      job_id: job.id,
      image_uri: applied.image_uri,
      sequence: applied.sequence,
      provider: route.provider,
      quota: await quotaSnapshot(sr),
    });
  } catch (error) {
    const message = sanitizeMessage(error?.message || error, 500);

    // Un fallo a mitad de la ejecución nunca deja el plan colgado: si no llegó
    // al proveedor se libera el reclamo y la unidad reservada; si pudo llegar,
    // la unidad queda como potencialmente facturada y no se reenvía sola.
    if (claimState) {
      const sr = base44.asServiceRole;

      if (claimState.job_id) {
        await sr.entities.AIProcessingJob.update(claimState.job_id, {
          status: claimState.sent ? 'error' : 'cancelado',
          error_message: message,
          finished_at: new Date().toISOString(),
        }).catch(() => null);
      }

      if (claimState.sent) {
        if (claimState.usage_event_id) {
          await markUnknownBilling(sr, claimState.usage_event_id, { message }).catch(() => null);
        }
        await sr.entities.RenderPlan.update(claimState.plan_id, {
          execution_status: 'error',
          remote_state: 'desconocido',
          last_error: message,
          execution_claim: '',
        }).catch(() => null);
      } else {
        if (claimState.usage_event_id) {
          await markCancelled(sr, claimState.usage_event_id, {
            reason: 'fallo_antes_de_enviar',
            remoteStateKnown: true,
          }).catch(() => null);
        }
        await sr.entities.RenderPlan.update(claimState.plan_id, {
          execution_status: 'planificado',
          remote_state: 'sin_enviar',
          last_error: message,
          execution_claim: '',
        }).catch(() => null);
        if (claimState.stage_id) {
          await sr.entities.VisualStage.update(claimState.stage_id, {
            status: 'pendiente',
            error_message: '',
          }).catch(() => null);
        }
      }
    }

    return Response.json({
      error: message,
      code: claimState?.sent ? 'estado_remoto_desconocido' : 'error_interno',
    }, { status: 500 });
  }
}

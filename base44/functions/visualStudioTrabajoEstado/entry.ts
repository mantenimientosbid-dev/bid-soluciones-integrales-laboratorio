import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  loadAccessProfile, canAccessVisual, sanitizeMessage,
} from '../../shared/visualStudioAccess.js';
import { loadEngineConfig, pollJob, cancelJob } from '../../shared/visualEngine/index.js';
import { storePrivateImage, variantPayloadFromJob, durationMs } from '../../shared/visualEngine/result.js';
import {
  markSent, markCompleted, markFailed, markCancelled, markUnknownBilling,
} from '../../shared/visualEngine/usageBudget.js';
import { downloadHeaders, estimateCost } from '../../shared/visualEngine/replicate.js';

// Consultas fallidas del proveedor antes de dar el trabajo por perdido.
const MAX_POLL_ATTEMPTS = 6;

// Consulta y cierre de un trabajo asíncrono del motor externo.
//   action = "status" (por defecto) → consulta el proveedor y, si terminó,
//            guarda el render en almacenamiento privado y crea la variante.
//   action = "cancel" → pide la cancelación al proveedor y marca el trabajo.
// No genera nada nuevo: solo cierra trabajos ya enviados.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { job_id, action } = body;
    if (!job_id) return Response.json({ error: 'job_id es obligatorio' }, { status: 400 });

    const sr = base44.asServiceRole;
    const job = await sr.entities.AIProcessingJob.get(job_id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!job) return Response.json({ error: 'Trabajo no encontrado' }, { status: 404 });

    // Evento de cuota global asociado al trabajo (se guarda al reservar).
    const usageEventId = job.engine_meta?.usage_event_id || '';

    const session = job.visual_session_id
      ? await sr.entities.VisualSession.get(job.visual_session_id).catch(() => null)
      : null;
    const project = session?.visual_project_id
      ? await sr.entities.VisualProject.get(session.visual_project_id).catch(() => null)
      : null;
    const obra = project?.project_id
      ? await sr.entities.OpProject.get(project.project_id).catch(() => null)
      : null;

    const profile = await loadAccessProfile(base44, user);
    const allowed = await canAccessVisual(base44, user, profile, {
      is_deleted: !!session?.is_deleted,
      project_is_deleted: !!project?.is_deleted,
      project_created_by_id: project?.created_by_id || '',
      client_email: project?.client_email || '',
      project_id: project?.project_id || '',
      responsible_email: obra?.responsible_email || '',
    }, { write: true });
    if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const admin = user.role === 'admin';

    if (['completado', 'error', 'cancelado'].includes(job.status)) {
      return Response.json({ job_id: job.id, status: job.status, ...(admin ? { job } : {}) });
    }

    const engine = await loadEngineConfig(base44);

    if (action === 'cancel') {
      const outcome = await cancelJob({ config: engine, job });
      if (outcome.status === 'failed') {
        return Response.json({ error: (admin && outcome.error) || 'No se pudo cancelar el trabajo' }, { status: 409 });
      }
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'cancelado',
        finished_at: new Date().toISOString(),
      });
      // El proveedor ya recibió el trabajo: el cobro no está confirmado, así que
      // la unidad NO se libera automáticamente.
      await markCancelled(sr, usageEventId, {
        reason: 'cancelacion_solicitada_por_el_usuario',
        remoteStateKnown: false,
      }).catch(() => null);
      return Response.json({ job_id: job.id, status: 'cancelado' });
    }

    const outcome = await pollJob({ config: engine, job });

    // Error transitorio del proveedor (5xx, red, 429): se reintenta la consulta
    // un número limitado de veces antes de marcar el trabajo como fallido.
    if (outcome.transient) {
      const attempts = (Number(job.attempts) || 1) + 1;
      if (attempts > MAX_POLL_ATTEMPTS) {
        const message = 'No se pudo confirmar el estado del trabajo con el proveedor después de varios intentos.';
        await sr.entities.AIProcessingJob.update(job.id, {
          status: 'error',
          error_message: message,
          attempts,
          finished_at: new Date().toISOString(),
        });
        // Estado remoto desconocido: puede estar facturándose. No se libera.
        await markUnknownBilling(sr, usageEventId, { message }).catch(() => null);
        return Response.json({ job_id: job.id, status: 'error', error: admin ? message : 'No se pudo confirmar la visualización.' });
      }
      await sr.entities.AIProcessingJob.update(job.id, { attempts });
      return Response.json({ job_id: job.id, status: 'procesando', attempts });
    }

    if (outcome.status === 'failed') {
      const message = sanitizeMessage(outcome.error || 'El motor reportó un fallo', 900);
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'error',
        error_message: message,
        finished_at: new Date().toISOString(),
      });
      await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
      return Response.json({ job_id: job.id, status: 'error', error: admin ? message : 'No se pudo generar la visualización.' });
    }

    if (outcome.status === 'cancelled') {
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'cancelado',
        finished_at: new Date().toISOString(),
      });
      await markCancelled(sr, usageEventId, {
        reason: 'cancelado_por_el_proveedor',
        remoteStateKnown: false,
      }).catch(() => null);
      return Response.json({ job_id: job.id, status: 'cancelado' });
    }

    if (outcome.status !== 'completed') {
      return Response.json({ job_id: job.id, status: 'procesando' });
    }

    // El resultado se guarda de inmediato en almacenamiento privado. La salida
    // de Replicate exige el token solo para descargarla, nunca después.
    let imageUri;
    try {
      imageUri = await storePrivateImage(base44, outcome.result_url, `render-${job.visual_session_id || job.id}`, {
        headers: job.provider === 'replicate_api' ? downloadHeaders() : {},
      });
    } catch (error) {
      const message = sanitizeMessage(error?.message || error, 400);
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'error', error_message: message, finished_at: new Date().toISOString(),
      });
      await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
      return Response.json({ job_id: job.id, status: 'error', error: 'La imagen de la propuesta no se pudo guardar.' });
    }
    const variant = await base44.entities.VisualVariant.create(
      variantPayloadFromJob({ ...job, model: outcome.model || job.model }, imageUri),
    );

    const cost = outcome.cost || {};
    const gpuSeconds = Number(outcome.gpu_seconds);
    await sr.entities.AIProcessingJob.update(job.id, {
      status: 'completado',
      visual_variant_id: variant.id,
      output_uri: imageUri,
      model: outcome.model || job.model || '',
      model_version: outcome.model_version || job.model_version || '',
      duration_ms: durationMs(job.started_at),
      gpu_seconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
      cost_value: typeof cost.value === 'number' ? cost.value : undefined,
      cost_unit: cost.unit || '',
      cost_currency: cost.currency || '',
      cost_estimate_value: estimateCost(gpuSeconds, engine.gpu_price_per_second) ?? undefined,
      cost_estimate_currency: 'USD',
      cost_note: cost.note || job.cost_note || '',
      finished_at: new Date().toISOString(),
    });

    await markCompleted(sr, usageEventId, {
      estimatedUsd: estimateCost(gpuSeconds, engine.gpu_price_per_second) ?? undefined,
      observedUsd: cost.currency === 'USD' && typeof cost.value === 'number' ? cost.value : undefined,
      gpuSeconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
      model: outcome.model || job.model || '',
    }).catch(() => null);

    return Response.json({ job_id: job.id, status: 'completado', ...(admin ? { variant } : { variant_id: variant.id }) });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}

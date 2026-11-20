import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  loadAccessProfile, canAccessVisual, sanitizeMessage,
} from '../../shared/visualStudioAccess.js';
import { loadEngineConfig, pollJob, cancelJob } from '../../shared/visualEngine/index.js';
import { storePrivateImage, variantPayloadFromJob } from '../../shared/visualEngine/result.js';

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

    if (['completado', 'error', 'cancelado'].includes(job.status)) {
      return Response.json({ job_id: job.id, status: job.status, job });
    }

    const engine = await loadEngineConfig(base44);

    if (action === 'cancel') {
      const outcome = await cancelJob({ config: engine, job });
      if (outcome.status === 'failed') {
        return Response.json({ error: outcome.error || 'No se pudo cancelar el trabajo' }, { status: 409 });
      }
      await base44.entities.AIProcessingJob.update(job.id, {
        status: 'cancelado',
        finished_at: new Date().toISOString(),
      });
      return Response.json({ job_id: job.id, status: 'cancelado' });
    }

    const outcome = await pollJob({ config: engine, job });

    if (outcome.status === 'failed') {
      const message = sanitizeMessage(outcome.error || 'El motor reportó un fallo', 900);
      await base44.entities.AIProcessingJob.update(job.id, {
        status: 'error',
        error_message: message,
        finished_at: new Date().toISOString(),
      });
      return Response.json({ job_id: job.id, status: 'error', error: message });
    }

    if (outcome.status !== 'completed') {
      return Response.json({ job_id: job.id, status: 'procesando' });
    }

    const imageUri = await storePrivateImage(
      base44,
      outcome.result_url,
      `render-${job.visual_session_id || job.id}`,
    );
    const variant = await base44.entities.VisualVariant.create(
      variantPayloadFromJob({ ...job, model: outcome.model || job.model }, imageUri),
    );

    const cost = outcome.cost || {};
    await base44.entities.AIProcessingJob.update(job.id, {
      status: 'completado',
      visual_variant_id: variant.id,
      output_uri: imageUri,
      model: outcome.model || job.model || '',
      cost_value: typeof cost.value === 'number' ? cost.value : undefined,
      cost_unit: cost.unit || '',
      cost_currency: cost.currency || '',
      finished_at: new Date().toISOString(),
    });

    return Response.json({ job_id: job.id, status: 'completado', variant });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}
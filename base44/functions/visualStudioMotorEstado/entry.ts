import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  loadEngineConfig, OPERATIONS, OPERATION_LABELS, OPERATION_QUALITY,
} from '../../shared/visualEngine/index.js';
import { healthCheck, credentialsStatus } from '../../shared/visualEngine/comfyui.js';

// Estado del motor de IA visual para Configuración (solo administradores).
// Devuelve configuración, capacidades reales por operación, presencia de
// credenciales (nunca su valor) y estadísticas de los últimos trabajos.

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin' && user.email !== ADMIN_EMAIL) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const sr = base44.asServiceRole;
    const engine = await loadEngineConfig(base44);
    const jobs = await sr.entities.AIProcessingJob.list('-created_date', 200).catch(() => []);
    const list = Array.isArray(jobs) ? jobs : jobs?.items || [];

    const byStatus = {};
    list.forEach((job) => {
      const key = job.status || 'sin_estado';
      byStatus[key] = (byStatus[key] || 0) + 1;
    });

    const completed = list.filter((job) => job.status === 'completado');
    const durations = completed
      .map((job) => Number(job.duration_ms))
      .filter((value) => Number.isFinite(value) && value > 0);
    const avgDuration = durations.length
      ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length)
      : 0;

    const costSamples = list
      .filter((job) => typeof job.cost_value === 'number')
      .slice(0, 20)
      .map((job) => ({
        job_id: job.id,
        operation: job.operation || '',
        value: job.cost_value,
        unit: job.cost_unit || '',
        currency: job.cost_currency || '',
      }));

    const errors = list
      .filter((job) => job.status === 'error')
      .slice(0, 5)
      .map((job) => ({
        job_id: job.id,
        provider: job.provider || '',
        operation: job.operation || '',
        message: job.error_message || '',
        finished_at: job.finished_at || job.updated_date || '',
      }));

    const last24h = list.filter((job) => {
      const created = job.created_date ? new Date(job.created_date).getTime() : 0;
      return created && Date.now() - created < 24 * 60 * 60 * 1000;
    }).length;

    const credentials = credentialsStatus();
    const comfy = credentials.base_url ? await healthCheck() : { configured: false, status: 'no_configurado' };

    const quality = OPERATION_QUALITY[engine.provider] || {};

    return Response.json({
      provider: engine.provider,
      enabled: engine.enabled,
      configured: engine.configured,
      models: engine.models || {},
      notes: engine.notes || '',
      operations: OPERATIONS.map((key) => ({
        key,
        label: OPERATION_LABELS[key],
        model: engine.models?.[key] || '',
        quality: quality[key] || 'guided',
      })),
      credentials: {
        comfyui_base_url: credentials.base_url,
        comfyui_api_key: credentials.api_key,
      },
      connection: comfy,
      stats: {
        total: list.length,
        by_status: byStatus,
        completed_last_24h: last24h,
        avg_duration_ms: avgDuration,
        errors,
        cost_samples: costSamples,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
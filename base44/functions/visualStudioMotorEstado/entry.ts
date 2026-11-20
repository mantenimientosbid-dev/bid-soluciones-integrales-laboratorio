import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  loadEngineConfig, OPERATIONS, OPERATION_LABELS, OPERATION_QUALITY, providerForOperation,
} from '../../shared/visualEngine/index.js';
import { healthCheck, credentialsStatus } from '../../shared/visualEngine/comfyui.js';
import {
  credentialsStatus as replicateCredentials,
  healthCheck as replicateHealthCheck,
  DEFAULT_MODEL as REPLICATE_MODEL,
  DEFAULT_VERSION as REPLICATE_VERSION,
  DEFAULT_HARDWARE as REPLICATE_HARDWARE,
  SUPPORTED_OPERATIONS as REPLICATE_OPERATIONS,
  PRIVACY as REPLICATE_PRIVACY,
} from '../../shared/visualEngine/replicate.js';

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

    // Replicate: estado, cuota y consumo. Las pruebas técnicas (is_test) quedan fuera.
    const replicateCreds = replicateCredentials();
    const replicateConnection = replicateCreds.token
      ? await replicateHealthCheck()
      : { configured: false, status: 'no_configurado' };

    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const replicateJobs = list.filter((job) => job.provider === 'replicate_api' && !job.is_test);
    const monthJobs = replicateJobs.filter((job) => job.created_date && new Date(job.created_date) >= monthStart);
    const sumField = (rows, field) => rows.reduce((sum, row) => {
      const value = Number(row[field]);
      return sum + (Number.isFinite(value) ? value : 0);
    }, 0);
    const sumRealUsd = (rows) => rows.reduce((sum, row) => {
      const value = Number(row.cost_value);
      return sum + (row.cost_currency === 'USD' && Number.isFinite(value) ? value : 0);
    }, 0);

    const replicate = {
      configured: replicateCreds.token,
      connection: replicateConnection,
      active: Object.values(engine.operation_providers || {}).includes('replicate_api'),
      model: engine.models?.remove || engine.replicate_model || REPLICATE_MODEL,
      version: engine.replicate_version || REPLICATE_VERSION,
      hardware: REPLICATE_HARDWARE,
      operations: REPLICATE_OPERATIONS,
      mask_polarity: engine.mask_polarity || 'white_is_hole',
      limits: {
        monthly_generations_per_user: engine.monthly_generations_per_user || 0,
        monthly_spend_limit_usd: engine.monthly_spend_limit_usd || 0,
        gpu_price_per_second: engine.gpu_price_per_second || 0,
      },
      stats: {
        sent: replicateJobs.length,
        completed: replicateJobs.filter((job) => job.status === 'completado').length,
        failed: replicateJobs.filter((job) => job.status === 'error').length,
        running: replicateJobs.filter((job) => ['en_cola', 'procesando'].includes(job.status)).length,
        gpu_seconds: Number(sumField(replicateJobs, 'gpu_seconds').toFixed(2)),
        estimate_usd: Number(sumField(replicateJobs, 'cost_estimate_value').toFixed(6)),
        real_usd: Number(sumRealUsd(replicateJobs).toFixed(6)),
      },
      month: {
        jobs: monthJobs.length,
        gpu_seconds: Number(sumField(monthJobs, 'gpu_seconds').toFixed(2)),
        estimate_usd: Number(sumField(monthJobs, 'cost_estimate_value').toFixed(6)),
        real_usd: Number(sumRealUsd(monthJobs).toFixed(6)),
      },
      privacy: REPLICATE_PRIVACY,
    };

    return Response.json({
      provider: engine.provider,
      enabled: engine.enabled,
      configured: engine.configured,
      models: engine.models || {},
      notes: engine.notes || '',
      // Enrutamiento híbrido: qué proveedor ejecuta cada operación.
      operation_providers: engine.operation_providers || {},
      operations: OPERATIONS.map((key) => {
        const provider = providerForOperation(engine, key);
        return {
          key,
          label: OPERATION_LABELS[key],
          provider,
          model: engine.models?.[key]
            || (provider === 'replicate_api' ? engine.replicate_model || '' : ''),
          quality: OPERATION_QUALITY[provider]?.[key] || 'guided',
        };
      }),
      credentials: {
        comfyui_base_url: credentials.base_url,
        comfyui_api_key: credentials.api_key,
      },
      connection: comfy,
      replicate,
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
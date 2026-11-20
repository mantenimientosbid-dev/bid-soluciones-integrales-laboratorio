import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { PROVIDERS, OPERATIONS, loadEngineConfig } from '../../shared/visualEngine/index.js';

// Guardado de la configuración del motor visual (solo administradores).
//
// El proveedor activo NO se cambia desde aquí: se mantiene base44_native hasta
// que se autorice expresamente la prueba con un motor externo. Aquí solo se
// ajustan el modelo de Replicate para Eliminar y los límites de cuota/gasto.

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';

const numberOr = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin' && user.email !== ADMIN_EMAIL) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const sr = base44.asServiceRole;
    const current = await loadEngineConfig(base44);

    const provider = PROVIDERS.includes(body?.provider) ? body.provider : current.provider;
    if (provider !== current.provider && !body?.confirm_provider) {
      return Response.json({
        error: 'El proveedor activo no cambia desde este panel.',
        detail: 'Se mantiene el motor actual hasta que se autorice expresamente la prueba con un motor externo.',
      }, { status: 409 });
    }

    // Enrutamiento por operación: solo se aceptan proveedores conocidos. Si no se
    // envía, se conserva el enrutamiento vigente.
    const operationProviders = { ...(current.operation_providers || {}) };
    if (body?.operation_providers && typeof body.operation_providers === 'object') {
      OPERATIONS.forEach((operation) => {
        const chosen = body.operation_providers[operation];
        if (PROVIDERS.includes(chosen)) operationProviders[operation] = chosen;
      });
    }

    const removeModel = String(body?.models_remove ?? current.models?.remove ?? current.replicate_model ?? '').trim();
    const payload = {
      provider,
      operation_providers: operationProviders,
      enabled: current.enabled !== false,
      models: { ...(current.models || {}), remove: removeModel },
      replicate_model: removeModel,
      replicate_version: String(body?.replicate_version ?? current.replicate_version ?? '').trim(),
      mask_polarity: body?.mask_polarity === 'black_is_hole' ? 'black_is_hole' : 'white_is_hole',
      monthly_generations_per_user: numberOr(body?.monthly_generations_per_user, current.monthly_generations_per_user || 0),
      monthly_spend_limit_usd: numberOr(body?.monthly_spend_limit_usd, current.monthly_spend_limit_usd || 0),
      gpu_price_per_second: numberOr(body?.gpu_price_per_second, current.gpu_price_per_second || 0),
      notes: String(body?.notes ?? current.notes ?? '').slice(0, 1000),
    };

    const saved = current.config_id
      ? await sr.entities.VisualEngineConfig.update(current.config_id, payload)
      : await sr.entities.VisualEngineConfig.create(payload);

    return Response.json({ ok: true, config_id: saved.id, provider: saved.provider, saved: payload });
  } catch (error) {
    return Response.json({ error: String(error?.message || error).slice(0, 400) }, { status: 500 });
  }
}
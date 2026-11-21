import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  USAGE_TIMEZONE, DEFAULT_MAX_GENERATIONS, DEFAULT_REPLICATE_BUDGET_USD, DEFAULT_ALERT_PCT,
  resolvePeriodKey, loadActivePeriod, loadPeriodByKey, buildUsageReport, recountPeriod,
  reserveGeneration, markCompleted, markFailed, markCancelled, expireStaleReservations,
} from '../../shared/visualEngine/usageBudget.js';

// Cuota global mensual de generaciones visuales (solo administradores).
//
// Acciones:
//   state        → reporte del periodo activo (contadores, gasto, desgloses, alertas, historial)
//   set_config   → cambia cuota, presupuesto y umbral de alerta del periodo activo
//   pause/resume → pausa o reactiva la generación para todos los perfiles
//   reconcile    → recalcula contadores y libera reservas que nunca se enviaron
//   test_*       → simulación técnica sobre un periodo TEST (no toca la cuota real)
//
// Cambiar un límite nunca reinicia los contadores: solo ajusta el techo del
// periodo abierto. Los periodos cerrados quedan como están.

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';

const toNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const nonNegative = (value, fallback) => {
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
    const action = String(body?.action || 'state');
    const sr = base44.asServiceRole;

    if (action === 'state') {
      const report = await buildUsageReport(sr);
      return Response.json(report);
    }

    if (action === 'set_config') {
      const period = await loadActivePeriod(sr, { create: true });
      const patch = {};
      if (body?.max_generations !== undefined) {
        patch.max_generations = Math.floor(nonNegative(body.max_generations, period.max_generations));
      }
      if (body?.replicate_budget_usd !== undefined) {
        patch.replicate_budget_usd = Number(nonNegative(body.replicate_budget_usd, period.replicate_budget_usd).toFixed(6));
      }
      if (body?.alert_threshold_pct !== undefined) {
        const pct = toNumber(body.alert_threshold_pct, period.alert_threshold_pct);
        patch.alert_threshold_pct = Math.min(100, Math.max(1, Math.round(pct)));
      }
      if (body?.reserve_estimate_usd_per_generation !== undefined) {
        patch.reserve_estimate_usd_per_generation = Number(
          nonNegative(body.reserve_estimate_usd_per_generation, period.reserve_estimate_usd_per_generation).toFixed(6),
        );
      }
      if (body?.notes !== undefined) patch.notes = String(body.notes || '').slice(0, 1000);

      if (Object.keys(patch).length) {
        await sr.entities.VisualUsagePeriod.update(period.id, patch);
      }
      const report = await buildUsageReport(sr);
      return Response.json({ ...report, saved: Object.keys(patch) });
    }

    if (action === 'pause' || action === 'resume') {
      const period = await loadActivePeriod(sr, { create: true });
      const pausing = action === 'pause';
      await sr.entities.VisualUsagePeriod.update(period.id, {
        paused: pausing,
        paused_reason: pausing ? String(body?.reason || 'Pausada por el administrador').slice(0, 300) : '',
        paused_by_name: pausing ? user.full_name || user.email : '',
        paused_at: pausing ? new Date().toISOString() : null,
      });
      const report = await buildUsageReport(sr);
      return Response.json(report);
    }

    if (action === 'reconcile') {
      const period = await loadActivePeriod(sr, { create: true });
      const released = await expireStaleReservations(sr, period, { maxAgeMinutes: 60 });
      const report = await buildUsageReport(sr, released.period);
      return Response.json({ ...report, released_reservations: released.released });
    }

    // ── Simulación técnica (periodo TEST, nunca el real) ──────────────────
    if (action === 'test_reset') {
      const key = String(body?.key || `TEST-${resolvePeriodKey()}`).slice(0, 40);
      const existing = await loadPeriodByKey(sr, key);
      if (existing) {
        await sr.entities.VisualUsageEvent.deleteMany({ period_key: key });
        await sr.entities.VisualUsagePeriod.delete(existing.id);
      }
      const now = new Date();
      const created = await sr.entities.VisualUsagePeriod.create({
        period_key: key,
        period_label: `Simulación ${key}`,
        timezone: USAGE_TIMEZONE,
        period_start: now.toISOString(),
        period_end: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        status: 'abierto',
        max_generations: Math.floor(nonNegative(body?.max_generations, 5)),
        replicate_budget_usd: Number(nonNegative(body?.replicate_budget_usd, 0.5).toFixed(6)),
        reserve_estimate_usd_per_generation: Number(nonNegative(body?.reserve_estimate_usd_per_generation, 0.02).toFixed(6)),
        alert_threshold_pct: Math.min(100, Math.max(1, Math.round(toNumber(body?.alert_threshold_pct, DEFAULT_ALERT_PCT)))),
        is_test: true,
        paused: false,
      });
      return Response.json({ ok: true, period_key: created.period_key, period_id: created.id });
    }

    if (action === 'test_inspect') {
      const key = String(body?.key || `TEST-${resolvePeriodKey()}`);
      const byKey = await loadPeriodByKey(sr, key);
      const raw = await sr.entities.VisualUsagePeriod.filter({ period_key: key }, { limit: 5 }).catch((e) => ({ error: String(e?.message || e) }));
      const rawList = Array.isArray(raw) ? raw : raw?.items || [];
      return Response.json({
        key,
        by_key: byKey ? { id: byKey.id, is_test: byKey.is_test, max: byKey.max_generations } : null,
        raw_count: rawList.length,
        raw: rawList.map((r) => ({ id: r.id, is_test: r.is_test, max: r.max_generations })),
        raw_error: raw?.error || null,
      });
    }

    if (action === 'test_reserve') {
      const key = String(body?.key || `TEST-${resolvePeriodKey()}`);
      const period = await loadPeriodByKey(sr, key);
      if (!period || !period.is_test) {
        return Response.json({ error: 'El periodo de simulación no existe' }, { status: 404 });
      }
      const result = await reserveGeneration({
        sr,
        user,
        provider: String(body?.provider || 'replicate_api'),
        operation: String(body?.operation || 'construct'),
        kind: String(body?.kind || 'generate_image'),
        refs: body?.refs || {},
        period,
        isTest: true,
      });
      return Response.json({
        allowed: result.allowed,
        code: result.code || '',
        message: result.message || '',
        event_id: result.event?.id || '',
        usage: result.usage || null,
      });
    }

    if (action === 'test_settle') {
      const eventId = String(body?.event_id || '');
      if (!eventId) return Response.json({ error: 'Falta el evento' }, { status: 400 });
      const status = String(body?.status || '');
      const payload = {
        estimatedUsd: body?.estimated_usd,
        observedUsd: body?.observed_usd,
        gpuSeconds: body?.gpu_seconds,
      };
      if (status === 'completada') await markCompleted(sr, eventId, payload);
      else if (status === 'fallida') await markFailed(sr, eventId, { message: body?.message || '', billable: body?.billable !== false });
      else if (status === 'cancelada') await markCancelled(sr, eventId, { reason: body?.reason || '', remoteStateKnown: !!body?.remote_state_known });
      else return Response.json({ error: 'Estado de simulación inválido' }, { status: 400 });

      const key = String(body?.key || `TEST-${resolvePeriodKey()}`);
      const period = await loadPeriodByKey(sr, key);
      const counted = period ? await recountPeriod(sr, period) : null;
      return Response.json({
        ok: true,
        consumed: counted?.consumed_generations ?? null,
        reserved: counted?.reserved_generations ?? null,
        committed_usd: counted?.committed_spend_usd ?? null,
      });
    }

    if (action === 'test_cleanup') {
      const key = String(body?.key || `TEST-${resolvePeriodKey()}`);
      await sr.entities.VisualUsageEvent.deleteMany({ period_key: key });
      const period = await loadPeriodByKey(sr, key);
      if (period) await sr.entities.VisualUsagePeriod.delete(period.id);
      return Response.json({ ok: true, removed: key });
    }

    return Response.json({ error: 'Acción no reconocida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: String(error?.message || error).slice(0, 400) }, { status: 500 });
  }
}
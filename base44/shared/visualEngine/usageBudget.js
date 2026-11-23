// Cuota global mensual de generaciones visuales.
//
// Una sola bolsa compartida por todos los perfiles. Los límites por usuario de
// quota.js se conservan como control secundario: nunca sustituyen a este.
//
// Contabilidad: un evento por cada solicitud REAL de imagen. Una secuencia de
// cuatro etapas produce cuatro eventos y consume cuatro unidades. Crear un
// RenderPlan no crea evento ni consume unidad: solo su ejecución reserva.
//
// Concurrencia: la plataforma no ofrece una operación atómica entre "contar" y
// "escribir". La reserva se protege escribiendo primero y recontando después:
// si el total excede el límite, la propia reserva se libera. Reduce la ventana
// de carrera, no la elimina, y así se documenta: no se promete un límite
// absolutamente estricto.

export const USAGE_TIMEZONE = 'America/Mexico_City';
export const DEFAULT_MAX_GENERATIONS = 100;
export const DEFAULT_REPLICATE_BUDGET_USD = 0.5;
export const DEFAULT_ALERT_PCT = 80;
export const DEFAULT_RESERVE_USD = 0.02;

const CONSUMING_STATUSES = ['completada', 'facturable_desconocida'];
const IN_FLIGHT_STATUSES = ['reservada', 'enviada'];

const MONTH_NAMES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export const PROVIDER_LABELS = {
  base44_native: 'Motor Base44',
  replicate_api: 'Replicate',
  comfyui_self_hosted: 'ComfyUI',
};

export const OPERATION_LABELS = {
  remove: 'Eliminar',
  finish: 'Acabados',
  construct: 'Construir',
  repair: 'Reparar',
};

const num = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

// ── Periodo por mes calendario ────────────────────────────────────────────
function tzParts(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = {};
  formatter.formatToParts(date).forEach((part) => {
    if (part.type !== 'literal') parts[part.type] = part.value;
  });
  return parts;
}

function offsetMinutesAt(instant, timeZone) {
  const parts = tzParts(instant, timeZone);
  const asUtc = Date.UTC(
    Number(parts.year), Number(parts.month) - 1, Number(parts.day),
    Number(parts.hour), Number(parts.minute), Number(parts.second),
  );
  return (asUtc - instant.getTime()) / 60000;
}

export function resolvePeriodKey(date = new Date(), timeZone = USAGE_TIMEZONE) {
  const parts = tzParts(date, timeZone);
  return `${parts.year}-${parts.month}`;
}

export function periodWindow(periodKey, timeZone = USAGE_TIMEZONE) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(periodKey || ''));
  if (!match) {
    return { start: null, end: null, startIso: '', endIso: '', label: String(periodKey || '') };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const startProbe = new Date(Date.UTC(year, month - 1, 1, 12));
  const endProbe = new Date(Date.UTC(year, month, 1, 12));
  const start = new Date(Date.UTC(year, month - 1, 1) - offsetMinutesAt(startProbe, timeZone) * 60000);
  const end = new Date(Date.UTC(year, month, 1) - offsetMinutesAt(endProbe, timeZone) * 60000);
  return {
    start,
    end,
    startIso: start.toISOString(),
    endIso: end.toISOString(),
    label: `${MONTH_NAMES[month - 1]} ${year}`,
  };
}

// ── Agregación ────────────────────────────────────────────────────────────
export function eventCountsAsGeneration(event) {
  if (CONSUMING_STATUSES.includes(event.status)) return true;
  return event.status === 'fallida' && event.billable === true;
}

function eventCommittedUsd(event) {
  const observed = num(event.observed_cost_usd, NaN);
  if (Number.isFinite(observed) && observed > 0) return observed;
  const estimated = num(event.estimated_cost_usd, NaN);
  return Number.isFinite(estimated) && estimated > 0 ? estimated : 0;
}

export function aggregateEvents(events) {
  const acc = {
    consumed_generations: 0,
    reserved_generations: 0,
    completed_generations: 0,
    failed_generations: 0,
    cancelled_generations: 0,
    billable_generations: 0,
    unknown_billing_generations: 0,
    total_requests: 0,
    estimated_spend_usd: 0,
    observed_spend_usd: 0,
    committed_spend_usd: 0,
    by_provider: {},
    by_operation: {},
    by_project: {},
  };

  events.forEach((event) => {
    acc.total_requests += 1;

    const providerKey = event.provider || 'sin_proveedor';
    const operationKey = event.operation || 'sin_operacion';
    const projectKey = event.visual_project_id || '';

    if (!acc.by_provider[providerKey]) acc.by_provider[providerKey] = { generations: 0, usd: 0 };
    if (!acc.by_operation[operationKey]) acc.by_operation[operationKey] = { generations: 0 };
    if (!acc.by_project[projectKey]) acc.by_project[projectKey] = { generations: 0 };

    if (event.status === 'completada') acc.completed_generations += 1;
    if (event.status === 'fallida') acc.failed_generations += 1;
    if (event.status === 'cancelada') acc.cancelled_generations += 1;
    if (event.status === 'facturable_desconocida') {
      acc.unknown_billing_generations += 1;
      acc.billable_generations += 1;
    }
    if (event.status === 'fallida' && event.billable === true) acc.billable_generations += 1;

    if (IN_FLIGHT_STATUSES.includes(event.status)) {
      acc.reserved_generations += 1;
      acc.by_provider[providerKey].generations += 1;
      acc.by_operation[operationKey].generations += 1;
      acc.by_project[projectKey].generations += 1;
    }

    if (eventCountsAsGeneration(event)) {
      acc.consumed_generations += 1;
      acc.by_provider[providerKey].generations += 1;
      acc.by_operation[operationKey].generations += 1;
      acc.by_project[projectKey].generations += 1;
      acc.estimated_spend_usd += num(event.estimated_cost_usd);
      acc.observed_spend_usd += num(event.observed_cost_usd);
      acc.committed_spend_usd += eventCommittedUsd(event);
      acc.by_provider[providerKey].usd += eventCommittedUsd(event);
    }
  });

  acc.estimated_spend_usd = Number(acc.estimated_spend_usd.toFixed(6));
  acc.observed_spend_usd = Number(acc.observed_spend_usd.toFixed(6));
  acc.committed_spend_usd = Number(acc.committed_spend_usd.toFixed(6));
  return acc;
}

function addInFlightReserve(acc, events, period) {
  const reserveUsd = num(period.reserve_estimate_usd_per_generation, DEFAULT_RESERVE_USD);
  let reservedUsd = 0;
  events.forEach((event) => {
    if (event.provider !== 'replicate_api') return;
    if (!IN_FLIGHT_STATUSES.includes(event.status)) return;
    reservedUsd += reserveUsd;
  });
  return Number((acc.committed_spend_usd + reservedUsd).toFixed(6));
}

// ── Lectura de periodos ───────────────────────────────────────────────────
async function listPeriods(sr, query, options) {
  const res = await sr.entities.VisualUsagePeriod.filter(query, options).catch(() => []);
  return Array.isArray(res) ? res : res?.items || [];
}

// Lectura estricta: si el almacenamiento no responde, la reserva falla cerrada
// en lugar de suponer que no hay consumo.
export async function loadPeriodByKey(sr, periodKey) {
  const res = await sr.entities.VisualUsagePeriod.filter({ period_key: periodKey }, { limit: 1 });
  const rows = Array.isArray(res) ? res : res?.items || [];
  return rows[0] || null;
}

export async function loadActivePeriod(sr, { create = true } = {}) {
  const periodKey = resolvePeriodKey();
  const existing = await loadPeriodByKey(sr, periodKey);
  if (existing || !create) return existing;

  const window = periodWindow(periodKey);
  const created = await sr.entities.VisualUsagePeriod.create({
    period_key: periodKey,
    period_label: window.label,
    timezone: USAGE_TIMEZONE,
    period_start: window.startIso,
    period_end: window.endIso,
    status: 'abierto',
    max_generations: DEFAULT_MAX_GENERATIONS,
    replicate_budget_usd: DEFAULT_REPLICATE_BUDGET_USD,
    reserve_estimate_usd_per_generation: DEFAULT_RESERVE_USD,
    alert_threshold_pct: DEFAULT_ALERT_PCT,
    paused: false,
  });
  return created;
}

// Lectura estricta: contar sobre una lista vacía por error permitiría consumir
// de más. Si falla, la operación se rechaza.
async function loadPeriodEvents(sr, periodKey) {
  const res = await sr.entities.VisualUsageEvent
    .filter({ period_key: periodKey }, { limit: 1000, sort: '-created_date' });
  return Array.isArray(res) ? res : res?.items || [];
}

export async function recountPeriod(sr, period) {
  const events = await loadPeriodEvents(sr, period.period_key);
  const acc = aggregateEvents(events);
  const committed = addInFlightReserve(acc, events, period);
  const patch = {
    consumed_generations: acc.consumed_generations,
    reserved_generations: acc.reserved_generations,
    completed_generations: acc.completed_generations,
    failed_generations: acc.failed_generations,
    cancelled_generations: acc.cancelled_generations,
    billable_generations: acc.billable_generations,
    unknown_billing_generations: acc.unknown_billing_generations,
    total_requests: acc.total_requests,
    estimated_spend_usd: acc.estimated_spend_usd,
    observed_spend_usd: acc.observed_spend_usd,
    committed_spend_usd: committed,
    last_recount_at: new Date().toISOString(),
  };
  await sr.entities.VisualUsagePeriod.update(period.id, patch).catch(() => null);
  return { ...period, ...patch, events, aggregate: acc };
}

// ── Disponibilidad ────────────────────────────────────────────────────────
// Posición de una solicitud dentro del periodo. Ordena por hora de reserva y
// desempata por id: ante varias solicitudes simultáneas, solo las primeras
// `max` conservan su lugar. Evita que un grupo de solicitudes simultáneas se
// anule entre sí (todas viendo el total y todas retirándose).
function countingEvents(events) {
  return events
    .filter((event) => IN_FLIGHT_STATUSES.includes(event.status) || eventCountsAsGeneration(event))
    .sort((a, b) => {
      const timeA = new Date(a.reserved_at || a.created_date || 0).getTime();
      const timeB = new Date(b.reserved_at || b.created_date || 0).getTime();
      if (timeA !== timeB) return timeA - timeB;
      return String(a.id).localeCompare(String(b.id));
    });
}

function positionOf(events, eventId) {
  const list = countingEvents(events);
  const index = list.findIndex((event) => event.id === eventId);
  return index < 0 ? list.length + 1 : index + 1;
}

function availability(period, counted) {
  const max = num(period.max_generations, DEFAULT_MAX_GENERATIONS);
  const used = num(counted.consumed_generations) + num(counted.reserved_generations);
  const available = max > 0 ? Math.max(0, max - used) : null;
  return { max, used, available, exhausted: max > 0 && available <= 0 };
}

function budgetState(period, counted) {
  const budget = num(period.replicate_budget_usd, 0);
  const committed = num(counted.committed_spend_usd);
  const availableUsd = budget > 0 ? Number(Math.max(0, budget - committed).toFixed(6)) : null;
  return {
    budget,
    committed,
    availableUsd,
    exhausted: budget > 0 && availableUsd !== null && availableUsd <= 0,
  };
}

// Lectura ligera para mostrar la cuota en pantalla. Usa los contadores del
// periodo (actualizados en cada reserva y liquidación) sin recontar eventos.
export async function quotaSnapshot(sr, { create = true } = {}) {
  const period = await loadActivePeriod(sr, { create });
  // Con create:false un periodo inexistente se informa, no se crea.
  if (!period) {
    return {
      period_key: '',
      period_label: '',
      max: null,
      consumed: 0,
      reserved: 0,
      used: 0,
      available: null,
      paused: false,
      paused_reason: '',
      period_exists: false,
    };
  }
  const max = num(period?.max_generations, DEFAULT_MAX_GENERATIONS);
  const consumed = num(period?.consumed_generations);
  const reserved = num(period?.reserved_generations);
  const used = consumed + reserved;
  return {
    period_key: period?.period_key || '',
    period_label: period?.period_label || '',
    max,
    consumed,
    reserved,
    used,
    available: max > 0 ? Math.max(0, max - used) : null,
    paused: !!period?.paused,
    paused_reason: period?.paused_reason || '',
    period_exists: true,
  };
}

// ── Reserva ───────────────────────────────────────────────────────────────
// kind: generate_image | variant | regeneration | stage | render_plan | retry
export async function reserveGeneration({
  sr, user, provider, operation, kind = 'generate_image', model = '',
  refs = {}, period = null, isTest = false,
}) {
  const activePeriod = period || (await loadActivePeriod(sr, { create: true }));
  if (!activePeriod) {
    return { allowed: false, code: 'sin_periodo', message: 'No hay periodo de consumo configurado.' };
  }

  const before = await recountPeriod(sr, activePeriod);
  const quota = availability(activePeriod, before);
  const budget = budgetState(activePeriod, before);

  if (activePeriod.paused) {
    return {
      allowed: false,
      code: 'generacion_pausada',
      message: activePeriod.paused_reason || 'La generación está pausada por el administrador.',
      usage: { quota, budget },
    };
  }

  if (quota.exhausted) {
    return {
      allowed: false,
      code: 'cuota_global_agotada',
      message: `Se agotó la cuota global del mes (${quota.used} de ${quota.max}). Vuelve a intentarlo el próximo periodo.`,
      usage: { quota, budget },
    };
  }

  const reserveUsd = num(activePeriod.reserve_estimate_usd_per_generation, DEFAULT_RESERVE_USD);
  if (provider === 'replicate_api' && budget.budget > 0 && budget.committed + reserveUsd > budget.budget) {
    return {
      allowed: false,
      code: 'presupuesto_replicate_agotado',
      message: `Se agotó el presupuesto interno de Replicate del mes (${budget.committed.toFixed(4)} de ${budget.budget.toFixed(2)} USD). Es un tope interno de BID: no modifica la facturación de Replicate.`,
      usage: { quota, budget },
    };
  }

  const nowIso = new Date().toISOString();
  const event = await sr.entities.VisualUsageEvent.create({
    period_key: activePeriod.period_key,
    period_label: activePeriod.period_label,
    status: 'reservada',
    counts_as_generation: false,
    billable: false,
    request_kind: kind,
    provider,
    operation,
    model,
    user_email: user?.email || '',
    user_name: user?.full_name || user?.email || '',
    visual_project_id: refs.visual_project_id || '',
    visual_session_id: refs.visual_session_id || '',
    stage_sequence_id: refs.stage_sequence_id || '',
    visual_stage_id: refs.visual_stage_id || '',
    render_plan_id: refs.render_plan_id || '',
    ai_job_id: refs.ai_job_id || '',
    reserved_at: nowIso,
    is_test: !!isTest,
  });

  // Verificación posterior a la escritura: se vuelve a leer el periodo y se mira
  // la POSICIÓN de esta reserva. Las primeras `max` conservan su lugar por orden
  // de llegada, así que un grupo simultáneo no se anula a sí mismo y tampoco
  // pasa de más. Sin operaciones atómicas la ventana de carrera se reduce, no
  // desaparece.
  const after = await recountPeriod(sr, activePeriod);
  const afterQuota = availability(activePeriod, after);
  const afterBudget = budgetState(activePeriod, after);
  const position = positionOf(after.events, event.id);

  const rollback = async (code, message, reason) => {
    await sr.entities.VisualUsageEvent.update(event.id, {
      status: 'cancelada',
      counts_as_generation: false,
      billable: false,
      release_reason: reason,
      finished_at: new Date().toISOString(),
    }).catch(() => null);
    const settled = await recountPeriod(sr, activePeriod);
    return {
      allowed: false,
      code,
      message,
      usage: { quota: availability(activePeriod, settled), budget: budgetState(activePeriod, settled) },
    };
  };

  if (afterQuota.max > 0 && position > afterQuota.max) {
    return rollback(
      'cuota_global_agotada',
      `Otra solicitud tomó el último lugar de la cuota global (${afterQuota.used} de ${afterQuota.max}). No se envió nada al motor.`,
      'excedente_concurrente',
    );
  }

  if (provider === 'replicate_api' && afterBudget.budget > 0 && afterBudget.committed > afterBudget.budget) {
    return rollback(
      'presupuesto_replicate_agotado',
      'Otra solicitud simultánea agotó el presupuesto interno de Replicate del mes. No se envió nada al motor.',
      'presupuesto_concurrente',
    );
  }

  return {
    allowed: true,
    event,
    period: after,
    usage: { quota: afterQuota, budget: afterBudget },
  };
}

// ── Liquidación ───────────────────────────────────────────────────────────
async function periodForEvent(sr, event) {
  return (await loadPeriodByKey(sr, event.period_key)) || null;
}

async function settle(sr, eventId, patch) {
  const event = await sr.entities.VisualUsageEvent
    .get(eventId)
    .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
  if (!event) return null;

  const merged = { ...event, ...patch };
  const next = {
    ...patch,
    counts_as_generation: eventCountsAsGeneration(merged),
  };
  const saved = await sr.entities.VisualUsageEvent.update(event.id, next);
  const period = await periodForEvent(sr, saved);
  if (period) await recountPeriod(sr, period);
  return saved;
}

export async function markSent(sr, eventId, { providerJobId = '', model = '' } = {}) {
  return settle(sr, eventId, {
    status: 'enviada',
    sent_at: new Date().toISOString(),
    provider_job_id: providerJobId || '',
    ...(model ? { model } : {}),
  });
}

export async function markCompleted(sr, eventId, {
  estimatedUsd, observedUsd, gpuSeconds, providerJobId = '', model = '',
} = {}) {
  const patch = {
    status: 'completada',
    billable: true,
    finished_at: new Date().toISOString(),
    sent_at: new Date().toISOString(),
  };
  if (Number.isFinite(Number(estimatedUsd))) patch.estimated_cost_usd = Number(estimatedUsd);
  if (Number.isFinite(Number(observedUsd))) patch.observed_cost_usd = Number(observedUsd);
  if (Number.isFinite(Number(gpuSeconds))) patch.gpu_seconds = Number(gpuSeconds);
  if (providerJobId) patch.provider_job_id = providerJobId;
  if (model) patch.model = model;
  return settle(sr, eventId, patch);
}

// Un fallo posterior al envío puede seguir facturándose: se cuenta y se marca.
export async function markFailed(sr, eventId, { message = '', billable = true } = {}) {
  return settle(sr, eventId, {
    status: 'fallida',
    billable: !!billable,
    error_message: String(message || '').slice(0, 900),
    finished_at: new Date().toISOString(),
  });
}

// Cancelación con estado remoto desconocido: NO se libera la unidad.
export async function markCancelled(sr, eventId, { reason = '', remoteStateKnown = false } = {}) {
  if (!remoteStateKnown) {
    return settle(sr, eventId, {
      status: 'facturable_desconocida',
      billable: true,
      release_reason: reason || 'cancelacion_sin_confirmacion_del_proveedor',
      finished_at: new Date().toISOString(),
    });
  }
  return settle(sr, eventId, {
    status: 'cancelada',
    billable: false,
    release_reason: reason || 'cancelada_por_el_usuario',
    finished_at: new Date().toISOString(),
  });
}

export async function markUnknownBilling(sr, eventId, { message = '' } = {}) {
  return settle(sr, eventId, {
    status: 'facturable_desconocida',
    billable: true,
    release_reason: 'estado_remoto_desconocido',
    error_message: String(message || '').slice(0, 900),
    finished_at: new Date().toISOString(),
  });
}

// Reservas que nunca llegaron al proveedor y quedaron colgadas por un corte.
export async function expireStaleReservations(sr, period, { maxAgeMinutes = 60 } = {}) {
  const events = await loadPeriodEvents(sr, period.period_key);
  const limitMs = maxAgeMinutes * 60 * 1000;
  const stale = events.filter((event) => {
    if (event.status !== 'reservada') return false;
    if (event.sent_at) return false;
    const stamp = event.reserved_at || event.created_date;
    if (!stamp) return false;
    return Date.now() - new Date(stamp).getTime() > limitMs;
  });
  for (const event of stale) {
    await sr.entities.VisualUsageEvent.update(event.id, {
      status: 'cancelada',
      billable: false,
      counts_as_generation: false,
      release_reason: 'reserva_vencida_sin_envio',
      finished_at: new Date().toISOString(),
    }).catch(() => null);
  }
  const refreshed = await recountPeriod(sr, period);
  return { released: stale.length, period: refreshed };
}

// ── Reporte para el panel ─────────────────────────────────────────────────
export async function buildUsageReport(sr, periodInput = null) {
  const period = periodInput || (await loadActivePeriod(sr, { create: true }));
  const counted = await recountPeriod(sr, period);
  const events = counted.events || [];
  const quota = availability(period, counted);
  const budget = budgetState(period, counted);
  const threshold = num(period.alert_threshold_pct, DEFAULT_ALERT_PCT);

  const projectIds = Object.keys(counted.aggregate.by_project)
    .filter(Boolean)
    .slice(0, 8);
  const projectNames = {};
  if (projectIds.length) {
    const res = await sr.entities.VisualProject
      .filter({ id: { $in: projectIds } }, { limit: 8 })
      .catch(() => []);
    const rows = Array.isArray(res) ? res : res?.items || [];
    rows.forEach((row) => { projectNames[row.id] = row.title || row.id; });
  }

  const alerts = [];
  if (period.paused) {
    alerts.push({
      level: 'danger',
      code: 'pausada',
      message: period.paused_reason || 'La generación está pausada por el administrador.',
    });
  }
  if (quota.max > 0) {
    const pct = Math.round((quota.used / quota.max) * 100);
    if (quota.exhausted) {
      alerts.push({
        level: 'danger',
        code: 'cuota_agotada',
        message: `Cuota global agotada: ${quota.used} de ${quota.max} generaciones.`,
      });
    } else if (pct >= threshold) {
      alerts.push({
        level: 'warn',
        code: 'cuota_alerta',
        message: `Consumo de cuota al ${pct}% (${quota.used} de ${quota.max}).`,
      });
    }
  }
  if (budget.budget > 0) {
    const pct = Math.round((budget.committed / budget.budget) * 100);
    if (budget.exhausted) {
      alerts.push({
        level: 'danger',
        code: 'presupuesto_agotado',
        message: `Presupuesto interno de Replicate agotado: ${budget.committed.toFixed(4)} de ${budget.budget.toFixed(2)} USD.`,
      });
    } else if (pct >= threshold) {
      alerts.push({
        level: 'warn',
        code: 'presupuesto_alerta',
        message: `Consumo de presupuesto de Replicate al ${pct}% (${budget.committed.toFixed(4)} de ${budget.budget.toFixed(2)} USD).`,
      });
    }
  }
  if (counted.unknown_billing_generations > 0) {
    alerts.push({
      level: 'warn',
      code: 'facturacion_desconocida',
      message: `${counted.unknown_billing_generations} solicitud(es) enviada(s) sin confirmación de cobro. No se liberaron.`,
    });
  }

  const historyRows = await listPeriods(sr, {}, { sort: '-period_start', limit: 12 });
  const history = historyRows
    .filter((row) => !row.is_test && row.period_key !== period.period_key)
    .slice(0, 6)
    .map((row) => ({
      key: row.period_key,
      label: row.period_label || row.period_key,
      consumed: num(row.consumed_generations),
      max: num(row.max_generations),
      usd: num(row.committed_spend_usd),
      status: row.status || 'abierto',
    }));

  const byProvider = Object.entries(counted.aggregate.by_provider)
    .map(([provider, data]) => ({
      provider,
      label: PROVIDER_LABELS[provider] || provider,
      generations: data.generations,
      usd: Number(num(data.usd).toFixed(6)),
    }))
    .sort((a, b) => b.generations - a.generations);

  const byOperation = Object.entries(counted.aggregate.by_operation)
    .map(([operation, data]) => ({
      operation,
      label: OPERATION_LABELS[operation] || operation,
      generations: data.generations,
    }))
    .sort((a, b) => b.generations - a.generations);

  const byProject = Object.entries(counted.aggregate.by_project)
    .map(([projectId, data]) => ({
      project_id: projectId,
      label: projectId ? projectNames[projectId] || 'Proyecto' : 'Sin proyecto',
      generations: data.generations,
    }))
    .sort((a, b) => b.generations - a.generations)
    .slice(0, 6);

  const replicateEvents = events.filter((event) => event.provider === 'replicate_api');

  return {
    period: {
      key: period.period_key,
      label: period.period_label || period.period_key,
      timezone: period.timezone || USAGE_TIMEZONE,
      start: period.period_start || '',
      end: period.period_end || '',
      max_generations: quota.max,
      replicate_budget_usd: budget.budget,
      reserve_estimate_usd: num(period.reserve_estimate_usd_per_generation, DEFAULT_RESERVE_USD),
      alert_threshold_pct: threshold,
      paused: !!period.paused,
      paused_reason: period.paused_reason || '',
      status: period.status || 'abierto',
      is_test: !!period.is_test,
      last_recount_at: period.last_recount_at || '',
    },
    counters: {
      consumed: quota.used - num(counted.reserved_generations),
      reserved: num(counted.reserved_generations),
      used: quota.used,
      available: quota.available,
      max: quota.max,
      completed: num(counted.completed_generations),
      failed: num(counted.failed_generations),
      cancelled: num(counted.cancelled_generations),
      billable: num(counted.billable_generations),
      unknown_billing: num(counted.unknown_billing_generations),
      requests: num(counted.total_requests),
    },
    spend: {
      estimated_usd: num(counted.estimated_spend_usd),
      observed_usd: num(counted.observed_spend_usd),
      committed_usd: budget.committed,
      budget_usd: budget.budget,
      available_usd: budget.availableUsd,
      exhausted: budget.exhausted,
      observed_available: replicateEvents.some((event) => num(event.observed_cost_usd) > 0),
    },
    by_provider: byProvider,
    by_operation: byOperation,
    by_project: byProject,
    base44_credits: {
      exposed: false,
      generations: num(counted.aggregate.by_provider?.base44_native?.generations),
      note: 'La plataforma no expone el consumo de créditos de Base44 por generación. Se cuentan generaciones, no créditos, y no se convierten a dólares.',
    },
    alerts,
    history,
    limitations: [
      'La reserva se verifica después de escribirla: reduce la carrera entre solicitudes simultáneas, no la elimina. No se promete un límite absolutamente estricto.',
      'El presupuesto interno de Replicate es un tope de BID antes de enviar. No bloquea ni modifica la facturación de la cuenta de Replicate, y no se conoce su saldo real porque no hay integración que lo consulte.',
      'Los importes son estimaciones propias (segundos de cómputo × precio configurado) salvo que el proveedor reporte un costo en USD.',
    ],
  };
}
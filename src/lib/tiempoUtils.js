// Utilidades de tiempos por trabajo (SOLO admin). Reusa timestamps existentes en ServiceOrder:
// travel_start_time (Voy en camino), actual_start_time (Llegué / inicio), actual_end_time (Completado)
// y los campos precalculados travel_duration_minutes / work_duration_minutes.

export function formatMin(min) {
  if (min == null || min === undefined || isNaN(min) || min < 0) return "—";
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} h` : `${h} h ${rest} min`;
}

function diffMin(a, b) {
  if (!a || !b) return null;
  const d = new Date(b).getTime() - new Date(a).getTime();
  if (isNaN(d) || d < 0) return null;
  return Math.round(d / 60000);
}

// Devuelve { traslado, duracion } en minutos (o null si falta dato).
export function getOrderTiempos(order) {
  if (!order) return { traslado: null, duracion: null };
  const traslado =
    order.travel_duration_minutes != null && order.travel_duration_minutes !== undefined
      ? order.travel_duration_minutes
      : diffMin(order.travel_start_time, order.actual_start_time);
  const duracion =
    order.work_duration_minutes != null && order.work_duration_minutes !== undefined
      ? order.work_duration_minutes
      : diffMin(order.actual_start_time, order.actual_end_time);
  return { traslado, duracion };
}

// Formato compacto para encabezados: "Traslado: 22 min · Servicio: 1 h 40 min"
export function formatTiemposLine(order) {
  const { traslado, duracion } = getOrderTiempos(order);
  return `Traslado: ${formatMin(traslado)} · Servicio: ${formatMin(duracion)}`;
}

// Agrega un valor (no nulo) a un acumulador de stats.
function pushValue(acc, val) {
  if (val == null || val === undefined || isNaN(val) || val < 0) return;
  acc.sum += val;
  acc.count += 1;
  if (acc.min == null || val < acc.min) acc.min = val;
  if (acc.max == null || val > acc.max) acc.max = val;
}

function newStat() {
  return { sum: 0, count: 0, min: null, max: null, trabajos: 0 };
}

// Agrupa órdenes por una función key y calcula promedio/min/máx de traslado y duración.
export function aggregateBy(orders, keyFn) {
  const groups = {};
  for (const o of orders) {
    const { traslado, duracion } = getOrderTiempos(o);
    // Solo contar trabajos con al menos un tiempo medido
    if (traslado == null && duracion == null) continue;
    const key = keyFn(o) || "Sin dato";
    if (!groups[key]) groups[key] = { traslado: newStat(), duracion: newStat() };
    groups[key].trabajos += 1;
    pushValue(groups[key].traslado, traslado);
    pushValue(groups[key].duracion, duracion);
  }
  return Object.entries(groups)
    .map(([key, g]) => ({
      key,
      trabajos: g.trabajos,
      trasladoProm: g.traslado.count ? g.traslado.sum / g.traslado.count : null,
      trasladoMin: g.traslado.min,
      trasladoMax: g.traslado.max,
      trasladoN: g.traslado.count,
      duracionProm: g.duracion.count ? g.duracion.sum / g.duracion.count : null,
      duracionMin: g.duracion.min,
      duracionMax: g.duracion.max,
      duracionN: g.duracion.count,
    }))
    .sort((a, b) => (b.trabajos || 0) - (a.trabajos || 0));
}
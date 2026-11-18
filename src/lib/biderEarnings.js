import { SPEC_LABELS } from "@/lib/biderStages";

const SPEC_BY_LABEL = {};
Object.entries(SPEC_LABELS).forEach(([v, l]) => { SPEC_BY_LABEL[l.toLowerCase()] = v; });

// Construye un mapa serviceId -> category_name
export function buildSvcCat(services) {
  const m = {};
  (services || []).forEach(s => { if (s.id) m[s.id] = s.category_name || ""; });
  return m;
}

// Calcula el pago del técnico para una orden (base_rate o specialty override).
// Respeta el doble ciego: solo devuelve lo que gana el técnico, nunca el precio al cliente.
export function earnedForOrder(order, technician, svcCat) {
  const baseRate = technician?.base_rate ?? 0;
  const rates = {};
  (technician?.specialty_rates || []).forEach(r => { rates[r.service] = r.rate; });
  const svc = order.services?.[0];
  let specialty = null;
  if (svc?.service_id && svcCat[svc.service_id]) {
    specialty = SPEC_BY_LABEL[(svcCat[svc.service_id] || "").toLowerCase()];
  }
  if (specialty && rates[specialty] > 0) return rates[specialty];
  return baseRate;
}

// Suma el pago del técnico por las órdenes completadas cuyo service_date coincide con `date`.
// Estados en los que el bider ya cerró su parte y su pago está liberado:
// completado (cierre normal), esperando_confirmacion (técnico cerró, espera al
// cliente) y con_observaciones (cliente reportó problema — el bider ya hizo su
// trabajo). El pago NUNCA depende de la firma del cliente.
const BIDER_PAYABLE = new Set(["completado", "esperando_confirmacion", "con_observaciones"]);
export function isBiderPayable(order) { return BIDER_PAYABLE.has(order?.status); }

export function earnedForDay(orders, technician, svcCat, date) {
  return (orders || [])
    .filter(o => BIDER_PAYABLE.has(o.status) && o.service_date === date)
    .reduce((s, o) => s + earnedForOrder(o, technician, svcCat), 0);
}

// ── Modelo de pago por JORNADA (día completo / medio día) ──────────────────────
// El bider cobra por DÍA trabajado, no por trabajo. Doble ciego: solo usa su tarifa
// de jornada (tarifa_dia_completo / tarifa_medio_dia), nunca el precio al cliente.
export const JORNADAS = {
  jornada_completa: { hours: 9, label: "Jornada completa", short: "día completo" },
  media_jornada: { hours: 5, label: "Media jornada", short: "medio día" },
};

// Tarifa del bider según la jornada. Reusa las tarifas del perfil; fallback a base_rate.
export function dayRate(technician, shift) {
  const t = technician || {};
  if (shift === "media_jornada") {
    return Number(t.tarifa_medio_dia) > 0 ? Number(t.tarifa_medio_dia) : Number(t.base_rate || 0);
  }
  return Number(t.tarifa_dia_completo) > 0 ? Number(t.tarifa_dia_completo) : Number(t.base_rate || 0);
}

// Determina la jornada de un día a partir de las órdenes asignadas ese día.
// Regla: media_jornada solo si TODAS las órdenes del día son media_jornada;
// si alguna es jornada_completa (o no tiene shift), el día es jornada completa.
export function shiftForDay(orders, date) {
  const dayOrders = (orders || []).filter(o => dateForOrder(o) === date && o.status !== "cancelado");
  if (!dayOrders.length) return "jornada_completa";
  const allMedia = dayOrders.every(o => (o.shift || "jornada_completa") === "media_jornada");
  return allMedia ? "media_jornada" : "jornada_completa";
}

// Pago del día para una fecha específica (según jornada asignada ese día).
// No depende de completion: refleja lo que le toca por el día.
export function dayPayForDate(orders, technician, date) {
  const dayOrders = (orders || []).filter(o => dateForOrder(o) === date && o.status !== "cancelado");
  if (!dayOrders.length) return 0;
  return dayRate(technician, shiftForDay(orders, date));
}

// Ganancias por DÍA: agrupa órdenes completadas por fecha; un pago por día.
// Devuelve [{ date, pay, shift, count }] ordenado desc por fecha.
export function earnedByDay(orders, technician) {
  const byDate = {};
  (orders || []).forEach(o => {
    if (!BIDER_PAYABLE.has(o.status)) return;
    const d = dateForOrder(o);
    if (!d) return;
    if (!byDate[d]) byDate[d] = [];
    byDate[d].push(o);
  });
  return Object.keys(byDate).sort((a, b) => b.localeCompare(a)).map(date => {
    const allForDate = (orders || []).filter(o => dateForOrder(o) === date && o.status !== "cancelado");
    const shift = shiftForDay(allForDate, date);
    return { date, pay: dayRate(technician, shift), shift, count: byDate[date].length };
  });
}

// Suma de ganancias por jornada en un rango [from, to] (fechas ISO yyyy-mm-dd).
export function earnedByDayRange(orders, technician, from, to) {
  return earnedByDay(orders, technician)
    .filter(d => (!from || d.date >= from) && (!to || d.date <= to))
    .reduce((s, d) => s + d.pay, 0);
}

// Fecha efectiva de una orden (service_date o primer fecha asignada vía OpAssignment).
export function dateForOrder(o) {
  if (o.service_date) return o.service_date;
  const dates = o.bider_assign_dates || [];
  return dates[0] || "";
}

// Formatea minutos como duración legible: "45 min", "1h 20m", "2h".
export function formatDuration(minutes) {
  if (minutes == null || isNaN(minutes) || minutes < 0) return null;
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest > 0 ? `${h}h ${rest}m` : `${h}h`;
}
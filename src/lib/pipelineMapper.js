// ── 7 Etapas Unificadas del Pipeline ─────────────────────────────────────────
// El mapeo es SOLO para mostrar. No cambia el dato guardado en PipelineLead ni ServiceOrder.

export const UNIFIED_STAGES = [
  { key: "nuevo",       label: "Nuevo",       num: 1, borderColor: "#013144" },
  { key: "cotizado",    label: "Cotizado",    num: 2, borderColor: "#013144" },
  { key: "agendado",    label: "Agendado",    num: 3, borderColor: "#013144" },
  { key: "en_camino",   label: "En camino",   num: 4, borderColor: "#C2410C" },
  { key: "en_servicio", label: "En servicio", num: 5, borderColor: "#013144" },
  { key: "completado",  label: "Completado",  num: 6, borderColor: "#013144" },
];

export const CANCELADO = { key: "cancelado", label: "Cancelado", borderColor: "#991B1B" };
export const REVISAR   = { key: "revisar",   label: "Revisar",   borderColor: "#C2410C" };

export const ALL_COLUMNS = [...UNIFIED_STAGES, CANCELADO, REVISAR];

// Etapas a las que un lead puede moverse (las que tienen equivalente en PipelineLead.stage)
export const LEAD_MOVABLE_STAGES = [
  ...UNIFIED_STAGES.filter(s => ["nuevo", "cotizado", "agendado", "en_servicio", "completado"].includes(s.key)),
  CANCELADO,
];

// ── Mapeo de etapas (solo display) ────────────────────────────────────────────
const LEAD_STAGE_MAP = {
  leads: "nuevo",
  cotizados: "cotizado",
  programados: "agendado",
  en_ejecucion: "en_servicio",
  completados: "completado",
  perdidos: "cancelado",
};

const LEAD_STAGE_REVERSE = Object.entries(LEAD_STAGE_MAP).reduce(
  (acc, [k, v]) => ({ ...acc, [v]: k }),
  {}
);

const ORDER_STAGE_MAP = {
  solicitado: "nuevo",
  confirmado: "agendado",
  tecnico_en_camino: "en_camino",
  en_proceso: "en_servicio",
  completado: "completado",
  cancelado: "cancelado",
};

export function mapLeadStage(stage) {
  return LEAD_STAGE_MAP[stage] || null;
}

export function mapOrderStage(status, paymentStatus) {
  return ORDER_STAGE_MAP[status] || null;
}

export function reverseMapLeadStage(unifiedStage) {
  return LEAD_STAGE_REVERSE[unifiedStage] || null;
}

const ORDER_STAGE_REVERSE = {
  nuevo: "solicitado",
  agendado: "confirmado",
  en_camino: "tecnico_en_camino",
  en_servicio: "en_proceso",
  completado: "completado",
  cancelado: "cancelado",
};

export function reverseMapOrderStage(unifiedStage) {
  return ORDER_STAGE_REVERSE[unifiedStage] || null;
}

export const ORDER_MOVABLE_STAGES = [
  ...UNIFIED_STAGES.filter(s => ["nuevo", "agendado", "en_camino", "en_servicio", "completado"].includes(s.key)),
  CANCELADO,
];

// ── Constructor de items unificados ──────────────────────────────────────────
// Deduplica: si un PipelineLead tiene linked_order_id, lo omite (el ServiceOrder lo representa).
// No pierde registros: los que no mapean van a "revisar".
export function buildUnifiedItems(leads, orders, opProjects, cotizacionesByLead) {
  const projectByOrderId = {};
  (opProjects || []).filter(Boolean).forEach(p => {
    if (p.order_id) projectByOrderId[p.order_id] = p;
  });

  // Map: order.id → lead.id (para buscar OpProject creado desde el lead original)
  const leadIdByOrderId = {};
  (leads || []).filter(Boolean).forEach(lead => {
    if (lead.linked_order_id) leadIdByOrderId[lead.linked_order_id] = lead.id;
  });

  const items = [];

  // PipelineLeads sin orden vinculada (los que tienen orden son representados por el ServiceOrder)
  (leads || []).filter(Boolean).forEach(lead => {
    if (lead.linked_order_id) return;
    const unifiedStage = mapLeadStage(lead.stage);
    // Cotizaciones del lead (para etiqueta de borrador + conteo + vigente).
    const cots = (cotizacionesByLead && cotizacionesByLead[lead.id]) || [];
    const borradorCot = cots.find(c => c.status === "borrador") || null;
    const vigenteCot = cots.find(c => c.status === "activa") || null;
    const cotizacionesCount = cots.filter(c => ["borrador", "activa", "aceptada"].includes(c.status)).length;
    items.push({
      id: `lead_${lead.id}`,
      type: "lead",
      recordId: lead.id,
      folio: lead.folio,
      clientName: lead.client_name,
      phone: lead.client_phone,
      email: lead.client_email,
      address: lead.address,
      addressInterior: lead.address_interior,
      lat: lead.lat,
      lng: lead.lng,
      serviceType: lead.service_type,
      source: lead.source,
      amount: lead.estimated_amount,
      assignedTo: lead.assigned_bider,
      serviceDate: lead.service_date,
      serviceTime: lead.service_time,
      notes: lead.notes,
      createdDate: lead.created_date,
      stageEnteredAt: lead.stage_entered_at,
      unifiedStage: unifiedStage || "revisar",
      rawStage: lead.stage,
      cotizacionAceptada: !!lead.cotizacion_aceptada,
      hasOpProject: !!projectByOrderId[lead.id],
      opProjectId: projectByOrderId[lead.id]?.id,
      borradorCot,
      cotizacionesCount,
      vigenteCot,
      raw: lead,
    });
  });

  // ServiceOrders
  (orders || []).filter(Boolean).forEach(order => {
    const unifiedStage = mapOrderStage(order.status, order.payment_status);
    const opProject = projectByOrderId[order.id] || projectByOrderId[leadIdByOrderId[order.id]];
    items.push({
      id: `order_${order.id}`,
      type: "order",
      recordId: order.id,
      folio: null,
      clientName: order.client_name,
      phone: order.client_phone,
      email: order.client_email,
      address: order.service_address,
      addressInterior: null,
      lat: order.service_lat,
      lng: order.service_lng,
      serviceType: order.services?.[0]?.service_name || null,
      source: null,
      amount: order.total_price,
      assignedTo: order.technician_name,
      serviceDate: order.service_date,
      serviceTime: order.service_time,
      notes: order.notes,
      createdDate: order.created_date,
      stageEnteredAt: null,
      unifiedStage: unifiedStage || "revisar",
      rawStage: order.status,
      leadId: leadIdByOrderId[order.id] || null,
      hasOpProject: !!opProject,
      opProjectId: opProject?.id,
      esPrueba: !!order.es_prueba,
      cuponCodigo: order.cupon_codigo || null,
      raw: order,
    });
  });

  return items;
}

// ── Catálogos compartidos ────────────────────────────────────────────────────
export const SERVICE_TYPES = [
  { value: "plomeria",            label: "Plomería" },
  { value: "electricidad",        label: "Electricidad" },
  { value: "pintura",             label: "Pintura" },
  { value: "impermeabilizacion",  label: "Impermeabilización" },
  { value: "carpinteria",         label: "Carpintería" },
  { value: "cerrajeria",          label: "Cerrajería" },
  { value: "mantenimiento_general", label: "Mantenimiento General" },
  { value: "otro",                label: "Otro" },
];

export const SOURCES = [
  { value: "instagram", label: "Instagram" },
  { value: "facebook",  label: "Facebook" },
  { value: "referido",  label: "Referido" },
  { value: "web",       label: "Sitio web" },
  { value: "llamada",   label: "Llamada directa" },
  { value: "otro",      label: "Otro" },
];

export function serviceLabel(val) {
  return SERVICE_TYPES.find(s => s.value === val)?.label || val || "—";
}

export function sourceLabel(val) {
  return SOURCES.find(s => s.value === val)?.label || val || "—";
}

export function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "2-digit" });
}

// ── Limpieza ADITIVA al regresar (regresión) a una etapa anterior ──────────────
// SOLO limpia la CONFIG de avance (asignación, agenda, timestamps de transición).
// NO toca datos permanentes (cliente, servicio, cotización, evidencia, historial).
// Devuelve {} si no hay regresión (no rompe el flujo hacia adelante).

// Orden numérico de etapas del flujo principal (solo para detectar regresión).
const ORDER_STAGE_NUM = { solicitado: 1, confirmado: 3, tecnico_en_camino: 4, en_proceso: 4, completado: 5 };
const LEAD_STAGE_NUM = { leads: 1, cotizados: 2, programados: 3, en_ejecucion: 4, completados: 5 };

// Para ServiceOrder: limpia según qué tan atrás regresó.
export function orderRegressionCleanup(oldStatus, newStatus) {
  const oldN = ORDER_STAGE_NUM[oldStatus];
  const newN = ORDER_STAGE_NUM[newStatus];
  if (!oldN || !newN || newN >= oldN) return {};
  const clean = {};
  if (newN < 3) {
    // Antes de "Agendado": quita técnico y agenda (queda "por asignar" / "por agendar").
    clean.technician_id = "";
    clean.technician_name = "";
    clean.service_date = "";
    clean.service_time = "";
    // También resetea el acuse de recibo del (ex)bider: ya no aplica a esa asignación.
    clean.assignment_notified_at = "";
    clean.assignment_seen_at = "";
    clean.assignment_confirmed_at = "";
    clean.assignment_escalated_at = "";
    clean.assignment_notify_count = 0;
    clean.assignment_channels = [];
  }
  if (newN < 4) {
    // Antes de "En servicio": limpia timestamps de transición (en camino / llegó).
    clean.travel_start_time = "";
    clean.actual_start_time = "";
    clean.actual_end_time = "";
    clean.travel_duration_minutes = null;
    clean.work_duration_minutes = null;
    clean.technician_lat_start = null;
    clean.technician_lng_start = null;
    clean.client_notified_en_camino = false;
    clean.client_notified_llego = false;
  }
  return clean;
}

// Para PipelineLead: limpia asignación y agenda al regresar antes de "Agendado".
export function leadRegressionCleanup(oldStage, newStage) {
  const oldN = LEAD_STAGE_NUM[oldStage];
  const newN = LEAD_STAGE_NUM[newStage];
  if (!oldN || !newN || newN >= oldN) return {};
  if (newN < 3) {
    return { assigned_bider: "", technician_id: "", service_date: "", service_time: "" };
  }
  return {};
}
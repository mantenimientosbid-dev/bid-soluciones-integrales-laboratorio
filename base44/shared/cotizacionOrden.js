// Lógica compartida para crear/recuperar la ServiceOrder ligada a una cotización.
// Reusada por aceptarCotizacion y agendarInicioServicio (no duplicar).

export const SERVICE_TYPE_LABEL = {
  plomeria: "Plomería",
  electricidad: "Electricidad",
  pintura: "Pintura",
  impermeabilizacion: "Impermeabilización",
  carpinteria: "Carpintería",
  cerrajeria: "Cerrajería",
  mantenimiento_general: "Mantenimiento General",
  otro: "Servicio",
};

// Valida vigencia: quote_date + vigencia_days >= hoy.
export function isVigente(cot) {
  if (!cot.quote_date) return true;
  const vig = cot.vigencia_days ?? 7;
  const qd = new Date(cot.quote_date + "T00:00:00");
  const exp = new Date(qd.getTime() + vig * 24 * 60 * 60 * 1000);
  const today = new Date(new Date().toDateString());
  return exp >= today;
}

// Crea la ServiceOrder (idempotente) a partir de la cotización + lead si existe.
// Reusa el patrón de syncPipelineToOrders sin duplicar.
export async function ensureOrderFromCotizacion(base44, cot) {
  // 1) ¿Ya liga un lead con orden existente?
  let lead = null;
  if (cot.lead_id) {
    try {
      const leads = await base44.asServiceRole.entities.PipelineLead.filter({ id: cot.lead_id });
      lead = leads?.[0] || null;
    } catch (_) { lead = null; }
  }
  if (lead?.linked_order_id) {
    // El lead ya tiene orden (p.ej. el admin agendó desde el Pipeline): reutilizarla
    // y ligarla a la cotización si faltaba, sin duplicar orden.
    try {
      if (cot.id && !cot.linked_order_id) {
        await base44.asServiceRole.entities.Cotizacion.update(cot.id, { linked_order_id: lead.linked_order_id });
      }
    } catch (_) { /* no bloqueante */ }
    return { order_id: lead.linked_order_id, lead };
  }

  // 2) ¿La cotización ya tenía una orden ligada (aceptación previa)?
  if (cot.linked_order_id) {
    try {
      const existing = await base44.asServiceRole.entities.ServiceOrder.get(cot.linked_order_id);
      if (existing) return { order_id: cot.linked_order_id, lead };
    } catch (_) { /* orden inexistente, caer a creación */ }
  }

  const serviceName = cot.service_label || SERVICE_TYPE_LABEL[cot.service_type] || "Servicio";
  const total = Number(cot.total ?? 0) || 0;

  const newOrder = await base44.asServiceRole.entities.ServiceOrder.create({
    client_name: cot.client_name || "",
    client_email: cot.client_email || "",
    client_phone: cot.client_phone || "",
    service_address: lead?.address ? (lead.address_interior ? `${lead.address} (Int. ${lead.address_interior})` : lead.address) : "",
    service_lat: lead?.lat ?? null,
    service_lng: lead?.lng ?? null,
    service_date: lead?.service_date || "",
    service_time: lead?.service_time || "",
    technician_name: lead?.assigned_bider || "",
    technician_id: lead?.technician_id || "",
    services: [{
      service_id: cot.service_type || "otro",
      service_name: serviceName,
      price: total,
      tokens: 1,
    }],
    total_price: total,
    total_tokens: 1,
    status: "solicitado",
    payment_status: "pendiente",
    notes: `Orden generada al agendar cotización ${cot.folio || cot.id}.`,
  });

  // Liga orden a la cotización y, si hay lead, también al lead. NO avanza la etapa:
  // la etapa se avanza a "programados" solo al confirmar la agenda (fecha + hora real).
  try {
    await base44.asServiceRole.entities.Cotizacion.update(cot.id, { linked_order_id: newOrder.id });
  } catch (_) { /* no bloqueante */ }
  if (lead) {
    try {
      await base44.asServiceRole.entities.PipelineLead.update(lead.id, {
        linked_order_id: newOrder.id,
      });
    } catch (_) { /* no bloqueante */ }
  }

  return { order_id: newOrder.id, lead };
}
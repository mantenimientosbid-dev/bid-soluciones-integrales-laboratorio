import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const SERVICE_TYPE_LABEL = {
  plomeria: "Plomería",
  electricidad: "Electricidad",
  pintura: "Pintura",
  impermeabilizacion: "Impermeabilización",
  carpinteria: "Carpintería",
  cerrajeria: "Cerrajería",
  mantenimiento_general: "Mantenimiento General",
  otro: "Servicio",
};

async function ensureOrder(base44, lead) {
  // Si ya tiene orden vinculada, la devolvemos
  if (lead.linked_order_id) return lead.linked_order_id;

  const serviceName = SERVICE_TYPE_LABEL[lead.service_type] || "Servicio";
  const newOrder = await base44.asServiceRole.entities.ServiceOrder.create({
    client_name: lead.client_name || "",
    client_email: lead.client_email || "sin-email@bid.mx",
    client_phone: lead.client_phone || "",
    service_address: lead.address ? (lead.address_interior ? `${lead.address} (Int. ${lead.address_interior})` : lead.address) : "",
    service_lat: lead.lat ?? null,
    service_lng: lead.lng ?? null,
    service_date: lead.service_date || new Date().toISOString().split("T")[0],
    service_time: lead.service_time || "",
    technician_name: lead.assigned_bider || "",
    technician_id: lead.technician_id || "",
    services: [{
      service_id: lead.service_type || "otro",
      service_name: serviceName,
      price: lead.estimated_amount || 0,
      tokens: 1,
    }],
    total_price: lead.estimated_amount || 0,
    total_tokens: 1,
    status: "confirmado",
    payment_status: "pendiente",
    notes: `Orden generada desde Pipeline (${lead.folio || lead.id}).\n${lead.notes || ""}`.trim(),
  });

  // Vincular orden al lead (best-effort)
  try {
    await base44.asServiceRole.entities.PipelineLead.update(lead.id, {
      linked_order_id: newOrder.id,
    });
  } catch (_) { /* si falla el link, no bloqueamos */ }

  return newOrder.id;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();
    const { event, data, old_data } = payload;

    if (event?.type !== "update") {
      return Response.json({ ok: true, skipped: "not an update event" });
    }

    const lead = data;
    const prevStage = old_data?.stage;
    const newStage = lead?.stage;

    if (!lead?.id || prevStage === newStage) {
      return Response.json({ ok: true, skipped: "no stage change" });
    }

    // ── programados (Agendado) → crear ServiceOrder si no existe y reflejar la etapa ──
    if (newStage === "programados") {
      const orderId = await ensureOrder(base44, lead);
      // Reflejar en la orden la etapa (Agendado) y el bider asignado (technician_id + name).
      // Setear technician_id dispara la notificación automática al bider (notifyOrderStatus, rama
      // "TÉCNICO ASIGNADO") SOLO si realmente cambió respecto al valor previo (anti-duplicado).
      // No toca evidencia ni pago.
      try {
        const order = await base44.asServiceRole.entities.ServiceOrder.get(orderId);
        if (order) {
          const update = {};
          if (order.status !== "confirmado") update.status = "confirmado";
          if (lead.technician_id && order.technician_id !== lead.technician_id) update.technician_id = lead.technician_id;
          if (lead.assigned_bider && order.technician_name !== lead.assigned_bider) update.technician_name = lead.assigned_bider;
          if (Object.keys(update).length > 0) {
            await base44.asServiceRole.entities.ServiceOrder.update(orderId, update);
          }
        }
      } catch (_) { /* no bloqueamos si no se puede leer la orden */ }
      return Response.json({ ok: true, action: "order_ensured", order_id: orderId });
    }

    // ── en_ejecucion → crear orden si no existe y marcar en_proceso ───────────
    if (newStage === "en_ejecucion") {
      const orderId = await ensureOrder(base44, lead);
      await base44.asServiceRole.entities.ServiceOrder.update(orderId, { status: "en_proceso" });
      return Response.json({ ok: true, action: "order_en_proceso", order_id: orderId });
    }

    // ── completados → crear orden si no existe y marcarla completada ──────────
    if (newStage === "completados") {
      const orderId = await ensureOrder(base44, { ...lead, linked_order_id: lead.linked_order_id });
      await base44.asServiceRole.entities.ServiceOrder.update(orderId, {
        status: "completado",
        payment_status: "pagado",
      });
      return Response.json({ ok: true, action: "order_completado", order_id: orderId });
    }

    // ── perdidos → cancelar ServiceOrder si existe ────────────────────────────
    if (newStage === "perdidos" && lead.linked_order_id) {
      await base44.asServiceRole.entities.ServiceOrder.update(lead.linked_order_id, {
        status: "cancelado",
      });
      return Response.json({ ok: true, action: "order_cancelled" });
    }

    return Response.json({ ok: true, skipped: "no matching transition" });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
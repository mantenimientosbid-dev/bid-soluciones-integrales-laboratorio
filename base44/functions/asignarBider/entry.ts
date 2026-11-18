import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Asigna (o reasigna) un bider a una orden confirmada. SOLO admin o arquitecto.
// Registra historial con firma. El aviso al bider lo dispara la automatización
// existente notifyOrderStatus (sobre ServiceOrder.update al cambiar technician_id),
// por lo que aquí NO se duplica el correo al técnico.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { order_id, technician_id, signature_url, shift } = body || {};
    if (!order_id || !technician_id) {
      return Response.json({ error: "order_id y technician_id requeridos" }, { status: 400 });
    }
    // Jornada asignada al bider para el día (define su pago del día). Aditivo, default completo.
    const jornada = shift === "media_jornada" ? "media_jornada" : "jornada_completa";
    if (!signature_url || typeof signature_url !== "string") {
      return Response.json({ error: "Firma requerida para respaldar la decisión" }, { status: 400 });
    }

    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id).catch(() => null);
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ id: technician_id }).catch(() => []);
    const tech = techs?.[0] || null;
    if (!tech) return Response.json({ error: "Técnico no encontrado" }, { status: 404 });

    const previousTechId = order.technician_id || "";
    const action = previousTechId && previousTechId !== technician_id ? "reasignar" : "asignar";

    // Actualiza la orden → dispara la automatización notifyOrderStatus (aviso al bider).
    // Registra la jornada asignada (define el pago del día del bider; doble ciego).
    await base44.asServiceRole.entities.ServiceOrder.update(order_id, {
      technician_id: tech.id,
      technician_name: tech.name,
      shift: jornada,
    });

    // Folio desde la cotización ligada.
    let folio = "";
    try {
      const cots = await base44.asServiceRole.entities.Cotizacion.filter({ linked_order_id: order_id }).catch(() => []);
      folio = cots?.[0]?.folio || "";
    } catch (_) {}

    // Historial + firma que respalda la decisión.
    await base44.asServiceRole.entities.AsignacionHistorial.create({
      order_id,
      folio,
      technician_id: tech.id,
      technician_name: tech.name,
      assigned_by_user_id: acc.userId || "",
      assigned_by_name: acc.name || "",
      assigned_by_role: acc.role || "admin",
      signature_url,
      action,
      date: new Date().toISOString(),
    });

    return Response.json({ ok: true, action, technician: tech.name, folio });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
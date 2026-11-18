import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { generatePostServicio } from '../../shared/postServicio.js';
import { notificarAdminObservaciones } from '../../shared/cierreCliente.js';

// CONFIRMACIÓN DEL CIERRE POR EL CLIENTE (desde su portal).
// El cliente confirma punto por punto el checklist del técnico y firma.
// - Si TODO está bien → status = completado + genera documento con DOS firmas.
// - Si algo NO quedó bien → status = con_observaciones + avisa al admin/arquitecto.
// DOBLE CIEGO: el cliente nunca ve pago del técnico, costos ni margen.
// El pago del bider YA se liberó cuando el técnico cerró su parte (no depende de esto).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const {
      order_id,
      checklist_confirmations = [],
      signature_url,
      signature_name,
      observations = "",
      observation_photos = [],
    } = body || {};

    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });
    if (!signature_url) return Response.json({ error: "Falta la firma del cliente" }, { status: 400 });

    // Validar que la orden pertenece al usuario
    const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id).catch(() => null);
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
    if (order.client_email !== user.email) {
      return Response.json({ error: "No autorizado: esta orden no pertenece a tu cuenta" }, { status: 403 });
    }

    // Solo se puede confirmar si está en esperando_confirmacion
    if (order.status !== "esperando_confirmacion") {
      return Response.json({ error: "Esta orden no está esperando tu confirmación" }, { status: 400 });
    }

    const sr = base44.asServiceRole;
    const now = new Date().toISOString();

    // ¿El cliente reportó que algo NO quedó bien?
    const hasProblems = (checklist_confirmations || []).some(c => c.client_answer === "No") || (observations && observations.trim().length > 0);

    if (hasProblems) {
      // CON OBSERVACIONES — no cerrar, avisar al admin
      await sr.entities.ServiceOrder.update(order_id, {
        status: "con_observaciones",
        client_checklist_confirmations: checklist_confirmations,
        client_observations: observations || "",
        client_observation_photos: observation_photos || [],
        client_signed_by: signature_name || user.full_name || user.email,
        client_signature_url: signature_url,
        client_confirmed_at: now,
      });

      // Actualizar WorkProof
      try {
        const wps = await sr.entities.WorkProof.filter({ order_id });
        if (wps?.[0]) await sr.entities.WorkProof.update(wps[0].id, { client_confirmation_status: "con_observaciones" });
      } catch (_) {}

      // Recargar orden actualizada y notificar
      const updated = await sr.entities.ServiceOrder.get(order_id).catch(() => order);
      await notificarAdminObservaciones(base44, updated);

      return Response.json({
        ok: true,
        status: "con_observaciones",
        message: "Tu observación fue enviada al equipo de BID. Te contactaremos para resolverlo.",
      });
    }

    // TODO BIEN → completado
    await sr.entities.ServiceOrder.update(order_id, {
      status: "completado",
      client_checklist_confirmations: checklist_confirmations,
      client_observations: "",
      client_observation_photos: [],
      client_signed_by: signature_name || user.full_name || user.email,
      client_signature_url: signature_url,
      client_confirmed_at: now,
    });

    // Actualizar WorkProof
    try {
      const wps = await sr.entities.WorkProof.filter({ order_id });
      if (wps?.[0]) await sr.entities.WorkProof.update(wps[0].id, { client_confirmation_status: "confirmada" });
    } catch (_) {}

    // Generar documento de cierre con las DOS firmas (técnico on-site + cliente remota)
    try {
      await generatePostServicio(base44, {
        order_id,
        generated_by_name: "Sistema (confirmación del cliente)",
        client_signature_url: signature_url,
        client_signed_by: signature_name || user.full_name || user.email,
        client_signed_at: now,
      });
    } catch (e) {
      console.log("[confirmarCierreCliente] post-servicio error:", e?.message || e);
    }

    return Response.json({
      ok: true,
      status: "completado",
      message: "¡Gracias por confirmar! Tu servicio quedó cerrado.",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al confirmar el cierre" }, { status: 500 });
  }
});
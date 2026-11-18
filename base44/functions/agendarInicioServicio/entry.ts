import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { ensureOrderFromCotizacion } from '../../shared/cotizacionOrden.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { generateConfirmation } from '../../shared/confirmacionServicio.js';
import { generarCronogramaAutoLogic } from '../../shared/cronogramaAuto.js';
import { generarSolicitudesLogic } from '../../shared/solicitudCotizacion.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";
const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
import { APP_BASE_URL } from '../../shared/appUrls.js';

const APP_BIDER = `${APP_BASE_URL}/bider/dashboard`;

// El CLIENTE agenda el INICIO de su servicio (fecha + hora) para una cotización
// aceptada/firmada. Reusa los campos existentes de ServiceOrder (service_date,
// service_time) y la deja en "Agendado" (status confirmado → etapa "agendado").
// Acepta order_id directo o cotizacion_token (crea/líga la orden si hace falta,
// idempotente). SIN gate de pago: el cliente puede agendar con anticipo pendiente.
// Dispara la notificación al BIDER asignado (correo + link WhatsApp + registro
// in-app); si no hay bider, avisa al ADMIN (al asignar, notifyOrderStatus avisa al
// bider). Anti-duplicado: solo notifica si la fecha/hora cambió. Fail-closed.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { order_id, cotizacion_token, service_date, service_time } = body || {};
    if ((!order_id && !cotizacion_token) || !service_date || !service_time) {
      return Response.json({ error: "Falta order_id/cotizacion_token, service_date o service_time" }, { status: 400 });
    }

    let user = null;
    try { user = await base44.auth.me(); } catch (_) { user = null; }
    if (!user || !user.email) {
      return Response.json({ error: "Autenticación requerida" }, { status: 401 });
    }

    const sr = base44.asServiceRole;
    const norm = (s) => (s || "").trim().toLowerCase();

    // Resolver el id de orden: directo, o desde la cotización (crea/líga si hace falta).
    let resolvedOrderId = order_id || "";
    if (!resolvedOrderId && cotizacion_token) {
      const found = await sr.entities.Cotizacion.filter({ token: cotizacion_token }).catch(() => []);
      const cot = found?.[0] || null;
      if (!cot) return Response.json({ error: "Cotización no encontrada" }, { status: 404 });
      if (cot.status !== "aceptada") return Response.json({ error: "La cotización no está aceptada" }, { status: 400 });
      // LIGAR CUENTA: la cotización pertenece al cliente si coincide el email O si ya
      // firmó logueado con esta cuenta (accepted_by_user_id). Así, un typo del admin en
      // el correo no bloquea el agendado de quien ya firmó con su cuenta.
      const ownsCot = (cot.accepted_by_user_id && cot.accepted_by_user_id === user.id) ||
        (cot.client_email && norm(cot.client_email) === norm(user.email));
      if (!ownsCot) {
        return Response.json({ error: "Esta cotización no pertenece a tu cuenta" }, { status: 403 });
      }
      const r = await ensureOrderFromCotizacion(base44, cot);
      resolvedOrderId = r?.order_id || "";
      // LIGAR CUENTA: si el email de la cotización difiere del de la cuenta logueada
      // (typo del admin) pero el cliente firmó con esta cuenta, usar el email real en
      // la orden para que quede vinculada a la cuenta (RLS read / Mis servicios).
      if (cot.accepted_by_user_id === user.id && cot.client_email &&
          norm(cot.client_email) !== norm(user.email)) {
        try {
          await sr.entities.ServiceOrder.update(resolvedOrderId, { client_email: user.email });
        } catch (_) { /* no bloqueante */ }
      }
    }
    if (!resolvedOrderId) return Response.json({ error: "No se pudo resolver la orden" }, { status: 400 });

    const order = await sr.entities.ServiceOrder.get(resolvedOrderId).catch(() => null);
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
    if (!order.client_email || norm(order.client_email) !== norm(user.email)) {
      return Response.json({ error: "Esta orden no pertenece a tu cuenta" }, { status: 403 });
    }
    if (["completado", "cancelado"].includes(order.status)) {
      return Response.json({ error: "Esta orden ya no se puede reagendar" }, { status: 400 });
    }

    const changed = order.service_date !== service_date || order.service_time !== service_time;

    // Guardar fecha/hora agendada (campos existentes) y dejar la orden en "Agendado".
    await sr.entities.ServiceOrder.update(resolvedOrderId, {
      service_date,
      service_time,
      status: "confirmado",
    });

    // Avanza el lead a "Agendado" (programados) con la fecha/hora REAL y limpia la
    // marca de "cotización aprobada" (ya no falta agendar). Fuente única de la
    // etapa: el PipelineLead. Se busca por linked_order_id (ruta canónica) Y, si
    // no aparece, por el lead_id de la cotización ligada a la orden (fallback:
    // cotizaciones BIDAI cuyo lead aún no tenía linked_order_id). Así el lead
    // SIEMPRE avanza al agendar el cliente, venga de la ruta que venga.
    try {
      let linkedLead = null;
      const byOrder = await sr.entities.PipelineLead.filter({ linked_order_id: resolvedOrderId });
      linkedLead = byOrder?.[0] || null;
      if (!linkedLead) {
        const cots = await sr.entities.Cotizacion.filter({ linked_order_id: resolvedOrderId }).catch(() => []);
        const cotLead = cots?.[0];
        if (cotLead?.lead_id) {
          const byId = await sr.entities.PipelineLead.filter({ id: cotLead.lead_id }).catch(() => []);
          linkedLead = byId?.[0] || null;
          // Reconectar: asegurar que el lead quede ligado a esta orden (futura
          // fuente única). Aditivo, no duplica.
          if (linkedLead) {
            await sr.entities.PipelineLead.update(linkedLead.id, { linked_order_id: resolvedOrderId }).catch(() => {});
          }
        }
      }
      if (linkedLead) {
        await sr.entities.PipelineLead.update(linkedLead.id, {
          stage: "programados",
          stage_entered_at: new Date().toISOString(),
          service_date,
          service_time,
          cotizacion_aceptada: false,
        });
      }
    } catch (_) { /* no bloqueante */ }

    if (!changed) {
      return Response.json({ ok: true, scheduled: true, service_date, service_time, notified: false, reason: "sin_cambios" });
    }

    // Confirmación de servicio: se genera (o actualiza si es reagendo) automáticamente
    // al agendar. Aditivo: reusa datos de la orden, no bloquea el flujo principal.
    try {
      await generateConfirmation(base44, { order_id: resolvedOrderId, generated_by_name: "Sistema (agendado)" });
    } catch (e) { console.log("[agendarInicioServicio] confirmación error:", e?.message || e); }

    // Cronograma automático: se genera en BORRADOR al agendar (el cliente ya firmó
    // su cotización y eligió su día de inicio). Aditivo: no bloquea el flujo principal.
    try {
      await generarCronogramaAutoLogic(base44, { order_id: resolvedOrderId, service_date });
    } catch (e) { console.log("[agendarInicioServicio] cronograma auto error:", e?.message || e); }

    // Cotización automática a proveedores: al confirmar (agendar), si el proyecto tiene
    // materiales y supera el monto mínimo configurado, se generan solicitudes (una por
    // proveedor, solo con SUS materiales) y se manda correo automático. Aditivo, no bloquea.
    try {
      await generarSolicitudesLogic(base44, { order_id: resolvedOrderId, force: false, actor_name: "Sistema (agendado)" });
    } catch (e) { console.log("[agendarInicioServicio] solicitud cotizacion error:", e?.message || e); }

    const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicio";
    const fechaHora = `${service_date} ${service_time}`;

    let tech = null;
    if (order.technician_id) {
      const techs = await sr.entities.Technician.filter({ id: order.technician_id });
      tech = techs?.[0] || null;
    }

    // Aviso al ARQUITECTO/RESPONSABLE DE OBRA (correo, destinatario configurable en
    // OpSettings.notify_arquitecto_email). Anti-duplicado: solo en esta transición
    // (ya gated por `changed` arriba). Reusa sendGmail (mismo canal que aceptarCotizacion).
    try {
      const settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null;
      const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
      if (cfgArq) {
        let folio = "";
        try {
          const cots = await sr.entities.Cotizacion.filter({ linked_order_id: resolvedOrderId }).catch(() => []);
          folio = cots?.[0]?.folio || "";
        } catch (_) {}
        const arqSubject = `📅 Servicio agendado – ${order.client_name || ""} – ${fechaHora}`;
        const arqHTML = `<h2 style="color:${BID_NAVY}">Servicio agendado por el cliente</h2>
          <p><strong>Folio:</strong> ${folio || "(sin folio)"}</p>
          <p><strong>Cliente:</strong> ${order.client_name || ""}</p>
          <p><strong>Servicio:</strong> ${serviceNames}</p>
          <p><strong>Fecha/Hora:</strong> ${fechaHora}</p>
          <p><strong>Dirección:</strong> ${order.service_address || ""}</p>
          <p>Revisa el detalle en tu dashboard de responsable de obra.</p>`;
        const arqPlain = [
          `Servicio agendado por el cliente.`,
          `Folio: ${folio || "(sin folio)"}`,
          `Cliente: ${order.client_name || ""}`,
          `Servicio: ${serviceNames}`,
          `Fecha/Hora: ${fechaHora}`,
          `Dirección: ${order.service_address || ""}`,
          ``,
          `-- BID Soluciones Integrales`,
        ].join("\r\n");
        await sendGmail(base44, { to: cfgArq, subject: arqSubject, html: arqHTML, plainText: arqPlain });
      }
    } catch (e) { console.log("[agendarInicioServicio] arq notify error:", e?.message || e); }

    if (tech?.email) {
      // Correo al bider (reusa el patrón de aviso de notifyOrderStatus).
      await sr.integrations.Core.SendEmail({
        to: tech.email,
        from_name: "BID Soluciones Integrales",
        subject: `📅 Tienes un servicio agendado – ${fechaHora}`,
        body: `
          <div style="font-family:Montserrat,Arial,sans-serif;max-width:480px;margin:0 auto">
            <div style="background:${BID_NAVY};padding:18px;border-radius:12px 12px 0 0">
              <span style="color:${BID_GOLD};font-weight:800;letter-spacing:1px;font-size:18px">BID</span>
              <span style="color:#fff;font-size:12px;margin-left:8px">Soluciones Integrales</span>
            </div>
            <div style="background:#fff;padding:20px;border:1px solid #eee;border-top:none;border-radius:0 0 12px 12px">
              <p style="font-size:15px;color:#333;line-height:1.5;margin:0 0 14px">Hola <strong>${tech.name}</strong>, tienes un servicio <strong>agendado</strong> para <strong>${fechaHora}</strong>.</p>
              <div style="background:#FFF8E6;border:1px solid ${BID_GOLD};border-radius:10px;padding:12px;margin:14px 0">
                <p style="margin:0;font-size:13px;color:#333"><strong>Servicio:</strong> ${serviceNames}</p>
                <p style="margin:6px 0 0;font-size:13px;color:#333"><strong>Cliente:</strong> ${order.client_name || ""}</p>
                <p style="margin:6px 0 0;font-size:13px;color:#333"><strong>Dirección:</strong> ${order.service_address || ""}</p>
                <p style="margin:6px 0 0;font-size:13px;color:#333"><strong>Fecha/Hora:</strong> ${fechaHora}</p>
              </div>
              <p style="text-align:center;margin:18px 0 6px">
                <a href="${APP_BIDER}" style="background:${BID_NAVY};color:${BID_GOLD};padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:14px">Ver en mi app</a>
              </p>
              <p style="font-size:11px;color:#999;text-align:center;margin:0">BID Soluciones Integrales</p>
            </div>
          </div>
        `,
      }).catch(() => {});

      // WhatsApp: sin integración automática → guardamos link wa.me (reusa patrón existente).
      const waPhone = (tech.whatsapp || tech.phone || "").replace(/\D/g, "");
      if (waPhone) {
        const waText = encodeURIComponent(
          `Hola ${tech.name}, soy de BID Soluciones Integrales. Tienes un servicio AGENDADO:\n\n• Servicio: ${serviceNames}\n• Cliente: ${order.client_name || ""}\n• Fecha: ${service_date}\n• Hora: ${service_time}\n• Dirección: ${order.service_address || ""}\n\nMíralo en tu app: ${APP_BIDER}`
        );
        await sr.entities.AdminNotification.create({
          title: `💬 WhatsApp pendiente: ${tech.name} – servicio agendado`,
          message: `https://wa.me/${waPhone}?text=${waText}`,
          type: "alert",
          order_id: resolvedOrderId,
          client_name: `Técnico: ${tech.name}`,
          read: false,
        }).catch(() => {});
      }

      // Registro in-app del aviso al bider.
      await sr.entities.AdminNotification.create({
        title: `📅 Servicio agendado – ${order.client_name || ""}`,
        message: `Bider ${tech.name} notificado. ${serviceNames} · ${fechaHora}${order.service_address ? " · " + order.service_address : ""}`,
        type: "new_order",
        order_id: resolvedOrderId,
        client_name: order.client_name || "",
        read: false,
      }).catch(() => {});

      return Response.json({ ok: true, scheduled: true, service_date, service_time, notified: true, technician_assigned: true });
    }

    // Sin bider asignado → avisar al ADMIN para que asigne. Al asignar, la automatización
    // existente notifyOrderStatus (cambio de technician_id) dispara el aviso al bider.
    await sr.integrations.Core.SendEmail({
      to: ADMIN_EMAIL,
      from_name: "BID Soluciones",
      subject: `📅 Servicio agendado – falta asignar bider – ${order.client_name || ""}`,
      body: `
        <h2 style="color:${BID_NAVY}">Servicio agendado por el cliente</h2>
        <p><strong>Cliente:</strong> ${order.client_name || ""} (${order.client_email || ""})</p>
        <p><strong>Servicio:</strong> ${serviceNames}</p>
        <p><strong>Fecha/Hora:</strong> ${fechaHora}</p>
        <p><strong>Dirección:</strong> ${order.service_address || ""}</p>
        <p>Esta orden aún <strong>no tiene bider asignado</strong>. Asígnalo en el Pipeline (detalle de la orden → Bider) para que se le notifique automáticamente.</p>
      `,
    }).catch(() => {});

    await sr.entities.AdminNotification.create({
      title: `📅 Servicio agendado – falta asignar bider`,
      message: `${order.client_name || ""} · ${serviceNames} · ${fechaHora}${order.service_address ? " · " + order.service_address : ""}. Asigna un bider para notificarle.`,
      type: "new_order",
      order_id: resolvedOrderId,
      amount: order.total_price || 0,
      client_name: order.client_name || "",
      read: false,
    }).catch(() => {});

    return Response.json({ ok: true, scheduled: true, service_date, service_time, notified: true, technician_assigned: false });
  } catch (error) {
    return Response.json({ error: error.message || "Error al agendar" }, { status: 500 });
  }
});
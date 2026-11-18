import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { APP_BASE_URL, orderTrackingUrl } from '../../shared/appUrls.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { buildAvisoVisitaEmail } from '../../shared/bidEmailTemplates.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";
const APP_DOMAIN = APP_BASE_URL;
const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const FROM_NAME = "BID Soluciones Integrales";
const REPLY_TO = "mantenimientosbid@gmail.com";

/**
 * Avisa al CLIENTE de una orden cuando el técnico avanza el servicio.
 * eventType: "en_camino" | "llego". Usa el Design System de BID (bidEmailTemplates)
 * y se envía vía Gmail conectado (sendGmail) con versión texto plano (multipart).
 */
async function notifyClientOnStatus(base44, order, eventType) {
  const clientName = (order.client_name || "Cliente").split(" ")[0] || "Cliente";
  const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicio";

  let techName = order.technician_name;
  if (!techName && order.technician_id) {
    try {
      const t = await base44.asServiceRole.entities.Technician.filter({ id: order.technician_id });
      techName = t?.[0]?.name;
    } catch (e) {}
  }
  techName = techName || "tu técnico";

  const trackingLink = orderTrackingUrl(order.id);

  const { html, subject, plainText } = buildAvisoVisitaEmail({
    clientName,
    technicianName: techName,
    eventType,
    serviceNames,
    serviceAddress: order.service_address || "",
    serviceDate: order.service_date || "",
    serviceTime: order.service_time || "",
    trackingLink,
  });

  const result = { sent: false, error: null, gmail_message_id: null };
  if (order.client_email) {
    try {
      const resp = await sendGmail(base44, { to: order.client_email, subject, html, plainText, fromName: FROM_NAME, replyTo: REPLY_TO });
      result.sent = true;
      result.gmail_message_id = resp?.id || null;
      // Registrar en EmailLog
      try {
        await base44.asServiceRole.entities.EmailLog.create({
          email_type: "aviso_visita",
          to_email: order.client_email,
          to_name: order.client_name || "",
          subject,
          order_id: order.id,
          gmail_message_id: result.gmail_message_id,
          status: "enviado",
          trigger_source: "automatico",
        });
      } catch (_) {}
    } catch (e) {
      result.error = e?.message || String(e);
      // Registrar fallo
      try {
        await base44.asServiceRole.entities.EmailLog.create({
          email_type: "aviso_visita",
          to_email: order.client_email,
          to_name: order.client_name || "",
          subject,
          order_id: order.id,
          status: "fallo",
          error: (e?.message || String(e)).slice(0, 300),
          trigger_source: "automatico",
        });
      } catch (_) {}
    }
  } else {
    result.error = "order sin client_email";
  }
  return result;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();

    const { event, data: order, old_data } = payload;
    if (!order || !order.id) {
      return Response.json({ error: "No order data" }, { status: 400 });
    }

    const serviceNames = (order.services || []).map(s => s.service_name).join(", ") || "Servicio";
    const changedFields = payload.changed_fields || [];

    // --- NUEVA ORDEN CREADA ---
    if (event?.type === "create") {
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: ADMIN_EMAIL,
        from_name: "BID Soluciones",
        subject: `🔔 Nueva orden recibida – ${order.client_name || order.client_email}`,
        body: `
          <h2 style="color:#1E3A8A">Nueva orden de servicio</h2>
          <p><strong>Cliente:</strong> ${order.client_name || ""} (${order.client_email || ""})</p>
          <p><strong>Servicios:</strong> ${serviceNames}</p>
          <p><strong>Fecha:</strong> ${order.service_date} ${order.service_time || ""}</p>
          <p><strong>Dirección:</strong> ${order.service_address || ""}</p>
          <p><strong>Total:</strong> $${(order.total_price || 0).toLocaleString("es-MX")} MXN</p>
          <p><strong>Estado:</strong> ${order.status}</p>
          <hr/>
          <p style="color:#666;font-size:12px">BID Soluciones Integrales – Panel Admin</p>
        `,
      });

      await base44.asServiceRole.entities.AdminNotification.create({
        title: `🛠 Nueva orden: ${order.client_name || order.client_email}`,
        message: `${serviceNames} – $${(order.total_price || 0).toLocaleString("es-MX")} MXN – ${order.service_date}`,
        type: "new_order",
        order_id: order.id,
        amount: order.total_price || 0,
        client_name: order.client_name || order.client_email || "",
        read: false,
      });

      return Response.json({ success: true, action: "new_order_notified" });
    }

    // --- TECNICO ASIGNADO ---
    // Detección robusta del cambio de technician_id: changed_fields puede no venir
    // poblado en el payload de la automatización, así que también inferimos el
    // cambio comparando old_data vs data directamente.
    const techChanged = order.technician_id &&
      (changedFields.includes("technician_id") ||
       (!old_data?.technician_id) ||
       (old_data?.technician_id !== order.technician_id));
    if (
      event?.type === "update" &&
      techChanged
    ) {
      // Fetch technician details
      const techs = await base44.asServiceRole.entities.Technician.filter({ id: order.technician_id });
      const tech = techs?.[0];

      const now = new Date().toISOString();
      const channels = [];
      // Canal APP: la fuente de verdad — el trabajo SIEMPRE aparece en "Mis trabajos" del bider.
      channels.push({ channel: "app", status: "success", sent_at: now, attempt: 1 });

      // Doble ciego: el bider NO ve el precio al cliente ni el margen.
      // Solo se le comunica lo que le toca por el DÍA según su jornada.
      const shift = order.shift === "media_jornada" ? "media_jornada" : "jornada_completa";
      const rateFull = Number(tech?.tarifa_dia_completo) > 0 ? Number(tech.tarifa_dia_completo) : Number(tech?.base_rate || 0);
      const rateHalf = Number(tech?.tarifa_medio_dia) > 0 ? Number(tech.tarifa_medio_dia) : Number(tech?.base_rate || 0);
      const dayPay = shift === "media_jornada" ? rateHalf : rateFull;
      const jornadaLabel = shift === "media_jornada" ? "media jornada (5 h)" : "jornada completa (9 h)";

      // Canal EMAIL: aviso al bider (con éxito/fallo registrado).
      if (tech?.email) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: tech.email,
            from_name: "BID Soluciones Integrales",
            subject: `🔧 Tienes un nuevo servicio asignado – ${order.service_date}`,
            body: `
              <h2 style="color:#1E3A8A">¡Hola ${tech.name}!</h2>
              <p>Se te ha asignado un nuevo servicio. Aquí están los detalles:</p>
              <div style="background:#f0f4ff;padding:16px;border-radius:12px;margin:16px 0">
                <p><strong>Servicios:</strong> ${serviceNames}</p>
                <p><strong>Fecha:</strong> ${order.service_date} ${order.service_time || ""}</p>
                <p><strong>Dirección:</strong> ${order.service_address || ""}</p>
                <p><strong>Cliente:</strong> ${order.client_name || ""}</p>
              </div>
              <div style="background:#FFF8E6;border:1px solid #FFCC16;border-radius:12px;padding:14px;margin:16px 0">
                <p style="margin:0;font-size:15px;color:#013144"><strong>Lo que te toca por el día: $${dayPay.toLocaleString("es-MX")} MXN</strong></p>
                <p style="margin:6px 0 0;font-size:13px;color:#555">Pago por <strong>${jornadaLabel}</strong>.</p>
                <p style="margin:6px 0 0;font-size:12px;color:#888">Si hoy tienes más de un trabajo, este es el pago del <strong>DÍA</strong> (no se suma por trabajo).</p>
              </div>
              <p>➡️ <strong>Míralo y confírmalo en tu app de BID:</strong> <a href="${APP_DOMAIN}/bider/dashboard" style="color:#013144;font-weight:bold">${APP_DOMAIN}/bider/dashboard</a></p>
              <hr/>
              <p style="color:#666;font-size:12px">BID Soluciones Integrales</p>
            `,
          });
          channels.push({ channel: "email", status: "success", sent_at: now, attempt: 1 });
        } catch (e) {
          channels.push({ channel: "email", status: "fallo", sent_at: now, attempt: 1, error: (e?.message || String(e)).slice(0, 200) });
        }
      }

      // Canal WHATSAPP: no hay envío automático → guardamos link wa.me para que el
      // admin/arquitecto lo reenvíe (reusa el patrón de agendarInicioServicio).
      const waPhone = (tech?.whatsapp || tech?.phone || "").replace(/\D/g, "");
      if (waPhone) {
        const waText = encodeURIComponent(
          `Hola ${tech?.name || ""}, soy de BID Soluciones Integrales. Tienes un nuevo servicio ASIGNADO:\n\n• Servicio: ${serviceNames}\n• Cliente: ${order.client_name || ""}\n• Fecha: ${order.service_date || "Por confirmar"}\n• Hora: ${order.service_time || "Por confirmar"}\n• Dirección: ${order.service_address || ""}\n\nMíralo y confírmalo en tu app: ${APP_DOMAIN}/bider/dashboard`
        );
        try {
          await base44.asServiceRole.entities.AdminNotification.create({
            title: `💬 WhatsApp pendiente: ${tech?.name || ""} – nuevo servicio asignado`,
            message: `https://wa.me/${waPhone}?text=${waText}`,
            type: "alert",
            order_id: order.id,
            client_name: `Técnico: ${tech?.name || ""}`,
            read: false,
          });
          channels.push({ channel: "whatsapp", status: "success", sent_at: now, attempt: 1 });
        } catch (_) {}
      }

      // Registrar acuse: nuevo (re)asignado al bider → resetea visto/confirmado.
      await base44.asServiceRole.entities.ServiceOrder.update(order.id, {
        technician_notified: true,
        assignment_notified_at: now,
        assignment_notify_count: 1,
        assignment_seen_at: "",
        assignment_confirmed_at: "",
        assignment_escalated_at: "",
        assignment_channels: channels,
      });

      // Notify admin too
      await base44.asServiceRole.entities.AdminNotification.create({
        title: `👷 Técnico asignado: ${tech?.name || order.technician_name}`,
        message: `${tech?.name || order.technician_name} asignado a orden de ${order.client_name || order.client_email} – ${order.service_date}`,
        type: "new_order",
        order_id: order.id,
        amount: order.total_price || 0,
        client_name: order.client_name || "",
        read: false,
      });

      return Response.json({ success: true, action: "technician_notified", tech_email: tech?.email, channels });
    }

    // --- SERVICIO COMPLETADO ---
    if (
      event?.type === "update" &&
      changedFields.includes("status") &&
      order.status === "completado"
    ) {
      // Notify technician
      if (order.technician_id) {
        const techs = await base44.asServiceRole.entities.Technician.filter({ id: order.technician_id });
        const tech = techs?.[0];
        if (tech?.email) {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: tech.email,
            from_name: "BID Soluciones Integrales",
            subject: `✅ Servicio completado registrado – ${order.service_date}`,
            body: `
              <h2 style="color:#10B981">¡Servicio completado!</h2>
              <p>Hola ${tech.name}, el siguiente servicio ha sido marcado como completado:</p>
              <div style="background:#f0fff4;padding:16px;border-radius:12px;margin:16px 0">
                <p><strong>Servicios:</strong> ${serviceNames}</p>
                <p><strong>Fecha:</strong> ${order.service_date}</p>
                <p><strong>Cliente:</strong> ${order.client_name || ""}</p>
                <p><strong>Total:</strong> $${(order.total_price || 0).toLocaleString("es-MX")} MXN</p>
              </div>
              <p>¡Gracias por tu excelente trabajo! 🙌</p>
              <hr/>
              <p style="color:#666;font-size:12px">BID Soluciones Integrales</p>
            `,
          });
        }
      }

      // Notify admin
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: ADMIN_EMAIL,
        from_name: "BID Soluciones",
        subject: `✅ Servicio completado – ${order.client_name || order.client_email}`,
        body: `
          <h2 style="color:#10B981">Servicio completado</h2>
          <p><strong>Cliente:</strong> ${order.client_name || ""}</p>
          <p><strong>Técnico:</strong> ${order.technician_name || "No asignado"}</p>
          <p><strong>Servicios:</strong> ${serviceNames}</p>
          <p><strong>Fecha:</strong> ${order.service_date}</p>
          <p><strong>Total:</strong> $${(order.total_price || 0).toLocaleString("es-MX")} MXN</p>
        `,
      });

      await base44.asServiceRole.entities.AdminNotification.create({
        title: `✅ Servicio completado`,
        message: `${order.client_name || order.client_email} – ${serviceNames}`,
        type: "payment",
        order_id: order.id,
        amount: order.total_price || 0,
        client_name: order.client_name || "",
        read: false,
      });

      return Response.json({ success: true, action: "completion_notified" });
    }

    // --- AVISO AL CLIENTE: TÉCNICO EN CAMINO ---
    if (
      event?.type === "update" &&
      order.status === "tecnico_en_camino" &&
      old_data?.status !== "tecnico_en_camino" &&
      !order.client_notified_en_camino
    ) {
      try {
        await notifyClientOnStatus(base44, order, "en_camino");
        await base44.asServiceRole.entities.ServiceOrder.update(order.id, { client_notified_en_camino: true });
      } catch (e) {
        console.error("client en_camino notify error:", e.message);
      }
      return Response.json({ success: true, action: "client_notified_en_camino" });
    }

    // --- AVISO AL CLIENTE: TÉCNICO LLEGÓ ---
    if (
      event?.type === "update" &&
      order.status === "en_proceso" &&
      old_data?.status !== "en_proceso" &&
      !order.client_notified_llego
    ) {
      try {
        await notifyClientOnStatus(base44, order, "llego");
        await base44.asServiceRole.entities.ServiceOrder.update(order.id, { client_notified_llego: true });
      } catch (e) {
        console.error("client llego notify error:", e.message);
      }

      // Aviso al ADMIN (Adrián) y al ARQUITECTO/RESPONSABLE DE OBRA: el técnico inició el servicio.
      // Reusa el destinatario configurable (OpSettings) y los canales existentes (email + AdminNotification).
      try {
        let settings = null;
        try { settings = (await base44.asServiceRole.entities.OpSettings.list().catch(() => []))[0] || null; } catch (_) {}
        const cfgAdmin = settings?.notify_admin_email && String(settings.notify_admin_email).trim();
        const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
        const adminEmail = cfgAdmin || ADMIN_EMAIL;
        const arqEmail = cfgArq && cfgArq !== adminEmail ? cfgArq : "";

        let techName = order.technician_name;
        if (!techName && order.technician_id) {
          try { const t = await base44.asServiceRole.entities.Technician.filter({ id: order.technician_id }); techName = t?.[0]?.name; } catch (_) {}
        }
        techName = techName || "El técnico";

        // Folio de la cotización ligada (si existe); si no, referencia corta a la orden.
        let folio = "";
        try {
          const cots = await base44.asServiceRole.entities.Cotizacion.filter({ linked_order_id: order.id });
          folio = cots?.[0]?.folio || "";
        } catch (_) {}
        const folioTxt = folio || `orden ${(order.id || "").slice(-6)}`;

        const subject = `🛠 ${techName} inició el servicio ${folioTxt}`;
        const body = `
          <h2 style="color:#013144">Servicio iniciado</h2>
          <p>El técnico <strong>${techName}</strong> inició el servicio <strong>${folioTxt}</strong>.</p>
          <p><strong>Cliente:</strong> ${order.client_name || order.client_email || ""}</p>
          <p><strong>Servicio:</strong> ${serviceNames}</p>
          <p><strong>Dirección:</strong> ${order.service_address || ""}</p>
          <p><strong>Fecha:</strong> ${order.service_date || ""}${order.service_time ? " " + order.service_time : ""}</p>
        `;
        if (adminEmail) {
          try { await base44.asServiceRole.integrations.Core.SendEmail({ to: adminEmail, from_name: "BID Soluciones", subject, body }); } catch (e) {}
        }
        if (arqEmail) {
          try { await base44.asServiceRole.integrations.Core.SendEmail({ to: arqEmail, from_name: "BID Soluciones", subject, body }); } catch (e) {}
        }
        await base44.asServiceRole.entities.AdminNotification.create({
          title: `🛠 ${techName} inició el servicio`,
          message: `${techName} inició el servicio ${folioTxt} — cliente ${order.client_name || order.client_email || ""}`,
          type: "new_order",
          order_id: order.id,
          client_name: order.client_name || "",
          read: false,
        });
      } catch (e) {
        console.error("admin inició servicio notify error:", e.message);
      }

      return Response.json({ success: true, action: "client_notified_llego" });
    }

    return Response.json({ success: true, action: "no_action_needed" });

  } catch (error) {
    console.error("notifyOrderStatus error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { ensureOrderFromCotizacion, isVigente } from '../../shared/cotizacionOrden.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

// Aceptación pública por TOKEN (no requiere login). Idempotente: si ya aceptada,
// no duplica orden ni firma. Valida vigencia. Registra anticipo 50% pendiente y
// notifica al admin. No cobra tarjeta.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};
    if (!token || typeof token !== "string") {
      return Response.json({ error: "token requerido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.Cotizacion.filter({ token });
    const cot = found?.[0] || null;
    if (!cot) {
      return Response.json({ error: "Cotización no encontrada o enlace inválido" }, { status: 404 });
    }

    // Idempotente: ya aceptada → devolver sin duplicar.
    if (cot.status === "aceptada") {
      return Response.json({
        ok: true,
        already_accepted: true,
        folio: cot.folio,
        accepted_at: cot.accepted_at,
        anticipo_amount: cot.anticipo_amount ?? 0,
        order_id: cot.linked_order_id || "",
      });
    }
    if (cot.status === "cancelada") {
      return Response.json({ error: "Esta cotización fue cancelada" }, { status: 400 });
    }
    if (!isVigente(cot)) {
      try { await base44.asServiceRole.entities.Cotizacion.update(cot.id, { status: "expirada" }); } catch (_) {}
      return Response.json({ error: "Esta cotización ha vencido" }, { status: 400 });
    }

    const { accepted_by, signature_url } = body || {};
    if (!accepted_by || !String(accepted_by).trim()) {
      return Response.json({ error: "Nombre del cliente requerido" }, { status: 400 });
    }
    if (!signature_url || typeof signature_url !== "string") {
      return Response.json({ error: "Firma requerida" }, { status: 400 });
    }

    // Si hay sesión, ligar la aceptación a su cuenta (opcional, no obligatorio).
    let loggedUser = null;
    try { loggedUser = await base44.auth.me(); } catch (_) { loggedUser = null; }

    const total = Number(cot.total ?? 0) || 0;
    const anticipo = Math.round(total * 0.5 * 100) / 100;
    const now = new Date().toISOString();

    // Aceptación/firma: NO crea la orden ni agenda. La orden se crea solo cuando el
    // cliente AGENDA (agendarInicioServicio) o el admin programa (Pipeline). Marca el
    // lead como "cotización aprobada — falta agendar" (se queda en Cotizado, sin fecha).
    await base44.asServiceRole.entities.Cotizacion.update(cot.id, {
      status: "aceptada",
      accepted_at: now,
      accepted_by: String(accepted_by).trim(),
      accepted_signature_url: signature_url,
      accepted_by_user_id: loggedUser?.id || null,
      anticipo_amount: anticipo,
      anticipo_status: "pendiente",
    });

    let lead = null;
    if (cot.lead_id) {
      try {
        const leads = await base44.asServiceRole.entities.PipelineLead.filter({ id: cot.lead_id });
        lead = leads?.[0] || null;
        if (lead) {
          await base44.asServiceRole.entities.PipelineLead.update(lead.id, { cotizacion_aceptada: true });
        }
      } catch (_) { /* no bloqueante */ }
    }
    const order_id = "";

    // Notifica a BID / admin + arquitecto/responsable configurable (correo + notificación interna).
    // Destinatarios configurables en OpSettings (fallback al admin por defecto).
    let settings = null;
    try { settings = (await base44.asServiceRole.entities.OpSettings.list().catch(() => []))[0] || null; } catch (_) {}
    const cfgAdmin = settings?.notify_admin_email && String(settings.notify_admin_email).trim();
    const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
    const adminEmail = cfgAdmin || ADMIN_EMAIL;
    const arqEmail = cfgArq && cfgArq !== adminEmail ? cfgArq : "";

    // Dirección desde el lead (no hay orden aún). La agenda se define solo al agendar.
    const address = lead?.address ? (lead.address_interior ? `${lead.address} (Int. ${lead.address_interior})` : lead.address) : "";
    const scheduledTxt = "Pendiente de agendar (el cliente aún no elige fecha)";

    const subject = `Cotizacion ${cot.folio} aceptada y firmada - requiere asignar tecnico`;
    const emailHTML = `
      <h2 style="color:#013144">Cotización aceptada y firmada</h2>
      <p style="font-size:15px"><strong>Cotización ${cot.folio} aceptada y firmada — requiere asignar técnico</strong></p>
      <p><strong>Cliente:</strong> ${cot.client_name || ""} (${cot.client_email || ""})</p>
      <p><strong>Folio:</strong> ${cot.folio}</p>
      <p><strong>Servicio:</strong> ${cot.service_label || cot.service_type || ""}</p>
      <p><strong>Dirección:</strong> ${address || "Sin dirección registrada"}</p>
      <p><strong>Fecha agendada:</strong> ${scheduledTxt}</p>
      <p><strong>Total:</strong> $${total.toLocaleString("es-MX")} MXN</p>
      <p><strong>Anticipo 50%:</strong> $${anticipo.toLocaleString("es-MX")} MXN (pendiente)</p>
      <p><strong>Estatus:</strong> Pendiente de agendar (el cliente elige fecha y hora)</p>
      <p><strong>Aceptada por:</strong> ${String(accepted_by).trim()} · ${new Date(now).toLocaleString("es-MX")}</p>
      <hr/>
      <p style="color:#666;font-size:12px">Asigna un técnico desde el Pipeline o Notificaciones para notificar al bider.</p>
    `;
    const plainText = [
      `Cotización ${cot.folio} aceptada y firmada — requiere asignar técnico.`,
      ``,
      `Cliente: ${cot.client_name || ""} (${cot.client_email || ""})`,
      `Folio: ${cot.folio}`,
      `Servicio: ${cot.service_label || cot.service_type || ""}`,
      `Dirección: ${address || "Sin dirección registrada"}`,
      `Fecha agendada: ${scheduledTxt}`,
      `Total: $${total.toLocaleString("es-MX")} MXN`,
      `Anticipo 50%: $${anticipo.toLocaleString("es-MX")} MXN (pendiente)`,
      `Estatus: Pendiente de agendar (el cliente elige fecha y hora)`,
      `Aceptada por: ${String(accepted_by).trim()} · ${new Date(now).toLocaleString("es-MX")}`,
      ``,
      `Asigna un técnico desde el Pipeline o Notificaciones para notificar al bider.`,
      `-- BID Soluciones Integrales`,
    ].join("\r\n");

    // Anti-duplicado: este bloque solo corre en la transición a "aceptada" (idempotente arriba).
    try {
      await sendGmail(base44, { to: adminEmail, subject, html: emailHTML, plainText });
      if (arqEmail) {
        await sendGmail(base44, { to: arqEmail, subject, html: emailHTML, plainText });
      }
      await base44.asServiceRole.entities.AdminNotification.create({
        title: `✅ Cotización aceptada: ${cot.folio}`,
        message: `${cot.client_name || ""} aceptó y firmó la cotización — falta agendar fecha. Anticipo $${anticipo.toLocaleString("es-MX")} MXN pendiente.`,
        type: "new_order",
        order_id,
        amount: anticipo,
        client_name: cot.client_name || "",
        folio: cot.folio || "",
        cotizacion_id: cot.id || "",
        read: false,
      });
    } catch (e) { console.log("[aceptarCotizacion] notify error:", e?.message || e); /* no bloqueante */ }

    // Confirmación al CLIENTE con su cotización y el link para verla (Gmail / remitente verificado).
    if (cot.client_email) {
      try {
        const cotLink = `${APP_BASE_URL}/cotizacion?token=${encodeURIComponent(cot.token || "")}`;
        const clientSubject = `¡Gracias! Aceptaste tu cotización de BID`;
        const clientHTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>¡Gracias! Aceptaste tu cotización de BID</title></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;padding:16px 0;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
        <tr><td style="background:#FFCC16;height:4px;line-height:4px;font-size:4px;">&nbsp;</td></tr>
        <tr><td style="background:#013144;padding:24px 20px;">
          <img src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png" alt="BID Soluciones Integrales" style="display:block;height:40px;margin-bottom:14px;"/>
          <h1 style="color:#FFCC16;font-size:24px;margin:0;font-weight:800;letter-spacing:0.3px;">¡Gracias, ${cot.client_name || "cliente"}!</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;background:#ffffff;">
          <p style="font-size:16px;color:#013144;margin:0 0 14px;font-weight:700;">Recibimos tu aceptación de la cotización <span style="color:#FFCC16">${cot.folio}</span>.</p>
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 22px;">En breve coordinamos tu servicio. Tu asesor de BID te contactará para acordar la fecha y el detalle del anticipo (50%). No se realiza ningún cobro en línea.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:8px 0 4px;">
            <a href="${cotLink}" target="_blank" style="display:inline-block;background:#FFCC16;color:#013144;font-size:17px;font-weight:800;text-decoration:none;padding:16px 38px;border-radius:10px;">Ver mi cotización</a>
          </td></tr></table>
          <p style="font-size:13px;color:#6B7280;text-align:center;margin:16px 0 0;">Abre tu cotización cuando quieras desde este enlace.</p>
        </td></tr>
        <tr><td style="background:#013144;padding:20px 24px;">
          <p style="font-size:13px;color:#ffffff;margin:0 0 6px;font-weight:700;">BID Soluciones Integrales</p>
          <p style="font-size:12px;color:#CBD5E1;margin:0;line-height:1.7;">
            Tel/WhatsApp: +52 446 106 7045<br/>
            Correo: mantenimientosbid@gmail.com<br/>
            Web: www.solucionesintegralesbid.com.mx<br/>
            Querétaro, México
          </p>
          <p style="font-size:11px;color:#94A3B8;margin:10px 0 0;">Tu mantenimiento inteligente.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
        const clientPlain = [
          `¡Gracias, ${cot.client_name || "cliente"}!`,
          ``,
          `Recibimos tu aceptación de la cotización ${cot.folio}.`,
          `En breve coordinamos tu servicio. Tu asesor de BID te contactará para acordar la fecha y el anticipo (50%). No se realiza ningún cobro en línea.`,
          ``,
          `Ver mi cotización:`,
          cotLink,
          ``,
          `--`,
          `BID Soluciones Integrales`,
          `Tel/WhatsApp: +52 446 106 7045`,
          `Correo: mantenimientosbid@gmail.com`,
          `Web: www.solucionesintegralesbid.com.mx`,
          `Querétaro, México`,
        ].join("\r\n");
        await sendGmail(base44, { to: cot.client_email, subject: clientSubject, html: clientHTML, plainText: clientPlain });
      } catch (e) { console.log("[aceptarCotizacion] client confirm error:", e?.message || e); /* no bloqueante */ }
    }

    return Response.json({
      ok: true,
      folio: cot.folio,
      accepted_at: now,
      anticipo_amount: anticipo,
      order_id,
      cotizacion_id: cot.id,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al aceptar cotización" }, { status: 500 });
  }
});
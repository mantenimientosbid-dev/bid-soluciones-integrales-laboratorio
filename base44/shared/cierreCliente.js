// Lógica compartida para el CIERRE CON DOBLE FIRMA (técnico + cliente).
// ADITIVO: no cambia el flujo de cotización, aceptación ni el trabajo del bider.
// DOBLE CIEGO: el cliente NUNCA ve pago del técnico, costos, utilidad ni margen.
//
// Funciones:
//   - notificarClienteEsperandoConfirmacion: email + aviso al cliente cuando el
//     técnico cierra su parte (status → esperando_confirmacion).
//   - generarDocumentoCierreConFirmas: genera el mensaje post-servicio con las
//     DOS firmas (on-site del técnico + remota del cliente).
//   - notificarAdminObservaciones: avisa al admin + arquitecto cuando el cliente
//     reporta que algo no quedó bien.
//   - enviarRecordatorioCliente: recordatorio a las 24h sin firma.
import { sendGmail } from './gmailSend.js';
import { APP_BASE_URL, orderTrackingUrl } from './appUrls.js';

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_LOGO_WHITE = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";
const ADMIN_EMAIL = "mantenimientosbid@gmail.com";
const WHATSAPP_NUMBER = "524461067045";

// Resuelve el folio legible de una orden (cotización ligada o referencia corta).
export async function resolverFolioOrden(sr, order) {
  try {
    const cots = await sr.entities.Cotizacion.filter({ linked_order_id: order.id });
    if (cots?.[0]?.folio) return cots[0].folio;
  } catch (_) {}
  return `orden ${(order.id || "").slice(-6)}`;
}

// 1. Notifica al cliente que su servicio quedó listo y necesita su confirmación.
//    Se llama desde syncWorkProofToOrder cuando el técnico cierra su parte.
export async function notificarClienteEsperandoConfirmacion(base44, order) {
  const sr = base44.asServiceRole;
  const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicio";
  const trackingLink = orderTrackingUrl(order.id);
  const folioTxt = await resolverFolioOrden(sr, order);

  if (order.client_email) {
    const subject = `Tu servicio quedó listo — confirma su recepción · BID`;
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;padding:16px 0;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
        <tr><td style="background:${BID_NAVY};padding:24px 20px;">
          <img src="${BID_LOGO_WHITE}" alt="BID" style="display:block;height:40px;"/>
          <h1 style="color:${BID_GOLD};font-size:21px;margin:14px 0 0;">Tu servicio quedó listo</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;">
          <p style="font-size:16px;color:${BID_NAVY};margin:0 0 14px;font-weight:700;">Hola, ${order.client_name || "cliente"}.</p>
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 16px;">
            Tu servicio de <strong>${serviceNames}</strong> quedó completado por nuestro técnico.
            Para cerrar tu servicio, necesitamos tu confirmación: revisa el checklist punto por punto
            y firma desde tu portal.
          </p>
          <table role="presentation" width="100%"><tr><td align="center" style="padding:8px 0 4px;">
            <a href="${trackingLink}" target="_blank" style="display:inline-block;background:${BID_GOLD};color:${BID_NAVY};font-size:16px;font-weight:800;text-decoration:none;padding:15px 36px;border-radius:10px;">Confirmar mi servicio</a>
          </td></tr></table>
          <p style="font-size:13px;color:#6B7280;margin:16px 0 0;text-align:center;">
            Si tienes alguna duda, escríbenos por WhatsApp al <strong>+52 446 106 7045</strong>.<br/>
            <span style="font-size:11px;color:#9CA3AF;">Folio: ${folioTxt}. Si no firmas en 48 horas, el servicio se cerrará automáticamente.</span>
          </p>
        </td></tr>
        <tr><td style="background:${BID_NAVY};padding:20px 24px;">
          <p style="font-size:12px;color:#CBD5E1;margin:0;line-height:1.7;">
            BID Soluciones Integrales · TU MANTENIMIENTO INTELIGENTE<br/>
            +52 446 106 7045 · mantenimientosbid@gmail.com · www.solucionesintegralesbid.com.mx
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
    const plainText = [
      `BID — Tu servicio quedó listo`,
      ``,
      `Hola, ${order.client_name || "cliente"}.`,
      `Tu servicio de ${serviceNames} quedó completado por nuestro técnico.`,
      `Para cerrar tu servicio, necesitamos tu confirmación: revisa el checklist y firma desde tu portal.`,
      ``,
      `Confirmar mi servicio:`,
      trackingLink,
      ``,
      `¿Dudas? Escríbenos: +52 446 106 7045`,
      `Folio: ${folioTxt}. Si no firmas en 48 horas, el servicio se cerrará automáticamente.`,
      ``,
      `BID Soluciones Integrales · TU MANTENIMIENTO INTELIGENTE`,
    ].join("\r\n");
    try {
      await sendGmail(base44, { to: order.client_email, subject, html, plainText });
    } catch (e) {
      console.log("[cierreCliente] email error:", e?.message || e);
    }
  }

  // Aviso en-app para el admin
  try {
    await sr.entities.AdminNotification.create({
      title: `⏳ Esperando confirmación del cliente`,
      message: `${order.client_name || ""} — ${serviceNames} — folio ${folioTxt}`,
      type: "alert",
      order_id: order.id,
      client_name: order.client_name || "",
      read: false,
    });
  } catch (_) {}
}

// 2. Notifica al admin + arquitecto cuando el cliente reporta que algo no quedó bien.
export async function notificarAdminObservaciones(base44, order) {
  const sr = base44.asServiceRole;
  const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicio";
  const folioTxt = await resolverFolioOrden(sr, order);

  let techName = order.technician_name || "";
  if (!techName && order.technician_id) {
    try { const t = await sr.entities.Technician.filter({ id: order.technician_id }); techName = t?.[0]?.name || ""; } catch (_) {}
  }

  // Destinatarios configurables
  let settings = null;
  try { settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null; } catch (_) {}
  const cfgAdmin = settings?.notify_admin_email && String(settings.notify_admin_email).trim();
  const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
  const adminEmail = cfgAdmin || ADMIN_EMAIL;
  const arqEmail = cfgArq && cfgArq !== adminEmail ? cfgArq : "";

  const obs = order.client_observations || "(sin comentario)";
  const photos = (order.client_observation_photos || []).map(u => `<img src="${u}" alt="Observación" style="width:100%;max-width:200px;border-radius:8px;border:1px solid #DFE6E9;margin:4px;"/>`).join("");

  const subject = `⚠️ Cliente reportó observaciones — ${folioTxt}`;
  const body = `
    <h2 style="color:#C2410C">El cliente reportó que algo no quedó bien</h2>
    <p><strong>Folio:</strong> ${folioTxt}</p>
    <p><strong>Cliente:</strong> ${order.client_name || ""}</p>
    <p><strong>Servicio:</strong> ${serviceNames}</p>
    <p><strong>Técnico:</strong> ${techName || "—"}</p>
    <p><strong>Comentario del cliente:</strong></p>
    <div style="background:#FFF7ED;border:1px solid #FDBA74;border-radius:10px;padding:14px;margin:8px 0;">
      <p style="margin:0;font-size:14px;color:#9A3412;">${obs}</p>
    </div>
    ${photos ? `<p><strong>Fotos del cliente:</strong></p><div>${photos}</div>` : ""}
    <p style="margin-top:16px;">El trabajo quedó marcado como <strong>CON OBSERVACIONES</strong>. No se cerró.
    Revisa y reagenda una visita de corrección si es necesario.</p>
  `;
  if (adminEmail) { try { await sr.integrations.Core.SendEmail({ to: adminEmail, from_name: "BID Soluciones", subject, body }); } catch (e) {} }
  if (arqEmail) { try { await sr.integrations.Core.SendEmail({ to: arqEmail, from_name: "BID Soluciones", subject, body }); } catch (e) {} }

  try {
    await sr.entities.AdminNotification.create({
      title: `⚠️ Observaciones del cliente — ${folioTxt}`,
      message: `${order.client_name || ""} reportó: ${obs?.slice(0, 120) || ""}`,
      type: "alert",
      order_id: order.id,
      client_name: order.client_name || "",
      read: false,
    });
  } catch (_) {}
}

// 3. Recordatorio a las 24h sin firma del cliente.
export async function enviarRecordatorioCliente(base44, order) {
  const sr = base44.asServiceRole;
  const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicio";
  const trackingLink = orderTrackingUrl(order.id);
  const folioTxt = await resolverFolioOrden(sr, order);

  if (order.client_email) {
    const subject = `Recordatorio: confirma tu servicio — BID`;
    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;padding:16px 0;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
        <tr><td style="background:${BID_NAVY};padding:24px 20px;">
          <img src="${BID_LOGO_WHITE}" alt="BID" style="display:block;height:40px;"/>
          <h1 style="color:${BID_GOLD};font-size:21px;margin:14px 0 0;">Recordatorio</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;">
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 16px;">
            Hola, ${order.client_name || "cliente"}. Tu servicio de <strong>${serviceNames}</strong> quedó completado
            hace un día y aún no confirmas su recepción. Tienes <strong>24 horas</strong> antes de que se cierre automáticamente.
          </p>
          <table role="presentation" width="100%"><tr><td align="center" style="padding:8px 0 4px;">
            <a href="${trackingLink}" target="_blank" style="display:inline-block;background:${BID_GOLD};color:${BID_NAVY};font-size:16px;font-weight:800;text-decoration:none;padding:15px 36px;border-radius:10px;">Confirmar mi servicio</a>
          </td></tr></table>
          <p style="font-size:13px;color:#6B7280;margin:16px 0 0;text-align:center;">¿Dudas? WhatsApp: <strong>+52 446 106 7045</strong> · Folio: ${folioTxt}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
    const plainText = `BID — Recordatorio: confirma tu servicio.\n\nHola, ${order.client_name || "cliente"}. Tu servicio quedó completado hace un día. Tienes 24 horas antes del cierre automático.\n\nConfirmar: ${trackingLink}\n\n¿Dudas? +52 446 106 7045 · Folio: ${folioTxt}`;
    try { await sendGmail(base44, { to: order.client_email, subject, html, plainText }); } catch (e) { console.log("[cierreCliente] recordatorio email error:", e?.message || e); }
  }
}
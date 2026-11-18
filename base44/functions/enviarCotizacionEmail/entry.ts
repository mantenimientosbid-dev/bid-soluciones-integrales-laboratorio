import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { buildEmailHTML, serviceLabel } from '../../shared/cotizacionHTML.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { marcarEnviada } from '../../shared/cotizacionEnvio.js';
import { registrarAprendizajeDesdeCotizacion } from '../../shared/bidaiAprendizaje.js';

import { APP_BASE_URL } from '../../shared/appUrls.js';
import { accessInfo } from '../../shared/obraAccess.js';

const PUBLISHED_BASE = APP_BASE_URL;
const FROM_NAME = "BID Soluciones Integrales";
const REPLY_TO = "mantenimientosbid@gmail.com";

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { cotizacion_id, app_base_url, test_to } = body;
    if (!cotizacion_id) {
      return Response.json({ error: "cotizacion_id requerido" }, { status: 400 });
    }

    const cot = await base44.asServiceRole.entities.Cotizacion.get(cotizacion_id);
    if (!cot) {
      return Response.json({ error: "Cotización no encontrada" }, { status: 404 });
    }

    // test_to (opcional) permite sobreescribir el destinatario SOLO para pruebas de envío.
    const to = (test_to && String(test_to).trim()) || cot.client_email;
    if (!to) {
      return Response.json({ error: "La cotización no tiene email del cliente (y no se indicó test_to)" }, { status: 400 });
    }

    // Los links del correo SIEMPRE apuntan al dominio propio publicado.
    // Solo aceptamos app_base_url si ya es el dominio propio (evita links a sandbox/preview).
    let base = PUBLISHED_BASE;
    if (app_base_url && /solucionesintegralesbid/i.test(app_base_url)) {
      base = app_base_url.replace(/\/$/, "");
    }
    const link = cot.token ? `${base}/cotizacion?token=${cot.token}` : "";
    const appLink = base;
    const svcLabelFull = cot.service_label || serviceLabel(cot.service_type);
    const totalNum = Number(cot.total) || 0;
    const totalStr = totalNum.toLocaleString("es-MX", { minimumFractionDigits: 2 });
    const vigenciaDays = cot.vigencia_days || 7;

    const emailHTML = buildEmailHTML({
      folio: cot.folio,
      clientName: cot.client_name,
      quoteDate: cot.quote_date || "",
      vigenciaDays,
      serviceLabelStr: svcLabelFull,
      aiIntro: cot.ai_intro || "",
      stages: Array.isArray(cot.stages) ? cot.stages : [],
      subtotal: Number(cot.subtotal) || 0,
      includeIva: !!cot.include_iva,
      iva: Number(cot.iva) || 0,
      total: totalNum,
      extraNotes: cot.extra_notes || "",
      link,
      appLink,
    });

    // Asunto claro y honesto (ASCII para evitar codificación RFC2047).
    // El folio ya incluye el prefijo "BID-", por eso no repetimos "BID" en el asunto.
    const folioClean = (cot.folio || "").replace(/^BID-/i, "");
    const subject = folioClean
      ? `Tu cotizacion BID-${folioClean}`
      : `Tu cotizacion BID`;

    // --- Versión de texto plano (esencial para entregabilidad) ---
    const plainText = [
      `Hola ${cot.client_name || "cliente"},`,
      ``,
      `Gracias por tu interes en BID Soluciones Integrales.`,
      `A continuacion los datos de tu cotizacion.`,
      ``,
      `Folio: ${cot.folio || ""}`,
      `Servicio: ${svcLabelFull}`,
      `Total: $${totalStr} MXN`,
      `Vigencia: ${vigenciaDays} dias naturales`,
      `Forma de pago: 50% al iniciar y 50% al finalizar.`,
      ``,
      `Revisa y acepta tu cotizacion en el siguiente enlace:`,
      link || "(enlace no disponible)",
      ``,
      `--`,
      `BID Soluciones Integrales`,
      `Tel/WhatsApp: +52 446 106 7045`,
      `Correo: ${REPLY_TO}`,
      `Web: www.solucionesintegralesbid.com.mx`,
      `Queretaro, Mexico`,
      ``,
    ].join("\r\n");

    console.log("[enviarCotizacionEmail] sending | folio:", cot.folio, "| to:", to, "| link:", link);

    const gmailResp = await sendGmail(base44, { to, subject, html: emailHTML, plainText, fromName: FROM_NAME, replyTo: REPLY_TO });
    console.log("[enviarCotizacionEmail] gmail resp:", JSON.stringify(gmailResp));

    // Al enviar, el borrador pasa a "activa" y el lead avanza a "cotizados".
    await marcarEnviada(base44.asServiceRole, cot);
    // APRENDIZAJE BIDAI: registrar la cotización en la base de conocimiento al
    // enviar por correo (dedup por cotizacion_id). No bloquea el envío.
    try { await registrarAprendizajeDesdeCotizacion(base44.asServiceRole, cot); } catch (_) {}

    const labelIds = gmailResp.labelIds || [];
    return Response.json({
      ok: true,
      to,
      folio: cot.folio,
      subject,
      gmail_message_id: gmailResp.id || null,
      gmail_labelIds: labelIds,
      sent_label: labelIds.includes("SENT"),
      in_inbox: labelIds.includes("INBOX"),
      in_spam: labelIds.includes("SPAM"),
    });
  } catch (error) {
    console.log("[enviarCotizacionEmail] error:", error?.message || error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
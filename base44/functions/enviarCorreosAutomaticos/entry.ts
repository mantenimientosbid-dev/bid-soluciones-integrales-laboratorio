import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';
import { serviceLabel as svcLabel } from '../../shared/cotizacionHTML.js';
import {
  buildSeguimientoCotizacionEmail,
  buildVigenciaVencerEmail,
  buildPagoPendienteEmail,
} from '../../shared/bidEmailTemplates.js';

const FROM_NAME = "BID Soluciones Integrales";
const REPLY_TO = "mantenimientosbid@gmail.com";
const DAY_MS = 24 * 60 * 60 * 1000;

// Ejecuta los 4 correos automáticos del sistema. Se invoca vía automatización
// programada (cada día). Anti-duplicado: verifica EmailLog antes de enviar.
// Anti-spam: si la cotización ya fue firmada/aceptada, cancela los pendientes.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;

    // ── Configuración ──
    const settingsList = await sr.entities.OpSettings.list(1).catch(() => []);
    const settings = (settingsList || [])[0] || {};
    const diasSeguimiento = Number(settings.email_seguimiento_dias || 3);
    const diasVigenciaAviso = Number(settings.email_vigencia_aviso_dias || 2);
    const diasPago = Number(settings.email_pago_dias || 2);

    const today = new Date().toISOString().slice(0, 10);
    const nowMs = Date.now();

    // Helper: ¿ya se envió este tipo de correo para esta entidad?
    async function alreadySent(email_type, filter) {
      const existing = await sr.entities.EmailLog.filter({ email_type, ...filter }).catch(() => []);
      return (existing || []).some((e) => e.status === "enviado");
    }

    // Helper: registrar envío
    async function logEmail(data) {
      try { await sr.entities.EmailLog.create(data); } catch (_) {}
    }

    const results = [];

    // ── 1) SEGUIMIENTO DE COTIZACIÓN ────────────────────────────────────
    // Cotizaciones activas, no aceptadas, enviadas hace >= diasSeguimiento.
    const cotizaciones = await sr.entities.Cotizacion.filter({ status: "activa" }).catch(() => []);
    for (const cot of cotizaciones || []) {
      try {
        if (!cot.client_email) continue;
        // ¿Ya aceptada?
        if (cot.accepted_at || cot.status === "aceptada") continue;

        const quoteDate = cot.quote_date || (cot.created_date || "").slice(0, 10);
        if (!quoteDate) continue;
        const diasTranscurridos = Math.floor((nowMs - new Date(quoteDate + "T00:00:00").getTime()) / DAY_MS);
        if (diasTranscurridos < diasSeguimiento) continue;

        // Anti-duplicado
        if (await alreadySent("seguimiento_cotizacion", { cotizacion_id: cot.id })) continue;

        const link = cot.token ? `${APP_BASE_URL}/cotizacion?token=${cot.token}` : "";
        const svc = cot.service_label || svcLabel(cot.service_type);

        const { html, subject, plainText } = buildSeguimientoCotizacionEmail({
          clientName: cot.client_name,
          folio: cot.folio,
          serviceLabel: svc,
          total: Number(cot.total || 0),
          link,
        });

        let gmailId = null, status = "enviado", errorMsg = "";
        try {
          const resp = await sendGmail(base44, { to: cot.client_email, subject, html, plainText, fromName: FROM_NAME, replyTo: REPLY_TO });
          gmailId = resp?.id || null;
        } catch (e) { status = "fallo"; errorMsg = (e?.message || String(e)).slice(0, 300); }

        await logEmail({
          email_type: "seguimiento_cotizacion",
          to_email: cot.client_email,
          to_name: cot.client_name,
          subject,
          cotizacion_id: cot.id,
          folio: cot.folio,
          gmail_message_id: gmailId,
          status,
          error: errorMsg,
          trigger_source: "automatico",
        });
        results.push({ type: "seguimiento_cotizacion", folio: cot.folio, status });
      } catch (e) {
        results.push({ type: "seguimiento_cotizacion", error: (e?.message || "").slice(0, 200) });
      }
    }

    // ── 3) VIGENCIA POR VENCER ──────────────────────────────────────────
    for (const cot of cotizaciones || []) {
      try {
        if (!cot.client_email) continue;
        if (cot.accepted_at || cot.status === "aceptada") continue;

        const quoteDate = cot.quote_date || (cot.created_date || "").slice(0, 10);
        if (!quoteDate) continue;
        const vigenciaDays = Number(cot.vigencia_days || 7);
        const venceMs = new Date(quoteDate + "T00:00:00").getTime() + (vigenciaDays * DAY_MS);
        const diasParaVencer = Math.floor((venceMs - nowMs) / DAY_MS);

        // Faltan <= diasVigenciaAviso días y no ha vencido todavía (o venció hoy)
        if (diasParaVencer > diasVigenciaAviso || diasParaVencer < 0) continue;

        // Anti-duplicado
        if (await alreadySent("vigencia_vencer", { cotizacion_id: cot.id })) continue;

        const venceFecha = new Date(venceMs).toISOString().slice(0, 10);
        const link = cot.token ? `${APP_BASE_URL}/cotizacion?token=${cot.token}` : "";
        const svc = cot.service_label || svcLabel(cot.service_type);

        const { html, subject, plainText } = buildVigenciaVencerEmail({
          clientName: cot.client_name,
          folio: cot.folio,
          serviceLabel: svc,
          total: Number(cot.total || 0),
          venceFecha,
          link,
        });

        let gmailId = null, status = "enviado", errorMsg = "";
        try {
          const resp = await sendGmail(base44, { to: cot.client_email, subject, html, plainText, fromName: FROM_NAME, replyTo: REPLY_TO });
          gmailId = resp?.id || null;
        } catch (e) { status = "fallo"; errorMsg = (e?.message || String(e)).slice(0, 300); }

        await logEmail({
          email_type: "vigencia_vencer",
          to_email: cot.client_email,
          to_name: cot.client_name,
          subject,
          cotizacion_id: cot.id,
          folio: cot.folio,
          gmail_message_id: gmailId,
          status,
          error: errorMsg,
          trigger_source: "automatico",
        });
        results.push({ type: "vigencia_vencer", folio: cot.folio, status });
      } catch (e) {
        results.push({ type: "vigencia_vencer", error: (e?.message || "").slice(0, 200) });
      }
    }

    // ── 4) PAGO PENDIENTE ───────────────────────────────────────────────
    // Órdenes con saldo pendiente (payment_status = pendiente) y fecha de servicio pasada.
    const orders = await sr.entities.ServiceOrder.filter({ payment_status: "pendiente" }).catch(() => []);
    for (const order of orders || []) {
      try {
        if (!order.client_email) continue;
        if (order.status === "cancelado" || order.status === "completado") {
          // Si está completado pero sigue como pendiente de pago, sí mandar el recordatorio.
          if (order.status === "cancelado") continue;
        }

        const svcDate = order.service_date || "";
        if (!svcDate) continue;
        const diasDesdeServicio = Math.floor((nowMs - new Date(svcDate + "T00:00:00").getTime()) / DAY_MS);
        if (diasDesdeServicio < diasPago) continue;

        // Anti-duplicado: un recordatorio de pago por orden
        if (await alreadySent("pago_pendiente", { order_id: order.id })) continue;

        const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicio";
        const monto = Number(order.total_price || 0);
        const paymentLink = `${APP_BASE_URL}/mis-pagos`;
        const orderLink = `${APP_BASE_URL}/mis-pagos`;

        // Concepto: si es antes de la fecha del servicio = anticipo; si no = saldo
        const concepto = diasDesdeServicio <= 0 ? "Anticipo 50%" : "Saldo final";

        const { html, subject, plainText } = buildPagoPendienteEmail({
          clientName: order.client_name,
          folio: "",
          concepto,
          monto,
          fechaLimite: svcDate,
          paymentLink,
          orderLink,
        });

        let gmailId = null, status = "enviado", errorMsg = "";
        try {
          const resp = await sendGmail(base44, { to: order.client_email, subject, html, plainText, fromName: FROM_NAME, replyTo: REPLY_TO });
          gmailId = resp?.id || null;
        } catch (e) { status = "fallo"; errorMsg = (e?.message || String(e)).slice(0, 300); }

        await logEmail({
          email_type: "pago_pendiente",
          to_email: order.client_email,
          to_name: order.client_name,
          subject,
          order_id: order.id,
          gmail_message_id: gmailId,
          status,
          error: errorMsg,
          trigger_source: "automatico",
        });
        results.push({ type: "pago_pendiente", order: order.id, status });
      } catch (e) {
        results.push({ type: "pago_pendiente", error: (e?.message || "").slice(0, 200) });
      }
    }

    return Response.json({ ok: true, processed: results.length, results });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
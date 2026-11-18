// Lógica compartida para generar la CONFIRMACIÓN DE SERVICIO.
// Se llama desde:
//   - generarConfirmacionServicio (generación manual admin/arquitecto)
//   - agendarInicioServicio (generación automática al agendar/reagendar)
//
// ADITIVO: reusa la fecha/hora agendada, el servicio, la dirección y el técnico
// asignado de la orden existente. No dupliques ni inventes datos.
// DOBLE CIEGO: el cliente ve el nombre del técnico y su monto; NUNCA el pago
// del técnico ni el margen.
import { buildConfirmacionServicioHTML, confirmacionServicioFileName } from './documentoHTML.js';
import { sendGmail } from './gmailSend.js';
import { APP_BASE_URL } from './appUrls.js';

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_PHONE = "524461067045";
const BID_LOGO_WHITE = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";

// Punto de entrada único. Recibe order_id (o un objeto order ya cargado) y:
//  1. Resuelve datos de la orden, técnico (solo nombre) y cotización (monto/IVA).
//  2. Si ya existe una confirmación para esta orden → la ACTUALIZA (reagendo).
//     Si no existe → la CREA (folio CS-YYMM-NN nuevo).
//  3. Construye el HTML con el Design System.
//  4. Envía correo al cliente con link al documento público.
//  No lanza: errores se loguean y se devuelven en el resultado.
export async function generateConfirmation(base44, opts) {
  const { order_id, order: orderIn, project_id = "", lead_id = "", generated_by_name = "BID" } = opts;
  const sr = base44.asServiceRole;

  // ── 1. Resolver orden ──
  let order = orderIn;
  if (!order && order_id) {
    order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
  }
  if (!order) return { error: "Orden no encontrada" };

  // ── 2. Técnico: SOLO nombre (doble ciego) ──
  let techName = "";
  if (order.technician_id) {
    const techs = await sr.entities.Technician.filter({ id: order.technician_id }).catch(() => []);
    techName = techs?.[0]?.name || "";
  }

  // ── 3. Servicio (nombre legible) ──
  const serviceName = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "Servicio";

  // ── 4. Monto e IVA (desde la cotización ligada, fallback order.total_price) ──
  let amount = 0, ivaRate = 0, ivaAmount = 0, total = 0;
  try {
    const cots = await sr.entities.Cotizacion.filter({ linked_order_id: order.id }).catch(() => []);
    const cot = cots?.[0] || null;
    if (cot && Number(cot.total) > 0) {
      total = Number(cot.total) || 0;
      ivaRate = cot.include_iva ? 16 : 0;
      ivaAmount = Number(cot.iva) || 0;
      amount = total;
    } else if (Number(order.total_price) > 0) {
      total = Number(order.total_price);
      ivaRate = 0;
      ivaAmount = 0;
      amount = total;
    }
  } catch (_) {}

  const today = new Date().toISOString().slice(0, 10);
  const yy = today.slice(2, 4), mm = today.slice(5, 7);

  // ── 5. Confirmación existente (reagendo) vs nueva ──
  const existing = await sr.entities.ConfirmacionServicio.filter({ order_id: order.id }).catch(() => []);
  const prev = existing?.[0] || null;
  const isReschedule = !!prev;

  let folio, token;
  if (isReschedule) {
    folio = prev.folio;
    token = prev.token;
  } else {
    const prefix = `CS-${yy}${mm}-`;
    const all = await sr.entities.ConfirmacionServicio.list(1000).catch(() => []);
    const n = (all || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    folio = `${prefix}${String(n).padStart(2, '0')}`;
    token = crypto.randomUUID();
  }

  // ── 6. Construir HTML ──
  const html = buildConfirmacionServicioHTML({
    folio, fecha: today,
    clientName: order.client_name,
    serviceName, serviceDate: order.service_date, serviceTime: order.service_time,
    serviceAddress: order.service_address,
    technicianName: techName,
    amount, ivaRate, ivaAmount, total,
    currentStage: 1,
  });
  const fileName = confirmacionServicioFileName(folio, order.client_name);

  // ── 7. Crear o actualizar registro ──
  const recordData = {
    service_name: serviceName,
    service_date: order.service_date,
    service_time: order.service_time,
    service_address: order.service_address,
    technician_name: techName,
    amount, iva_rate: ivaRate, iva_amount: ivaAmount, total,
    current_stage: 1,
    client_visible: true,
  };

  let doc;
  if (isReschedule) {
    doc = await sr.entities.ConfirmacionServicio.update(prev.id, {
      ...recordData,
      status: "reagendada",
      reschedule_count: (prev.reschedule_count || 0) + 1,
    });
  } else {
    doc = await sr.entities.ConfirmacionServicio.create({
      order_id: order.id,
      project_id, lead_id,
      folio, token,
      client_name: order.client_name || "",
      client_email: order.client_email || "",
      client_phone: order.client_phone || order.client_whatsapp || "",
      ...recordData,
      status: "activa",
      reschedule_count: 0,
      generated_by_name,
    });
  }

  // ── 8. Enviar correo al cliente ──
  if (order.client_email) {
    try {
      const link = `${APP_BASE_URL}/confirmacion-servicio?token=${encodeURIComponent(token)}`;
      const subject = isReschedule
        ? `BID — Servicio reagendado: ${serviceName} · ${order.service_date || ""}`
        : `BID — Confirmación de servicio: ${serviceName} · ${order.service_date || ""}`;

      const emailHTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;padding:16px 0;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
        <tr><td style="background:${BID_NAVY};padding:24px 20px;">
          <img src="${BID_LOGO_WHITE}" alt="BID" style="display:block;height:40px;"/>
          <h1 style="color:${BID_GOLD};font-size:22px;margin:14px 0 0;">${isReschedule ? "Servicio reagendado" : "¡Tu servicio está confirmado!"}</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;">
          <p style="font-size:16px;color:${BID_NAVY};margin:0 0 14px;font-weight:700;">Hola, ${order.client_name || "cliente"}.</p>
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 14px;">
            ${isReschedule
              ? "Tu servicio ha sido reagendado. Aquí tienes la confirmación actualizada con los nuevos detalles."
              : "Todo está en orden. Aquí están los detalles de tu servicio agendado:"}
          </p>
          <table role="presentation" width="100%" style="background:#FFF8E6;border:1px solid ${BID_GOLD};border-radius:10px;padding:14px;margin:14px 0;">
            <tr><td style="padding:4px 0;font-size:14px;color:#333;"><strong>Servicio:</strong> ${serviceName}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;color:#333;"><strong>Fecha:</strong> ${order.service_date || "Por confirmar"}</td></tr>
            <tr><td style="padding:4px 0;font-size:14px;color:#333;"><strong>Hora:</strong> ${order.service_time || "Por confirmar"}</td></tr>
            ${techName ? `<tr><td style="padding:4px 0;font-size:14px;color:#333;"><strong>Técnico:</strong> ${techName}</td></tr>` : ""}
            ${Number(total) > 0 ? `<tr><td style="padding:4px 0;font-size:14px;color:#333;"><strong>Monto:</strong> $${total.toLocaleString("es-MX")} MXN${ivaRate > 0 ? " (IVA incluido)" : ""}</td></tr>` : ""}
          </table>
          <p style="font-size:13px;color:#6B7280;margin:14px 0;">Si necesitas reagendar, escríbenos por WhatsApp al <strong>+52 446 106 7045</strong>.</p>
          <table role="presentation" width="100%"><tr><td align="center" style="padding:8px 0;">
            <a href="${link}" target="_blank" style="display:inline-block;background:${BID_GOLD};color:${BID_NAVY};font-size:17px;font-weight:800;text-decoration:none;padding:16px 38px;border-radius:10px;">Ver confirmación completa</a>
          </td></tr></table>
        </td></tr>
        <tr><td style="background:${BID_NAVY};padding:20px 24px;">
          <p style="font-size:12px;color:#CBD5E1;margin:0;line-height:1.7;">
            BID Soluciones Integrales · +52 446 106 7045<br/>
            mantenimientosbid@gmail.com · www.solucionesintegralesbid.com.mx
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

      const plainText = [
        `BID — ${isReschedule ? "Servicio reagendado" : "Confirmación de servicio"}`,
        ``,
        `Hola, ${order.client_name || "cliente"}.`,
        isReschedule
          ? "Tu servicio ha sido reagendado. Aquí están los detalles actualizados:"
          : "Todo está en orden. Aquí están los detalles de tu servicio:",
        ``,
        `Servicio: ${serviceName}`,
        `Fecha: ${order.service_date || "Por confirmar"}`,
        `Hora: ${order.service_time || "Por confirmar"}`,
        techName ? `Técnico: ${techName}` : "",
        Number(total) > 0 ? `Monto: $${total.toLocaleString("es-MX")} MXN${ivaRate > 0 ? " (IVA incluido)" : ""}` : "",
        ``,
        `Si necesitas reagendar: +52 446 106 7045`,
        ``,
        `Ver confirmación:`,
        link,
        ``,
        `BID Soluciones Integrales`,
      ].filter(Boolean).join("\r\n");

      await sendGmail(base44, { to: order.client_email, subject, html: emailHTML, plainText });
    } catch (e) {
      console.log("[confirmacionServicio] email error:", e?.message || e);
    }
  }

  return {
    document_id: doc?.id || "",
    folio, token, html, file_name: fileName,
    doc_type: "confirmacion_servicio",
    status: isReschedule ? "reagendada" : "activa",
    reschedule_count: isReschedule ? (prev.reschedule_count || 0) + 1 : 0,
  };
}
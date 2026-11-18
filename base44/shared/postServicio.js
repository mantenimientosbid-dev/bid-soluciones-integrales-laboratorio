// Lógica compartida para generar el MENSAJE POST-SERVICIO.
// Se llama desde:
//   - generarMensajePostServicio (generación manual admin/arquitecto)
//   - syncWorkProofToOrder (generación automática al completar el servicio)
//
// ADITIVO: reusa WorkProof (evidencia, checklist, firma), los servicios de la
// orden y el rating existente. No dupliques ni inventes datos.
// ANTI-DUPLICADO: un solo mensaje por orden completada. Si ya existe un PS-,
// se actualiza (reenvío) en lugar de crear uno nuevo.
// DOBLE CIEGO: el cliente ve el nombre del técnico y su evidencia;
// NUNCA el pago del técnico, costos internos ni márgenes.
import { buildMensajePostServicioHTML, mensajePostServicioFileName } from './documentoHTML.js';
import { sendGmail } from './gmailSend.js';
import { APP_BASE_URL } from './appUrls.js';

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_LOGO_WHITE = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";

// Recomendaciones preventivas por tipo de servicio. Tono sobrio: cuidado, no venta.
const PREVENTIVE_RECOMMENDATIONS = {
  plomeria:            { text: "Recomendamos revisar la instalación hidráulica y juntas en 6 meses para prevenir fugas ocultas.", months: 6 },
  electricidad:        { text: "Sugerimos una revisión del sistema eléctrico en 12 meses para verificar cargas y conexiones.", months: 12 },
  pintura:             { text: "Un retoque de pintura cada 18 meses mantiene las superficies protegidas y como nuevas.", months: 18 },
  impermeabilizacion:  { text: "Conviene revisar el impermeabilizante antes de la temporada de lluvias, en 6 a 12 meses.", months: 9 },
  carpinteria:         { text: "Revisar bisagras y herrajes en 6 meses para ajustarlos si es necesario.", months: 6 },
  cerrajeria:          { text: "Lubricar cerraduras cada 6 meses para mantener su buen funcionamiento.", months: 6 },
  mantenimiento_general: { text: "Una revisión preventiva general cada 6 meses ayuda a evitar gastos mayores.", months: 6 },
};

// Match por nombre de servicio (más robusto que resolver service_id → type).
function getRecommendation(serviceName, serviceType) {
  if (serviceType && PREVENTIVE_RECOMMENDATIONS[serviceType]) {
    return PREVENTIVE_RECOMMENDATIONS[serviceType];
  }
  const name = (serviceName || "").toLowerCase();
  if (name.includes("plom"))      return PREVENTIVE_RECOMMENDATIONS.plomeria;
  if (name.includes("electr"))    return PREVENTIVE_RECOMMENDATIONS.electricidad;
  if (name.includes("pint"))      return PREVENTIVE_RECOMMENDATIONS.pintura;
  if (name.includes("imperm"))    return PREVENTIVE_RECOMMENDATIONS.impermeabilizacion;
  if (name.includes("carpin"))    return PREVENTIVE_RECOMMENDATIONS.carpinteria;
  if (name.includes("cerraj"))    return PREVENTIVE_RECOMMENDATIONS.cerrajeria;
  if (name.includes("mantenim") || name.includes("general"))
    return PREVENTIVE_RECOMMENDATIONS.mantenimiento_general;
  return { text: "Una revisión preventiva cada 6 meses ayuda a mantener todo en óptimas condiciones.", months: 6 };
}

// Punto de entrada único. Recibe order_id (o un objeto order ya cargado) y:
//  1. Resuelve datos de la orden, técnico (solo nombre) y WorkProof (evidencia,
//     checklist, firma).
//  2. Si ya existe un PS- para esta orden → lo ACTUALIZA (reenvío).
//     Si no existe → lo CREA (folio PS-YYMM-NN nuevo).
//  3. Construye el HTML del documento con el Design System.
//  4. Envía correo al cliente (inline CSS, tablas, multipart) con el link público.
//  No lanza: errores se loguean y se devuelven en el resultado.
export async function generatePostServicio(base44, opts) {
  const { order_id, order: orderIn, project_id = "", generated_by_name = "BID",
          client_signature_url = "", client_signed_by = "", client_signed_at = "" } = opts;
  const sr = base44.asServiceRole;

  // ── 1. Resolver orden ──
  let order = orderIn;
  if (!order && order_id) {
    order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
  }
  if (!order) return { error: "Orden no encontrada" };

  // ── 2. Anti-duplicado: ¿ya existe un PS- para esta orden? ──
  const existing = await sr.entities.MensajePostServicio.filter({ order_id: order.id }).catch(() => []);
  const prev = existing?.[0] || null;
  const isResend = !!prev;

  // ── 3. Técnico: SOLO nombre (doble ciego) ──
  let techName = "";
  if (order.technician_id) {
    const techs = await sr.entities.Technician.filter({ id: order.technician_id }).catch(() => []);
    techName = techs?.[0]?.name || "";
  }

  // ── 4. Servicio (nombre legible) ──
  const serviceName = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "Servicio";

  // ── 5. WorkProof: evidencia, checklist, firma ──
  let workItems = [];
  let evidencePhotos = [];
  let signatureUrl = "";
  let signatureName = "";

  try {
    const wps = await sr.entities.WorkProof.filter({ order_id: order.id });
    const wp = wps?.[0] || null;
    if (wp) {
      const [photos, checklist, signatures] = await Promise.all([
        sr.entities.WorkProofPhoto.filter({ work_proof_id: wp.id }),
        sr.entities.WorkProofChecklistItem.filter({ work_proof_id: wp.id }),
        sr.entities.WorkProofSignature.filter({ work_proof_id: wp.id }),
      ]);

      // Fotos de evidencia
      evidencePhotos = (photos || []).map(p => ({
        url: p.url,
        photo_type: p.type,
        caption: "",
      }));

      // Checklist → work items (solo los respondidos positivamente o completados)
      workItems = (checklist || [])
        .filter(c => {
          const ans = String(c.answer || "").toLowerCase().trim();
          return ans === "sí" || ans === "si" || !!c.completed_at;
        })
        .map(c => ({
          title: c.question || "Verificación",
          description: c.comment || "",
        }));

      // Firma del cliente
      const sig = (signatures || [])[0] || null;
      if (sig) {
        signatureUrl = sig.signature_image_url || "";
        signatureName = sig.name || "";
      }
    }
  } catch (_) {}

  // ── 6. Combinar work items: servicios de la orden + checklist (dedup) ──
  const serviceItems = (order.services || []).map(s => ({
    title: s.service_name || "Servicio",
    description: "",
  }));
  const seenTitles = new Set();
  workItems = [...serviceItems, ...workItems].filter(item => {
    const key = (item.title || "").toLowerCase().trim();
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });
  if (workItems.length === 0) {
    workItems = [{ title: serviceName, description: "" }];
  }

  // ── 7. Recomendación preventiva ──
  const serviceType = order.service_type || (order.services?.[0]?.service_id || "");
  const rec = getRecommendation(serviceName, serviceType);

  // ── 8. Fechas ──
  const completedAt = order.actual_end_time || new Date().toISOString();
  const serviceDate = order.service_date || (completedAt || "").slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const yy = today.slice(2, 4), mm = today.slice(5, 7);

  // ── 9. Folio + token (anti-duplicado: reusa si es reenvío) ──
  let folio, token;
  if (isResend) {
    folio = prev.folio;
    token = prev.token;
  } else {
    const prefix = `PS-${yy}${mm}-`;
    const all = await sr.entities.MensajePostServicio.list(1000).catch(() => []);
    const n = (all || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    folio = `${prefix}${String(n).padStart(2, '0')}`;
    token = crypto.randomUUID();
  }

  // ── 10. Links de producción ──
  const docLink = `${APP_BASE_URL}/mensaje-post-servicio?token=${encodeURIComponent(token)}`;
  const ratingUrl = `${APP_BASE_URL}/Dashboard`;

  // ── 11. HTML del documento (versión PDF) ──
  const html = buildMensajePostServicioHTML({
    folio, fecha: today, clientName: order.client_name,
    serviceName, serviceDate, completedAt,
    technicianName: techName,
    workItems, evidencePhotos,
    signatureUrl, signatureName,
    clientSignatureUrl: client_signature_url,
    clientSignedBy: client_signed_by,
    clientSignedAt: client_signed_at,
    preventiveRecommendation: rec.text,
    recommendationMonths: rec.months,
    ratingUrl,
  });
  const fileName = mensajePostServicioFileName(folio, order.client_name);

  // ── 12. Crear o actualizar registro ──
  const recordData = {
    service_name: serviceName,
    service_type: serviceType,
    service_date: serviceDate,
    completed_at: completedAt,
    technician_name: techName,
    work_items: workItems,
    evidence_photos: evidencePhotos,
    signature_url: signatureUrl,
    signature_name: signatureName,
    preventive_recommendation: rec.text,
    recommendation_months: rec.months,
    client_visible: true,
  };

  let doc;
  if (isResend) {
    doc = await sr.entities.MensajePostServicio.update(prev.id, {
      ...recordData,
      status: "reenviado",
    });
  } else {
    doc = await sr.entities.MensajePostServicio.create({
      order_id: order.id,
      project_id,
      folio, token,
      client_name: order.client_name || "",
      client_email: order.client_email || "",
      client_phone: order.client_phone || order.client_whatsapp || "",
      project_title: serviceName,
      ...recordData,
      status: "enviado",
      generated_by_name,
    });
  }

  // ── 13. Enviar correo al cliente (inline CSS, tablas, multipart) ──
  if (order.client_email) {
    try {
      const subject = `Tu servicio de ${serviceName} quedó listo — BID`;

      // Thumbnails: 1-2 pares antes/después
      const beforePhotos = evidencePhotos.filter(p => p.photo_type === "BEFORE");
      const afterPhotos = evidencePhotos.filter(p => p.photo_type === "AFTER");
      const pairCount = Math.min(beforePhotos.length, afterPhotos.length, 2);
      let thumbsHtml = "";
      for (let i = 0; i < pairCount; i++) {
        thumbsHtml += `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0;"><tr>
          <td width="50%" style="padding:4px;"><img src="${beforePhotos[i].url}" alt="Antes" style="width:100%;border-radius:8px;border:1px solid #DFE6E9;display:block;"/></td>
          <td width="50%" style="padding:4px;"><img src="${afterPhotos[i].url}" alt="Después" style="width:100%;border-radius:8px;border:1px solid #DFE6E9;display:block;"/></td>
        </tr></table>`;
      }

      // Resumen del trabajo (corto, máximo 6 items)
      const workList = workItems.slice(0, 6).map(item =>
        `<tr><td style="padding:4px 0;font-size:14px;color:#374151;"><strong style="color:${BID_NAVY};">✓</strong> &nbsp; ${item.title}</td></tr>`
      ).join("");

      const emailHTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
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
            Gracias por confiar en BID. Tu servicio de <strong>${serviceName}</strong> quedó completado${serviceDate ? ` el ${serviceDate}` : ""}.
            Esperamos que la experiencia haya sido clara y profesional.
          </p>
          ${workList ? `<table role="presentation" width="100%" style="margin:12px 0;">
            <tr><td style="font-size:13px;font-weight:700;color:${BID_NAVY};text-transform:uppercase;letter-spacing:.5px;padding-bottom:6px;">Trabajo realizado</td></tr>
            ${workList}
          </table>` : ""}
          ${thumbsHtml ? `<table role="presentation" width="100%" style="margin:12px 0;">
            <tr><td style="font-size:13px;font-weight:700;color:${BID_NAVY};text-transform:uppercase;letter-spacing:.5px;padding-bottom:4px;">Evidencia</td></tr>
            <tr><td>${thumbsHtml}</td></tr>
          </table>` : ""}
          ${rec.text ? `<table role="presentation" width="100%" style="background:#FFF6D6;border:1px solid ${BID_GOLD};border-radius:10px;padding:14px;margin:16px 0;">
            <tr><td style="font-size:14px;color:#374151;line-height:1.5;">
              <strong style="color:${BID_NAVY};">Recomendación preventiva:</strong> ${rec.text}
            </td></tr>
          </table>` : ""}
          <table role="presentation" width="100%"><tr><td align="center" style="padding:8px 0 4px;">
            <a href="${docLink}" target="_blank" style="display:inline-block;background:${BID_GOLD};color:${BID_NAVY};font-size:16px;font-weight:800;text-decoration:none;padding:15px 36px;border-radius:10px;">Ver evidencia de mi servicio</a>
          </td></tr></table>
          <table role="presentation" width="100%"><tr><td align="center" style="padding:4px 0 8px;">
            <a href="${ratingUrl}" target="_blank" style="display:inline-block;background:transparent;color:${BID_NAVY};font-size:14px;font-weight:700;text-decoration:none;padding:10px 28px;border:2px solid ${BID_NAVY};border-radius:10px;">Calificar servicio</a>
          </td></tr></table>
          <p style="font-size:13px;color:#6B7280;margin:16px 0 0;text-align:center;">Si tienes alguna duda, escríbenos por WhatsApp al <strong>+52 446 106 7045</strong>.</p>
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
        `BID — Tu servicio de ${serviceName} quedó listo`,
        ``,
        `Hola, ${order.client_name || "cliente"}.`,
        `Gracias por confiar en BID. Tu servicio de ${serviceName} quedó completado${serviceDate ? ` el ${serviceDate}` : ""}.`,
        ``,
        `Trabajo realizado:`,
        ...workItems.slice(0, 6).map(item => `✓ ${item.title}`),
        ``,
        rec.text ? `Recomendación preventiva: ${rec.text}` : "",
        ``,
        `Ver evidencia de mi servicio:`,
        docLink,
        ``,
        `Calificar servicio:`,
        ratingUrl,
        ``,
        `¿Dudas? Escríbenos: +52 446 106 7045`,
        ``,
        `BID Soluciones Integrales · TU MANTENIMIENTO INTELIGENTE`,
      ].filter(Boolean).join("\r\n");

      await sendGmail(base44, { to: order.client_email, subject, html: emailHTML, plainText });
    } catch (e) {
      console.log("[postServicio] email error:", e?.message || e);
    }
  }

  return {
    document_id: doc?.id || "",
    folio, token, html, file_name: fileName,
    doc_type: "mensaje_post_servicio",
    status: isResend ? "reenviado" : "enviado",
  };
}
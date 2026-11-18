import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildSolicitudAprobacionHTML, solicitudExtraFileName } from '../../shared/documentoHTML.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

// Genera una SOLICITUD DE APROBACIÓN de trabajo extra ligada a un proyecto.
// SOLO admin o arquitecto. El extra puede originarse por BIDAI (voz) o captura
// manual: recibe etapas, materiales con costo, hallazgo y días de impacto.
// Persiste la solicitud y envía correo al cliente con el link público (token).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const {
      project_id, hallazgo, stages = [], materials = [],
      dias_impacto = 0, fecha_limite, iva_rate = 16,
      bidai_reporte_id = "",
    } = body || {};

    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    // ── Datos del cliente y obra ──
    let clientName = project.client_name || "Cliente";
    let clientEmail = "";
    let clientPhone = "";
    let serviceAddress = project.address || "";

    if (project.order_id) {
      const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
      if (order) {
        clientName = order.client_name || clientName;
        clientEmail = order.client_email || "";
        clientPhone = order.client_phone || order.client_whatsapp || "";
        serviceAddress = order.service_address || serviceAddress;
      }
    }

    // ── Cálculos financieros ──
    const subtotal = Math.round(
      (materials || []).reduce((s, m) => s + Number(m.cost || 0) * Number(m.quantity || 0), 0) * 100
    ) / 100;
    const iva = Math.round(subtotal * (Number(iva_rate || 0) / 100) * 100) / 100;
    const total = Math.round((subtotal + iva) * 100) / 100;

    // ── Fecha límite (default: 7 días) ──
    const today = new Date().toISOString().slice(0, 10);
    let fechaLimite = fecha_limite;
    if (!fechaLimite) {
      const d = new Date();
      d.setDate(d.getDate() + 7);
      fechaLimite = d.toISOString().slice(0, 10);
    }

    // ── Folio AP-YYMM-NN ──
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `AP-${yy}${mm}-`;
    const allDocs = await sr.entities.SolicitudExtra.list(1000).catch(() => []);
    const n = (allDocs || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    // ── Build HTML ──
    const html = buildSolicitudAprobacionHTML({
      folio, fecha: today, fechaLimite,
      clientName, projectTitle: project.title || "", serviceAddress,
      hallazgo, stages, materials,
      subtotal, iva_rate: Number(iva_rate || 0), iva, total,
      diasImpacto: Number(dias_impacto || 0),
      status: "pendiente",
    });

    const fileName = solicitudExtraFileName(folio, clientName);

    // ── Persistir ──
    const doc = await sr.entities.SolicitudExtra.create({
      project_id, order_id: project.order_id || "",
      folio, token,
      client_name: clientName, client_email: clientEmail, client_phone: clientPhone,
      project_title: project.title || "", service_address: serviceAddress,
      hallazgo: hallazgo || "",
      stages, materials,
      subtotal, iva_rate: Number(iva_rate || 0), iva, total,
      dias_impacto: Number(dias_impacto || 0),
      fecha_limite: fechaLimite,
      status: "pendiente",
      generated_by_name: acc.name || "BID",
      bidai_reporte_id,
      applied_to_project: false,
    });

    // ── Notificar al cliente por correo (link con token) ──
    if (clientEmail) {
      try {
        const link = `${APP_BASE_URL}/solicitud-extra?token=${encodeURIComponent(token)}`;
        const subject = `BID — Solicitud de aprobación de trabajo extra ${folio}`;
        const emailHTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;padding:16px 0;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
        <tr><td style="background:#FFCC16;height:4px;">&nbsp;</td></tr>
        <tr><td style="background:#013144;padding:24px 20px;">
          <img src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png" alt="BID" style="display:block;height:40px;"/>
          <h1 style="color:#FFCC16;font-size:22px;margin:14px 0 0;">Solicitud de aprobación</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;">
          <p style="font-size:16px;color:#013144;margin:0 0 14px;font-weight:700;">Hola, ${clientName}.</p>
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 14px;">
            Durante el desarrollo de su proyecto <strong>${project.title || ""}</strong>, detectamos un trabajo adicional que requiere su autorización.
          </p>
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 22px;">
            Total del extra: <strong style="color:#013144">$${total.toLocaleString("es-MX")} MXN</strong>
            ${Number(dias_impacto) > 0 ? ` · Impacto en tiempo: +${dias_impacto} día(s)` : ""}
            <br/>Responda antes del <strong>${fechaLimite}</strong>.
          </p>
          <table role="presentation" width="100%"><tr><td align="center" style="padding:8px 0;">
            <a href="${link}" target="_blank" style="display:inline-block;background:#FFCC16;color:#013144;font-size:17px;font-weight:800;text-decoration:none;padding:16px 38px;border-radius:10px;">Ver y responder solicitud</a>
          </td></tr></table>
        </td></tr>
        <tr><td style="background:#013144;padding:20px 24px;">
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
          `BID — Solicitud de aprobación de trabajo extra ${folio}`,
          ``,
          `Hola, ${clientName}.`,
          `Durante el desarrollo de su proyecto ${project.title || ""}, detectamos un trabajo adicional que requiere su autorización.`,
          `Total del extra: $${total.toLocaleString("es-MX")} MXN${Number(dias_impacto) > 0 ? ` · Impacto: +${dias_impacto} día(s)` : ""}`,
          `Responda antes del ${fechaLimite}.`,
          ``,
          `Ver y responder:`,
          link,
          ``,
          `BID Soluciones Integrales`,
        ].join("\r\n");
        await sendGmail(base44, { to: clientEmail, subject, html: emailHTML, plainText });
      } catch (e) { console.log("[generarSolicitudExtra] email error:", e?.message || e); }
    }

    return Response.json({
      document_id: doc.id, folio, token, html, file_name: fileName,
      doc_type: "solicitud_extra", status: "pendiente",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
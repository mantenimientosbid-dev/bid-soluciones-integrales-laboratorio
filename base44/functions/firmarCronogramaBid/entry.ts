import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildCronogramaHTML, cronogramaFileName } from '../../shared/documentoHTML.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

// El ARQUITECTO/RESPONSABLE DE OBRA ajusta el cronograma y lo FIRMA.
// Recibe las etapas editadas (fechas, orden, agregar/quitar) + la firma.
// Pasa a estado "firmado_bid" y queda BLOQUEADO para edición.
// Envía al cliente por correo y WhatsApp con link de token (mismo patrón
// que cotización y solicitud extra). Notifica al admin.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { document_id, stages, signature_url, signed_by } = body || {};

    if (!document_id) return Response.json({ error: "Falta document_id" }, { status: 400 });
    if (!signature_url) return Response.json({ error: "Firma requerida" }, { status: 400 });
    if (!signed_by || !String(signed_by).trim()) return Response.json({ error: "Nombre requerido" }, { status: 400 });

    const doc = await sr.entities.DocumentoProyecto.get(document_id).catch(() => null);
    if (!doc) return Response.json({ error: "Documento no encontrado" }, { status: 404 });
    if (doc.doc_type !== "cronograma") return Response.json({ error: "No es un cronograma" }, { status: 400 });
    if (doc.cronograma_status === "vigente") return Response.json({ error: "Este cronograma ya está vigente" }, { status: 400 });
    if (doc.cronograma_status === "reemplazado") return Response.json({ error: "Este cronograma fue reemplazado" }, { status: 400 });

    // Normalizar etapas editadas
    const editedStages = (stages || []).map((s, i) => ({
      name: s.name || `Etapa ${i + 1}`,
      start_date: s.start_date || "",
      end_date: s.end_date || "",
      status: "pending",
      progress: 0,
      notes: s.notes || "",
    }));

    const now = new Date().toISOString();
    const endDate = editedStages.length ? editedStages[editedStages.length - 1].end_date : "";

    // Actualizar documento
    await sr.entities.DocumentoProyecto.update(document_id, {
      cronograma_status: "firmado_bid",
      bid_signed_at: now,
      bid_signed_by: String(signed_by).trim(),
      bid_signed_by_user_id: acc.userId || "",
      bid_signature_url: signature_url,
      stages_snapshot: editedStages,
    });

    // Regenerar HTML con la firma del BID
    const html = buildCronogramaHTML({
      folio: doc.folio, fecha: (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name, projectTitle: doc.project_title,
      stages: editedStages, progressPct: 0, hechas: 0, total: editedStages.length,
      endDate, team: [], nextMilestone: null,
      cronogramaStatus: "firmado_bid",
      bidSignedBy: String(signed_by).trim(), bidSignedAt: now, bidSignatureUrl: signature_url,
    });

    // Enviar al cliente por correo + WhatsApp
    const clientLink = `${APP_BASE_URL}/cronograma?token=${encodeURIComponent(doc.token || "")}`;
    if (doc.client_email) {
      try {
        const subject = `📋 Tu cronograma de BID — ${doc.client_name || ""}`;
        const emailHTML = `
          <h2 style="color:#013144">Tu cronograma de ejecución</h2>
          <p>Hola <strong>${doc.client_name || ""}</strong>,</p>
          <p>Tu responsable de obra firmó el cronograma de tu proyecto. Revísalo y fírmalo de conformidad para que quede vigente.</p>
          <p><strong>Folio:</strong> ${doc.folio}</p>
          <p><strong>Inicio:</strong> ${editedStages[0]?.start_date || ""}</p>
          <p><strong>Término estimado:</strong> ${endDate}</p>
          <p style="text-align:center;margin:24px 0">
            <a href="${clientLink}" style="background:#FFCC16;color:#013144;padding:14px 32px;border-radius:10px;text-decoration:none;font-weight:bold;font-size:16px">Ver y firmar cronograma</a>
          </p>
          <p style="font-size:12px;color:#999">Si no puedes ver el botón, copia este enlace: ${clientLink}</p>
        `;
        const plainText = [
          `Tu cronograma de ejecución`,
          `Folio: ${doc.folio}`,
          `Inicio: ${editedStages[0]?.start_date || ""}`,
          `Término estimado: ${endDate}`,
          ``,
          `Ver y firmar: ${clientLink}`,
          `-- BID Soluciones Integrales`,
        ].join("\r\n");
        await sendGmail(base44, { to: doc.client_email, subject, html: emailHTML, plainText });
      } catch (e) { console.log("[firmarCronogramaBid] client email error:", e?.message || e); }
    }

    // WhatsApp link (notificación interna para que el admin envíe)
    const waPhone = (doc.client_phone || "").replace(/\D/g, "");
    if (waPhone) {
      const waText = encodeURIComponent(
        `Hola ${doc.client_name || ""} 👋, tu cronograma de BID está listo para tu firma. Revísalo aquí: ${clientLink} — Equipo BID`
      );
      try {
        await sr.entities.AdminNotification.create({
          title: `💬 WhatsApp pendiente: cronograma ${doc.folio} → ${doc.client_name}`,
          message: `https://wa.me/52${waPhone}?text=${waText}`,
          type: "alert",
          client_name: doc.client_name || "",
          read: false,
        });
      } catch (_) {}
    }

    // Notificar al admin
    try {
      await sr.entities.AdminNotification.create({
        title: `✍️ Cronograma firmado por BID — ${doc.client_name}`,
        message: `${String(signed_by).trim()} firmó el cronograma ${doc.folio}. Enviado al cliente para su firma.`,
        type: "new_order",
        client_name: doc.client_name || "",
        read: false,
      });
    } catch (_) {}

    return Response.json({
      ok: true, document_id, folio: doc.folio,
      cronograma_status: "firmado_bid", bid_signed_at: now,
      client_link: clientLink, html,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { buildMensajePostServicioHTML, mensajePostServicioFileName } from '../../shared/documentoHTML.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

// Lectura PÚBLICA de un MensajePostServicio por TOKEN (no requiere auth).
// El token es inadivinable (UUID); cada link muestra SOLO su mensaje.
// Regenera el HTML bajo demanda desde los datos guardados (estrategia liviana).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};

    if (!token || typeof token !== "string") {
      return Response.json({ error: "Enlace inválido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.MensajePostServicio.filter({ token });
    const doc = found?.[0] || null;
    if (!doc) {
      return Response.json({ error: "Mensaje no encontrado o enlace inválido" }, { status: 404 });
    }

    const ratingUrl = `${APP_BASE_URL}/Dashboard`;

    const html = buildMensajePostServicioHTML({
      folio: doc.folio,
      fecha: (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name,
      serviceName: doc.service_name,
      serviceDate: doc.service_date,
      completedAt: doc.completed_at,
      technicianName: doc.technician_name,
      workItems: doc.work_items || [],
      evidencePhotos: doc.evidence_photos || [],
      signatureUrl: doc.signature_url,
      signatureName: doc.signature_name,
      preventiveRecommendation: doc.preventive_recommendation,
      recommendationMonths: doc.recommendation_months,
      ratingUrl,
    });

    return Response.json({
      folio: doc.folio,
      client_name: doc.client_name || "",
      service_name: doc.service_name || "",
      service_date: doc.service_date || "",
      completed_at: doc.completed_at || "",
      technician_name: doc.technician_name || "",
      status: doc.status || "enviado",
      token: doc.token,
      html,
      file_name: mensajePostServicioFileName(doc.folio, doc.client_name),
      doc_type: "mensaje_post_servicio",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar el mensaje" }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { buildCronogramaHTML, cronogramaFileName } from '../../shared/documentoHTML.js';

// Lectura PÚBLICA de un cronograma por TOKEN (no requiere auth).
// El token es inadivinable (UUID); cada link muestra SOLO su cronograma.
// Devuelve los datos + el HTML renderizado con el estado y firmas actuales.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};

    if (!token || typeof token !== "string") {
      return Response.json({ error: "Enlace inválido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.DocumentoProyecto.filter({ token });
    const doc = found?.[0] || null;
    if (!doc) return Response.json({ error: "Cronograma no encontrado o enlace inválido" }, { status: 404 });
    if (doc.doc_type !== "cronograma") return Response.json({ error: "Documento inválido" }, { status: 400 });

    const stages = doc.stages_snapshot || [];
    const totalStages = stages.length;
    const hechas = stages.filter((s) => s.status === "done").length;
    const progressPct = totalStages ? Math.round((hechas / totalStages) * 100) : 0;
    const endDate = stages.length ? stages[stages.length - 1].end_date : "";

    const html = buildCronogramaHTML({
      folio: doc.folio, fecha: (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name, projectTitle: doc.project_title,
      stages, progressPct, hechas, total: totalStages,
      endDate, team: [], nextMilestone: null,
      cronogramaStatus: doc.cronograma_status || "borrador",
      bidSignedBy: doc.bid_signed_by, bidSignedAt: doc.bid_signed_at, bidSignatureUrl: doc.bid_signature_url,
      clientSignedBy: doc.client_signed_by, clientSignedAt: doc.client_signed_at, clientSignatureUrl: doc.client_signature_url,
    });

    return Response.json({
      folio: doc.folio,
      client_name: doc.client_name || "",
      project_title: doc.project_title || "",
      stages,
      cronograma_status: doc.cronograma_status || "borrador",
      cronograma_version: doc.cronograma_version || 1,
      bid_signed_by: doc.bid_signed_by || "",
      bid_signed_at: doc.bid_signed_at || "",
      client_signed_by: doc.client_signed_by || "",
      client_signed_at: doc.client_signed_at || "",
      client_sign_due_date: doc.client_sign_due_date || "",
      html,
      file_name: doc.file_name || cronogramaFileName(doc.folio, doc.client_name),
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar el cronograma" }, { status: 500 });
  }
});
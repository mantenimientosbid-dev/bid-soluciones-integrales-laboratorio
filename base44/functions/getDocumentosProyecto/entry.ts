import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { htmlFromDocumentoRecord } from '../../shared/documentoHTML.js';

// Lista los documentos (recibos/cronogramas) generados para un proyecto.
// SOLO admin o arquitecto. Devuelve metadatos (sin HTML pesado — se regenera
// bajo demanda vía getDocumentoPublic al ver/descargar).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const docs = await sr.entities.DocumentoProyecto.filter({ project_id }, "-created_date", 200).catch(() => []);
    const list = (docs || []).map((d) => ({
      id: d.id,
      folio: d.folio,
      doc_type: d.doc_type,
      client_name: d.client_name || "",
      amount: d.amount || 0,
      total: d.total || 0,
      status: d.status || "",
      payment_concept: d.payment_concept || "",
      technician_name: d.technician_name || "",
      corte_fecha: d.corte_fecha || "",
      avance_fisico_pct: d.avance_fisico_pct,
      generated_by_name: d.generated_by_name || "",
      created_date: d.created_date || "",
      token: d.token,
      file_name: d.file_name || "",
      periodo_start: d.periodo_start || "",
      periodo_end: d.periodo_end || "",
      entries_count: (d.entries_snapshot || []).length,
      checklist_mode: d.checklist_mode || "",
      items_count: (d.checklist_items_snapshot || []).length,
      checklist_progress_pct: d.checklist_progress_pct || 0,
      admin_utilidad: d.admin_utilidad || 0,
      admin_margen_pct: d.admin_margen_pct || 0,
      admin_salud: d.admin_salud || "",
    }));

    return Response.json({ documents: list });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
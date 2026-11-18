import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildCronogramaHTML, cronogramaFileName } from '../../shared/documentoHTML.js';
import { calcCronogramaStages, addDays } from '../../shared/cronogramaFechas.js';

// Genera una NUEVA VERSIÓN del cronograma (v2, v3...) cuando cambian las fechas
// después de que ya estaba firmado/vigente. La versión anterior queda como
// "reemplazada". La nueva versión nace en "borrador" y sigue el mismo camino:
// el arquitecto la ajusta y firma, y el cliente vuelve a firmar.
// Auth: admin o arquitecto.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { document_id, new_start_date } = body || {};
    if (!document_id) return Response.json({ error: "Falta document_id" }, { status: 400 });

    const oldDoc = await sr.entities.DocumentoProyecto.get(document_id).catch(() => null);
    if (!oldDoc) return Response.json({ error: "Cronograma no encontrado" }, { status: 404 });
    if (oldDoc.doc_type !== "cronograma") return Response.json({ error: "No es un cronograma" }, { status: 400 });

    // Marcar el anterior como reemplazado
    await sr.entities.DocumentoProyecto.update(document_id, { cronograma_status: "reemplazado" });

    // Configuración
    const settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null;
    const skipSundays = settings?.cronograma_skip_sundays !== false;
    const clientSignDays = Number(settings?.cronograma_client_sign_days) || 7;

    // Calcular nuevas fechas partiendo de new_start_date (o hoy)
    const startDate = new_start_date || new Date().toISOString().slice(0, 10);
    const oldStages = (oldDoc.stages_snapshot || []).map(s => ({
      name: s.name,
      duration_days: 1, // No tenemos duration_days en el snapshot; usar 1 día por etapa
      notes: s.notes || "",
    }));

    // Intentar preservar las duration_days desde OpStage si hay proyecto
    if (oldDoc.project_id) {
      const opStages = await sr.entities.OpStage.filter({ project_id: oldDoc.project_id }, "order_index", 200).catch(() => []);
      if (opStages && opStages.length === oldStages.length) {
        opStages.slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).forEach((s, i) => {
          if (s.duration_days) oldStages[i].duration_days = Number(s.duration_days);
        });
      }
    }

    const stagesWithDates = calcCronogramaStages(oldStages, startDate, skipSundays);
    const endDate = stagesWithDates.length ? stagesWithDates[stagesWithDates.length - 1].end_date : startDate;

    // Folio CRG-YYMM-NN
    const today = new Date().toISOString().slice(0, 10);
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `CRG-${yy}${mm}-`;
    const allDocs = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (allDocs || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    const newVersion = (oldDoc.cronograma_version || 1) + 1;
    const clientSignDue = addDays(today, clientSignDays);

    const html = buildCronogramaHTML({
      folio, fecha: today, clientName: oldDoc.client_name,
      projectTitle: oldDoc.project_title,
      stages: stagesWithDates, progressPct: 0, hechas: 0, total: stagesWithDates.length,
      endDate, team: [], nextMilestone: null,
      cronogramaStatus: "borrador",
    });

    const fileName = cronogramaFileName(folio, oldDoc.client_name);

    const newDoc = await sr.entities.DocumentoProyecto.create({
      project_id: oldDoc.project_id,
      order_id: oldDoc.order_id || "",
      doc_type: "cronograma",
      folio, token, file_name: fileName,
      client_name: oldDoc.client_name,
      client_email: oldDoc.client_email,
      client_phone: oldDoc.client_phone,
      project_title: oldDoc.project_title,
      generated_by_name: acc.name || "BID",
      client_visible: true,
      stages_snapshot: stagesWithDates,
      cronograma_status: "borrador",
      cronograma_version: newVersion,
      cronograma_parent_id: document_id,
      skip_sundays: skipSundays,
      client_sign_due_date: clientSignDue,
    });

    return Response.json({
      ok: true, document_id: newDoc.id, folio, token,
      cronograma_status: "borrador", cronograma_version: newVersion,
      parent_folio: oldDoc.folio, stages: stagesWithDates, end_date: endDate, html,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
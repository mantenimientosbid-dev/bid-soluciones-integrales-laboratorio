import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildCronogramaHTML, cronogramaFileName } from '../../shared/documentoHTML.js';

// Genera un CRONOGRAMA ligado al proyecto tomando las ETAPAS REALES (OpStage).
// SOLO admin o arquitecto (accessInfo). DOBLE CIEGO: el HTML NO incluye costos
// internos ni pago del técnico — solo nombre, fechas, estado, progreso y personal (rol/cantidad).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    // Etapas reales (OpStage) ordenadas.
    const rawStages = await sr.entities.OpStage.filter({ project_id }, "order_index", 200).catch(() => []);
    const stages = (rawStages || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((s) => {
      const done = s.status === "finalizado" || !!s.completed_at;
      const active = !done && Number(s.progress) > 0;
      return {
        name: s.name || "Etapa",
        start_date: s.start_date || "",
        end_date: s.end_date || "",
        status: done ? "done" : active ? "active" : "pending",
        progress: Math.max(0, Math.min(100, Math.round(Number(s.progress) || 0))),
      };
    });

    const totalStages = stages.length;
    const hechas = stages.filter((s) => s.status === "done").length;
    const progressPct = totalStages ? Math.round((hechas / totalStages) * 100) : 0;

    // Personal asignado (OpAssignment) — solo rol/cantidad, sin costos (doble ciego).
    const rawAsg = await sr.entities.OpAssignment.filter({ project_id }).catch(() => []);
    const teamMap = {};
    (rawAsg || []).forEach((a) => {
      const role = a.technician_name || "Personal";
      teamMap[role] = (teamMap[role] || 0) + 1;
    });
    const team = Object.keys(teamMap).map((role) => ({ role, count: teamMap[role] }));

    // Próximo hito: primera etapa no completada.
    const nextIdx = stages.findIndex((s) => s.status !== "done");
    const nextMilestone = nextIdx >= 0
      ? { label: stages[nextIdx].name, date: stages[nextIdx].start_date || stages[nextIdx].end_date || "" }
      : null;

    // Cliente desde la orden si existe.
    let clientName = project.client_name || "Cliente";
    if (project.order_id) {
      const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
      if (order) clientName = order.client_name || clientName;
    }

    // Folio CRG-YYMM-NN
    const today = new Date().toISOString().slice(0, 10);
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `CRG-${yy}${mm}-`;
    const existing = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (existing || []).filter((d) => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    const html = buildCronogramaHTML({
      folio, fecha: today, clientName,
      projectTitle: project.title || "",
      stages, progressPct, hechas, total: totalStages,
      endDate: project.end_date || "",
      team, nextMilestone,
    });

    const fileName = cronogramaFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id, order_id: project.order_id || "",
      doc_type: "cronograma", folio, token, file_name: fileName,
      client_name: clientName, project_title: project.title || "",
      generated_by_name: acc.name || "BID",
      client_visible: true,
      stages_snapshot: stages,
    });

    return Response.json({
      document_id: doc.id, folio, token, html, file_name: fileName, doc_type: "cronograma",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
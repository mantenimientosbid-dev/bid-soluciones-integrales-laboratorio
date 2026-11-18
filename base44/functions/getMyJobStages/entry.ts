import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { resolveTechOrder, resolveProjectIdForOrder } from '../../shared/techOrderAccess.js';

// El técnico VE las etapas (OpStage) del proyecto ligado a SU trabajo (orden).
// Validación fail-closed: la orden debe ser del técnico. DOBLE CIEGO: no expone
// costos ni margen (solo nombre, estado, orden, progreso, fechas). Solo lectura aquí;
// los cambios de estado se hacen desde "Mi día" (setMyDayStageStatus).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) return Response.json({ error: "Autenticación requerida" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { order_id } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    const sr = base44.asServiceRole;
    const techs = await sr.entities.Technician.filter({ email: user.email }).catch(() => []);
    if (!techs.length) return Response.json({ error: "No tienes perfil de técnico" }, { status: 403 });
    const tech = techs[0];

    // Soporte para ids sintéticos proj:<project_id> (proyectos cuyo lead fue
    // eliminado y no tienen orden real). El bider VE y trabaja las etapas del
    // OpProject directamente, sin orden. Validación fail-closed: el técnico
    // debe ser responsable de una etapa del proyecto O tener OpAssignment.
    if (String(order_id).startsWith("proj:")) {
      const projectId = String(order_id).slice(5);
      let project = null;
      try { project = await sr.entities.OpProject.get(projectId); } catch (_) { project = null; }
      if (!project) return Response.json({ has_project: false, stages: [], summary: "Proyecto no encontrado." });

      // Validar pertenencia: responsable de etapa o asignación en el proyecto
      const stageOwns = await sr.entities.OpStage.filter({ responsible_technician_id: tech.id, project_id: projectId }).catch(() => []);
      const assignOwns = await sr.entities.OpAssignment.filter({ technician_id: tech.id, project_id: projectId }).catch(() => []);
      if (!(stageOwns?.length) && !(assignOwns?.length)) {
        return Response.json({ error: "No tienes asignado este trabajo" }, { status: 403 });
      }

      const raw = await sr.entities.OpStage.filter({ project_id: projectId }, "order_index", 200).catch(() => []);
      const stages = (raw || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((s) => {
        const done = s.status === "finalizado" || !!s.completed_at;
        const inProg = !done && (Number(s.progress) > 0);
        return {
          id: s.id, name: s.name || "Etapa", order_index: s.order_index || 0,
          status: s.status || "programado",
          progress: Math.max(0, Math.min(100, Math.round(Number(s.progress) || 0))),
          start_date: s.start_date || "", end_date: s.end_date || "",
          adelantada: !!s.adelantada, completed_at: s.completed_at || "",
          client_status: done ? "hecha" : inProg ? "en_progreso" : "pendiente",
        };
      });
      const total = stages.length;
      const hechas = stages.filter((s) => s.client_status === "hecha").length;
      const progress_pct = total ? Math.round((hechas / total) * 100) : 0;
      const currentIdx = stages.findIndex((s) => s.client_status !== "hecha");
      return Response.json({
        has_project: true, project_id: projectId, project_title: project.title || "",
        client_name: project.client_name || "", progress_pct, total, hechas,
        current_stage_name: currentIdx >= 0 ? stages[currentIdx].name : "", stages,
      });
    }

    const access = await resolveTechOrder(base44, tech, order_id);
    if (!access.allowed) return Response.json({ error: access.reason || "No tienes asignado este trabajo" }, { status: 403 });

    const projectId = access.projectId || await resolveProjectIdForOrder(sr, order_id);
    if (!projectId) {
      return Response.json({ has_project: false, stages: [], summary: "Este trabajo aún no tiene etapas definidas." });
    }

    let project = null;
    try { project = await sr.entities.OpProject.get(projectId); } catch (_) { project = null; }

    const raw = await sr.entities.OpStage.filter({ project_id: projectId }, "order_index", 200).catch(() => []);
    const stages = (raw || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((s) => {
      const done = s.status === "finalizado" || !!s.completed_at;
      const inProg = !done && (Number(s.progress) > 0);
      return {
        id: s.id,
        name: s.name || "Etapa",
        order_index: s.order_index || 0,
        status: s.status || "programado",
        progress: Math.max(0, Math.min(100, Math.round(Number(s.progress) || 0))),
        start_date: s.start_date || "",
        end_date: s.end_date || "",
        adelantada: !!s.adelantada,
        completed_at: s.completed_at || "",
        client_status: done ? "hecha" : inProg ? "en_progreso" : "pendiente",
      };
    });

    const total = stages.length;
    const hechas = stages.filter((s) => s.client_status === "hecha").length;
    const progress_pct = total ? Math.round((hechas / total) * 100) : 0;
    const currentIdx = stages.findIndex((s) => s.client_status !== "hecha");
    const current_stage_name = currentIdx >= 0 ? stages[currentIdx].name : "";

    return Response.json({
      has_project: true,
      project_id: projectId,
      project_title: project?.title || "",
      client_name: project?.client_name || access.order?.client_name || "",
      progress_pct,
      total,
      hechas,
      current_stage_name,
      stages,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar las etapas" }, { status: 500 });
  }
});
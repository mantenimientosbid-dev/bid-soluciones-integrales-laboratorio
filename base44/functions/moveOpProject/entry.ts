import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { accessInfo } from '../../shared/obraAccess.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    // Autorización: solo admin o arquitecto/responsable de obra pueden mover
    // el cronograma de un proyecto. Fail-closed.
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json();
    const projectId = body?.project_id;
    const newStartDate = body?.new_start_date; // YYYY-MM-DD

    if (!projectId || !newStartDate) {
      return Response.json({ error: "project_id y new_start_date son requeridos" }, { status: 400 });
    }

    const log = (m) => console.log(`[moveOpProject] ${m}`);

    const project = await base44.asServiceRole.entities.OpProject.filter({ id: projectId });
    const p = Array.isArray(project) ? project[0] : project;
    if (!p) {
      return Response.json({ error: "proyecto no encontrado" }, { status: 404 });
    }

    const oldStart = p.start_date;
    const oldEnd = p.end_date;

    // Conservar duración
    const days = (s, e) => {
      if (!s || !e) return 0;
      return Math.round((new Date(e) - new Date(s)) / (1000 * 60 * 60 * 24));
    };
    const duration = days(oldStart, oldEnd);

    // Calcular nuevas fechas
    const newStart = newStartDate;
    const newEndObj = new Date(newStartDate);
    newEndObj.setDate(newEndObj.getDate() + duration);
    const newEnd = newEndObj.toISOString().slice(0, 10);

    // Delta en días para desplazar etapas
    const deltaDays = days(oldStart, newStart);

    log(`oldStart=${oldStart} oldEnd=${oldEnd} newStart=${newStart} newEnd=${newEnd} delta=${deltaDays}`);

    // 1) Actualizar OpProject
    await base44.asServiceRole.entities.OpProject.update(projectId, {
      start_date: newStart,
      end_date: newEnd,
    });

    // 2) Desplazar OpStage proporcionalmente
    const stages = await base44.asServiceRole.entities.OpStage.filter({ project_id: projectId });
    for (const s of stages) {
      const updates = {};
      if (s.start_date) {
        const d = new Date(s.start_date);
        d.setDate(d.getDate() + deltaDays);
        updates.start_date = d.toISOString().slice(0, 10);
      }
      if (s.end_date) {
        const d = new Date(s.end_date);
        d.setDate(d.getDate() + deltaDays);
        updates.end_date = d.toISOString().slice(0, 10);
      }
      if (Object.keys(updates).length > 0) {
        await base44.asServiceRole.entities.OpStage.update(s.id, updates);
      }
    }

    // 3) Si tiene order_id, actualizar PipelineLead
    if (p.order_id && p.order_id.trim() !== "") {
      const leads = await base44.asServiceRole.entities.PipelineLead.filter({ id: p.order_id });
      const lead = Array.isArray(leads) ? leads[0] : leads;
      if (lead) {
        await base44.asServiceRole.entities.PipelineLead.update(lead.id, {
          service_date: newStart,
        });
      }
    }

    // 4) Registrar en OpAuditLog
    await base44.asServiceRole.entities.OpAuditLog.create({
      entity: "OpProject",
      entity_id: projectId,
      action: "move",
      field: "start_date",
      old_value: oldStart || "",
      new_value: newStart,
      actor: "usuario",
      city: p.city || "",
      timestamp: new Date().toISOString(),
    });

    // 5) Recalcular status (reutiliza recalcularEstado)
    try {
      await base44.asServiceRole.functions.invoke("recalcularEstado", {});
    } catch (e) {
      log(`recalcularEstado falló: ${e.message}`);
    }

    return Response.json({
      ok: true,
      project_id: projectId,
      old_start: oldStart,
      new_start: newStart,
      old_end: oldEnd,
      new_end: newEnd,
      stages_shifted: stages.length,
      delta_days: deltaDays,
    });
  } catch (error) {
    console.error(`[moveOpProject] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
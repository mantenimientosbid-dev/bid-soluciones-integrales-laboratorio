import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { resolveServiceOrderIdForProject } from '../../shared/techOrderAccess.js';

// Asigna un bider (OpAssignment) a un proyecto. SOLO admin o arquitecto.
// Reusa la asignación con FIRMA+HISTORIAL (AsignacionHistorial) y la lógica de
// conflictos del Ops Dashboard (mismo bider, misma fecha => conflicto + alerta).
// Sincroniza ServiceOrder.technician_id si la orden no tenía técnico. Aditivo.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id, technician_id, date, shift, hours, cost_day, signature_url, stage_id } = body || {};
    if (!project_id || !technician_id) return Response.json({ error: "project_id y technician_id requeridos" }, { status: 400 });
    if (!signature_url) return Response.json({ error: "Firma requerida para respaldar la decisión" }, { status: 400 });

    const sr = base44.asServiceRole;
    // Si es asignación por etapa y no se proveyó date, resolver desde la etapa
    let assignDate = date;
    if (!assignDate && stage_id) {
      const stage = await sr.entities.OpStage.get(stage_id).catch(() => null);
      assignDate = stage?.start_date || new Date().toISOString().slice(0, 10);
    }
    if (!assignDate) return Response.json({ error: "date requerido (o stage_id con start_date)" }, { status: 400 });
    const [projArr, techs] = await Promise.all([
      sr.entities.OpProject.filter({ id: project_id }).catch(() => []),
      sr.entities.Technician.filter({ id: technician_id }).catch(() => []),
    ]);
    const project = projArr?.[0];
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });
    const tech = techs?.[0];
    if (!tech) return Response.json({ error: "Técnico no encontrado" }, { status: 404 });

    const jornada = shift === "media_jornada" ? "media_jornada" : "jornada_completa";
    const cost = cost_day === "" || cost_day == null ? undefined : Number(cost_day);
    const hrs = hours === "" || hours == null ? (jornada === "media_jornada" ? 4 : 8) : Number(hours);

    // 1. Crear asignación (con stage_id si es asignación por etapa)
    const newAssign = await sr.entities.OpAssignment.create({
      project_id,
      stage_id: stage_id || "",
      technician_id: tech.id,
      technician_name: tech.name || "",
      date: assignDate,
      shift: jornada,
      hours: hrs,
      rate_day: cost,
      cost_day: cost,
      is_conflict: false,
    });

    // 2. Conflictos: mismo bider, misma fecha
    const sameDay = await sr.entities.OpAssignment.filter({ technician_id: tech.id, date: assignDate }).catch(() => []);
    const others = (sameDay || []).filter(a => a.id !== newAssign.id);
    if (others.length > 0) {
      await sr.entities.OpAssignment.update(newAssign.id, { is_conflict: true }).catch(() => {});
      await Promise.all(others.map(o => sr.entities.OpAssignment.update(o.id, { is_conflict: true }).catch(() => {})));
      await sr.entities.OpAlert.create({
        type: "bider_doble", severity: "warning",
        technician_id: tech.id, project_id,
        title: "Técnico asignado a 2 proyectos el mismo día",
        resolved: false, auto: true,
      }).catch(() => {});
    }

    // 2b. Si es asignación por etapa, setear responsible_technician_id en OpStage
    if (stage_id) {
      await sr.entities.OpStage.update(stage_id, { responsible_technician_id: tech.id }).catch(() => {});
    }

    // 3. Sincronizar orden + historial con firma (reusa flujo de asignarBider)
    let action = "asignar";
    let orderId = null;
    try { orderId = await resolveServiceOrderIdForProject(sr, project.order_id); } catch (_) {}
    if (orderId) {
      const ord = await sr.entities.ServiceOrder.get(orderId).catch(() => null);
      if (ord) {
        const previousTechId = ord.technician_id || "";
        action = previousTechId && previousTechId !== tech.id ? "reasignar" : "asignar";
        if (!previousTechId) {
          await sr.entities.ServiceOrder.update(orderId, {
            technician_id: tech.id,
            technician_name: tech.name || ord.technician_name || "",
            shift: jornada,
          }).catch(() => {});
        }
        let folio = "";
        try {
          const cots = await sr.entities.Cotizacion.filter({ linked_order_id: orderId }).catch(() => []);
          folio = cots?.[0]?.folio || "";
        } catch (_) {}
        await sr.entities.AsignacionHistorial.create({
          order_id: orderId,
          folio,
          technician_id: tech.id,
          technician_name: tech.name || "",
          assigned_by_user_id: acc.userId || "",
          assigned_by_name: acc.name || "",
          assigned_by_role: acc.role || "admin",
          signature_url,
          action,
          date: new Date().toISOString(),
        }).catch(() => {});
      }
    }

    return Response.json({ ok: true, assignment: newAssign, action, technician: tech.name });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
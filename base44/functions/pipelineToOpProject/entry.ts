import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { materializarPropuestaObra } from '../../shared/materializarPropuestaObra.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const payload = await req.json();
    const event = payload?.event || {};
    const data = payload?.data || null;
    const oldData = payload?.old_data || null;

    const entityId = event?.entity_id || data?.id;

    if (!entityId) {
      return Response.json({ skipped: true, reason: "missing entity id" });
    }

    // Si payload_too_large, fetch el registro
    let lead = data;
    if (!lead && payload?.payload_too_large) {
      const fetched = await base44.asServiceRole.entities.PipelineLead.filter({ id: entityId });
      lead = Array.isArray(fetched) ? fetched[0] : fetched;
    }

    if (!lead) {
      return Response.json({ skipped: true, reason: "no data" });
    }

    // El campo de etapa en PipelineLead es "stage". El valor que representa
    // "Agendado" dentro del enum definido es "programados".
    const STAGE_FIELD = "stage";
    const TARGET_VALUE = "programados";

    const currentStage = lead[STAGE_FIELD];

    // Solo proceder si la etapa actual es el valor objetivo
    if (currentStage !== TARGET_VALUE) {
      return Response.json({ skipped: true, reason: `stage is "${currentStage}", not "${TARGET_VALUE}"` });
    }

    // Idempotencia: usar el order_id CANONICAL (linked_order_id de la ServiceOrder
    // si existe) para que coincida con el OpProject que crea generarCronogramaAuto
    // al agendar. Así NO se duplica el proyecto por trabajo.
    const linkedOrderId = lead.linked_order_id || "";
    const orderIdForProject = linkedOrderId || entityId;
    let existing = await base44.asServiceRole.entities.OpProject.filter({ order_id: orderIdForProject });
    let existingProject = Array.isArray(existing) ? existing[0] : existing;
    // Fallback: si ya existía un proyecto creado con order_id = lead.id (legacy),
    // reutilizarlo para no duplicar.
    if (!existingProject && linkedOrderId) {
      const existing2 = await base44.asServiceRole.entities.OpProject.filter({ order_id: entityId });
      existingProject = (Array.isArray(existing2) ? existing2[0] : existing2);
    }

    // Mapeo de datos del lead al proyecto
    // start_date = stage_entered_at del PipelineLead (fecha de entrada a la etapa actual)
    // Normalizar a YYYY-MM-DD
    const normalizeDate = (val) => {
      if (!val) return null;
      if (typeof val === "string") return val.slice(0, 10);
      if (val instanceof Date) return val.toISOString().slice(0, 10);
      return null;
    };

    const startDateStr = normalizeDate(lead.stage_entered_at || lead.created_date);
    // end_date = start_date + 1 día (si start_date existe y no hay end_date explícito)
    let endDateStr = null;
    if (startDateStr) {
      const start = new Date(startDateStr + "T00:00:00Z");
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      endDateStr = end.toISOString().slice(0, 10);
    }

    const projectData = {
      order_id: orderIdForProject,
      is_manual: false,
      title: lead.client_name ? `Proyecto ${lead.client_name}` : `Proyecto ${entityId.slice(-6)}`,
      client_name: lead.client_name || "",
      city: lead.city || "",
      address: lead.address || lead.service_address || "",
      service_type: lead.service_type || lead.service || "",
      coordinator: lead.coordinator || lead.assigned_bider || "",
      ...(startDateStr ? { start_date: startDateStr, end_date: endDateStr } : {}),
      revenue: lead.total_price != null ? lead.total_price : (lead.estimated_amount != null ? lead.estimated_amount : undefined),
      created_from: "pipeline",
      status: "programado",
      progress: 0,
    };

    if (existingProject) {
      // Actualizar datos básicos en vez de crear otro
      const updated = await base44.asServiceRole.entities.OpProject.update(existingProject.id, {
        title: projectData.title,
        client_name: projectData.client_name,
        city: projectData.city,
        address: projectData.address,
        service_type: projectData.service_type,
        coordinator: projectData.coordinator,
        start_date: projectData.start_date,
        end_date: projectData.end_date,
        revenue: projectData.revenue,
        created_from: "pipeline",
      });

      await base44.asServiceRole.entities.OpAuditLog.create({
        entity: "OpProject",
        entity_id: updated.id,
        action: "update",
        field: "origen",
        new_value: "Pipeline:Agendado",
        actor: "sistema",
        city: projectData.city || "",
        timestamp: new Date().toISOString(),
      });

      // Materializar la propuesta de BIDAI/cotización en OpStage + OpMaterial
      // (idempotente). Así el proyecto NO sale vacío al agendar desde el pipeline.
      try { await materializarPropuestaObra(base44, { project_id: updated.id }); }
      catch (e) { console.log("[pipelineToOpProject] materializar error:", e?.message || e); }

      return Response.json({ ok: true, action: "updated", project_id: updated.id });
    }

    // Crear nuevo OpProject
    const created = await base44.asServiceRole.entities.OpProject.create(projectData);

    await base44.asServiceRole.entities.OpAuditLog.create({
      entity: "OpProject",
      entity_id: created.id,
      action: "create",
      field: "origen",
      new_value: "Pipeline:Agendado",
      actor: "sistema",
      city: projectData.city || "",
      timestamp: new Date().toISOString(),
    });

    // Materializar la propuesta de BIDAI/cotización en OpStage + OpMaterial
    // (idempotente). Así el proyecto NO sale vacío al agendar desde el pipeline.
    try { await materializarPropuestaObra(base44, { project_id: created.id }); }
    catch (e) { console.log("[pipelineToOpProject] materializar error:", e?.message || e); }

    return Response.json({ ok: true, action: "created", project_id: created.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const payload = await req.json();
    const event = payload?.event || {};
    const data = payload?.data || null;
    const oldData = payload?.old_data || null;
    const changedFields = payload?.changed_fields || [];

    const leadId = event?.entity_id || data?.id;
    if (!leadId) {
      return Response.json({ skipped: true, reason: "missing lead id" });
    }

    // Only process created_date changes (rare, but sync if it happens)
    if (!changedFields.includes("created_date")) {
      return Response.json({ skipped: true, reason: "created_date not changed" });
    }

    let lead = data;
    if (!lead && payload?.payload_too_large) {
      const fetched = await base44.asServiceRole.entities.PipelineLead.filter({ id: leadId });
      lead = Array.isArray(fetched) ? fetched[0] : fetched;
    }
    if (!lead) {
      return Response.json({ skipped: true, reason: "no lead data" });
    }

    const newDate = lead.created_date || null;
    const oldDate = oldData ? (oldData.created_date ?? null) : null;

    // Find OpProject whose order_id equals this lead's _id
    const projects = await base44.asServiceRole.entities.OpProject.filter({ order_id: leadId });
    const projectList = Array.isArray(projects) ? projects : [projects];
    const project = projectList.filter(Boolean)[0];

    if (!project) {
      return Response.json({ skipped: true, reason: "no OpProject with this order_id", lead_id: leadId });
    }

    const oldValueStr = project.start_date != null ? String(project.start_date) : "";
    const newValueStr = newDate != null ? String(newDate) : "";

    // Update start_date on the OpProject to match the pipeline's service_date
    await base44.asServiceRole.entities.OpProject.update(project.id, {
      start_date: newDate || null,
    });

    // Verify the change was actually persisted
    const verifyProjects = await base44.asServiceRole.entities.OpProject.filter({ id: project.id });
    const verifiedProject = Array.isArray(verifyProjects) ? verifyProjects[0] : verifyProjects;
    const verifiedDate = verifiedProject?.start_date ?? null;
    const verifiedStr = verifiedDate ? String(verifiedDate).slice(0, 10) : "";
    const expectedStr = newDate ? String(newDate).slice(0, 10) : "";
    const saved = verifiedStr === expectedStr;

    // Audit log: entity="OpProject", field="start_date"
    await base44.asServiceRole.entities.OpAuditLog.create({
      entity: "OpProject",
      entity_id: project.id,
      action: "update",
      field: "start_date",
      old_value: oldValueStr,
      new_value: newValueStr,
      actor: "usuario",
      city: project.city || "",
      timestamp: new Date().toISOString(),
    });

    return Response.json({
      ok: true,
      saved,
      project_id: project.id,
      lead_id: leadId,
      old_value: oldValueStr,
      new_value: newValueStr,
      verified_value: verifiedStr,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
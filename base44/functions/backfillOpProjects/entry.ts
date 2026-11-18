import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Validar admin
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    // Recoger todos los PipelineLead en etapa "programados" y "en_ejecucion"
    const TARGET_STAGES = ['programados', 'en_ejecucion'];
    const leads = [];
    for (const stage of TARGET_STAGES) {
      const items = await base44.asServiceRole.entities.PipelineLead.filter({ stage });
      if (Array.isArray(items)) leads.push(...items);
    }

    let createdCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (const lead of leads) {
      try {
        // Idempotencia: ¿ya existe OpProject con order_id = lead.id?
        const existing = await base44.asServiceRole.entities.OpProject.filter({ order_id: lead.id });
        const existingProject = Array.isArray(existing) ? existing[0] : existing;
        if (existingProject) {
          skippedCount++;
          continue;
        }

        const projectData = {
          order_id: lead.id,
          is_manual: false,
          title: lead.client_name ? `Proyecto ${lead.client_name}` : `Proyecto ${lead.id.slice(-6)}`,
          client_name: lead.client_name || "",
          city: lead.city || "",
          address: lead.address || lead.service_address || "",
          service_type: lead.service_type || lead.service || "",
          coordinator: lead.coordinator || lead.assigned_bider || "",
          start_date: lead.service_date || lead.agenda_date || new Date().toISOString().slice(0, 10),
          end_date: lead.end_date || undefined,
          revenue: lead.total_price != null ? lead.total_price : (lead.estimated_amount != null ? lead.estimated_amount : undefined),
          created_from: "pipeline",
          status: "programado",
          progress: 0,
        };

        const created = await base44.asServiceRole.entities.OpProject.create(projectData);

        await base44.asServiceRole.entities.OpAuditLog.create({
          entity: "OpProject",
          entity_id: created.id,
          action: "create",
          field: "origen",
          new_value: "Pipeline:Backfill",
          actor: user.email || "admin",
          city: projectData.city || "",
          timestamp: new Date().toISOString(),
        });

        createdCount++;
      } catch (err) {
        errors.push({ lead_id: lead.id, error: err.message });
      }
    }

    return Response.json({
      ok: true,
      total_leads: leads.length,
      created: createdCount,
      skipped_existing: skippedCount,
      errors,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
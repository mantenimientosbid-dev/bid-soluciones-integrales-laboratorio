import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const log = (msg) => console.log(`[resyncOpProjectDates] ${msg}`);

    const normalizeDate = (val) => {
      if (!val) return null;
      if (typeof val === "string") return val.slice(0, 10);
      if (val instanceof Date) {
        if (isNaN(val.getTime())) return null;
        return val.toISOString().slice(0, 10);
      }
      return null;
    };

    const addDay = (dateStr) => {
      if (!dateStr) return null;
      const start = new Date(dateStr + "T00:00:00Z");
      if (isNaN(start.getTime())) return null;
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      return end.toISOString().slice(0, 10);
    };

    // 1) Cargar todos los OpProject con order_id
    log("Cargando OpProject...");
    const allProjects = await base44.asServiceRole.entities.OpProject.list();
    const projectsWithOrder = allProjects.filter(p => p.order_id);
    log(`OpProject totales: ${allProjects.length}, con order_id: ${projectsWithOrder.length}`);

    if (!projectsWithOrder.length) {
      return Response.json({ ok: true, updated: 0, message: "No hay OpProject con order_id" });
    }

    // 2) Cargar PipelineLead para hacer match por _id = order_id
    log("Cargando PipelineLead...");
    const allLeads = await base44.asServiceRole.entities.PipelineLead.list();
    const leadById = {};
    for (const lead of allLeads) {
      leadById[lead.id] = lead;
    }
    log(`PipelineLead cargados: ${allLeads.length}`);

    // 3) Para cada OpProject, copiar created_date → start_date y end_date = start_date + 1 día si vacío
    let updatedCount = 0;
    const updatedIds = [];

    for (const proj of projectsWithOrder) {
      const lead = leadById[proj.order_id];
      if (!lead) {
        log(`OpProject ${proj.id} (order_id=${proj.order_id}): PipelineLead no encontrado, saltando`);
        continue;
      }

      let stageDate;
      try {
        stageDate = normalizeDate(lead.stage_entered_at || lead.created_date);
      } catch (e) {
        log(`OpProject ${proj.id}: error normalizando stage_entered_at="${lead.stage_entered_at}": ${e.message}`);
        continue;
      }
      if (!stageDate) {
        log(`OpProject ${proj.id} (lead ${lead.id}): stage_entered_at vacío, saltando`);
        continue;
      }

      const updates = {};
      // start_date = stage_entered_at (siempre, para alinear con Pipeline)
      if (proj.start_date !== stageDate) {
        updates.start_date = stageDate;
      }
      // end_date = start_date + 1 día si está vacío o si start_date cambió
      const expectedEndDate = addDay(stageDate);
      const currentDerivedEnd = proj.start_date ? addDay(proj.start_date) : null;
      if (!proj.end_date || (currentDerivedEnd && proj.end_date === currentDerivedEnd)) {
        if (proj.end_date !== expectedEndDate) {
          updates.end_date = expectedEndDate;
        }
      }

      if (Object.keys(updates).length > 0) {
        await base44.asServiceRole.entities.OpProject.update(proj.id, updates);
        updatedCount++;
        updatedIds.push(proj.id);
        log(`OpProject ${proj.id}: actualizado start_date=${updates.start_date || serviceDate}, end_date=${updates.end_date || proj.end_date}`);
      }
    }

    log(`Total actualizados: ${updatedCount}`);

    // 4) Recalcular estado de todos los proyectos (service role)
    try {
      await base44.asServiceRole.functions.invoke('recalcularEstado', {});
      log("Estado recalculado");
    } catch (e) {
      log(`Error al recalcular estado: ${e.message}`);
    }

    return Response.json({
      ok: true,
      total_with_order_id: projectsWithOrder.length,
      leads_found: allLeads.length,
      updated: updatedCount,
      updated_ids: updatedIds,
    });
  } catch (error) {
    console.error(`[resyncOpProjectDates] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
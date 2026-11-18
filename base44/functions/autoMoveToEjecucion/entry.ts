import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const log = (msg) => console.log(`[autoMoveToEjecucion] ${msg}`);

    // Fecha de hoy en zona America/Mexico_City (YYYY-MM-DD)
    const now = new Date();
    const mexicoDate = new Date(now.toLocaleString("en-US", { timeZone: "America/Mexico_City" }));
    const todayStr = mexicoDate.toISOString().slice(0, 10);

    log(`Fecha de hoy (Mexico): ${todayStr}`);

    // Cargar todos los leads en etapa "programados"
    const leads = await base44.asServiceRole.entities.PipelineLead.filter({ stage: "programados" });
    log(`Leads en programados: ${leads.length}`);

    let moved = 0;
    const movedLeads = [];

    for (const lead of leads) {
      if (!lead.service_date) {
        log(`Lead ${lead.folio || lead.id}: sin service_date, saltando`);
        continue;
      }

      const serviceDate = String(lead.service_date).slice(0, 10);

      // Si la fecha de servicio ya llegó o pasó, mover a en_ejecucion
      if (serviceDate <= todayStr) {
        await base44.asServiceRole.entities.PipelineLead.update(lead.id, {
          stage: "en_ejecucion",
          stage_entered_at: new Date().toISOString(),
        });
        moved++;
        movedLeads.push({ id: lead.id, folio: lead.folio, client: lead.client_name, service_date: serviceDate });
        log(`Lead ${lead.folio || lead.id} movido a en_ejecucion (service_date=${serviceDate})`);
      }
    }

    log(`Total movidos: ${moved}`);

    return Response.json({
      ok: true,
      today: todayStr,
      checked: leads.length,
      moved,
      moved_leads: movedLeads,
    });
  } catch (error) {
    console.error(`[autoMoveToEjecucion] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
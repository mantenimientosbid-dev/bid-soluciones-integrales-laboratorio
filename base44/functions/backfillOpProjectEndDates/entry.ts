import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Forbidden: Admin access required' }, { status: 403 });
    }

    const projects = await base44.asServiceRole.entities.OpProject.filter({});

    let updated = 0;
    let skipped = 0;
    const errors = [];
    const todayStr = () => new Date().toISOString().slice(0, 10);

    for (const p of projects) {
      try {
        if (p.end_date) {
          skipped++;
          continue;
        }

        const startDateStr = p.start_date || todayStr();
        const start = new Date(startDateStr + "T00:00:00Z");
        const end = new Date(start.getTime() + 1 * 24 * 60 * 60 * 1000);
        const endDateStr = end.toISOString().slice(0, 10);

        await base44.asServiceRole.entities.OpProject.update(p.id, {
          start_date: startDateStr,
          end_date: endDateStr,
        });

        await base44.asServiceRole.entities.OpAuditLog.create({
          entity: "OpProject",
          entity_id: p.id,
          action: "update",
          field: "end_date",
          old_value: "",
          new_value: endDateStr,
          actor: user.email || "admin",
          city: p.city || "",
          timestamp: new Date().toISOString(),
        });

        updated++;
      } catch (err) {
        errors.push({ project_id: p.id, error: err.message });
      }
    }

    return Response.json({
      ok: true,
      total_projects: projects.length,
      updated_end_date: updated,
      skipped_has_end_date: skipped,
      errors,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
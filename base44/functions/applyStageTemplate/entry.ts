import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { accessInfo } from '../../shared/obraAccess.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    // Autorización: solo admin o arquitecto/responsable de obra pueden reemplazar
    // las etapas de un proyecto. Fail-closed.
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json();
    const log = (m) => console.log(`[applyStageTemplate] ${m}`);

    const projectId = body?.project_id;
    const templateId = body?.template_id;
    if (!projectId || !templateId) {
      return Response.json({ error: "project_id y template_id son requeridos" }, { status: 400 });
    }

    const project = await base44.asServiceRole.entities.OpProject.filter({ id: projectId });
    const p = Array.isArray(project) ? project[0] : project;
    if (!p) {
      return Response.json({ error: "proyecto no encontrado" }, { status: 404 });
    }

    const items = await base44.asServiceRole.entities.OpTemplateItem.filter({ template_id: templateId });
    items.sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
    log(`proyecto=${projectId} template=${templateId} items=${items.length}`);

    // Eliminar etapas existentes del proyecto (reemplazo limpio)
    const existing = await base44.asServiceRole.entities.OpStage.filter({ project_id: projectId });
    for (const s of existing) {
      await base44.asServiceRole.entities.OpStage.delete(s.id);
    }
    log(`etapas eliminadas=${existing.length}`);

    const startDate = p.start_date ? new Date(p.start_date) : new Date();
    const created = [];

    // Crear etapas a partir de los items; encadenar dependencias simples
    const idMap = {}; // order_index -> nuevo id
    let cursor = new Date(startDate);

    for (const item of items) {
      const start = new Date(cursor);
      const dur = item.duration_days || 1;
      const end = new Date(start);
      end.setDate(end.getDate() + (dur - 1));

      const newStage = await base44.asServiceRole.entities.OpStage.create({
        project_id: projectId,
        name: item.name,
        order_index: item.order_index || 0,
        duration_days: dur,
        start_date: start.toISOString().slice(0, 10),
        end_date: end.toISOString().slice(0, 10),
        depends_on: "", // se llena después
        material_required: item.material_required || "",
        cost_estimated: item.cost_estimated || 0,
        hours_estimated: item.hours_estimated || 0,
        status: "programado",
        priority: "media",
        progress: 0,
        is_critical: false,
      });

      idMap[item.order_index || 0] = newStage.id;
      created.push(newStage);

      // Avanzar cursor para la siguiente etapa (encadenamiento simple)
      cursor = new Date(end);
      cursor.setDate(cursor.getDate() + 1);
    }

    // Resuelve depends_on_index a ids reales
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.depends_on_index) continue;
      const indices = String(item.depends_on_index)
        .split(",")
        .map(s => s.trim())
        .filter(Boolean)
        .map(Number)
        .filter(n => !isNaN(n));
      const depIds = indices.map(idx => idMap[idx]).filter(Boolean);
      if (depIds.length > 0) {
        await base44.asServiceRole.entities.OpStage.update(created[i].id, {
          depends_on: depIds.join(","),
        });
      }
    }

    // Auditoría
    await base44.asServiceRole.entities.OpAuditLog.create({
      entity: "OpStage",
      entity_id: projectId,
      action: "create",
      field: "template",
      old_value: "",
      new_value: templateId,
      actor: "usuario",
      city: p.city || "",
      timestamp: new Date().toISOString(),
    });

    log(`etapas creadas=${created.length}`);
    return Response.json({ ok: true, created: created.length, stage_ids: created.map(s => s.id) });
  } catch (error) {
    console.error(`[applyStageTemplate] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
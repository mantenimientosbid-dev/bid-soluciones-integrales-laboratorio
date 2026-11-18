import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const payload = await req.json();
    const event = payload?.event || {};
    const data = payload?.data || null;
    const oldData = payload?.old_data || null;

    const entityId = event?.entity_id || data?.id;

    // Determinar entidad origen y project_id objetivo
    let sourceEntity = event?.entity_name;
    let projectId = null;

    if (!sourceEntity) {
      // Inferir por presencia de campos
      if (data && data.cost_day !== undefined) sourceEntity = "OpAssignment";
      else if (data && (data.cost_real !== undefined || data.material !== undefined)) sourceEntity = "OpMaterial";
    }

    let assignmentId = null;
    let materialId = null;

    if (sourceEntity === "OpAssignment") {
      assignmentId = entityId || (data && data.id);
      let assignment = data;
      if (!assignment && payload?.payload_too_large && assignmentId) {
        const fetched = await base44.asServiceRole.entities.OpAssignment.filter({ id: assignmentId });
        assignment = Array.isArray(fetched) ? fetched[0] : fetched;
      }
      // project_id puede venir en data o en old_data (si fue borrado)
      projectId = (assignment && assignment.project_id) || (oldData && oldData.project_id);
    } else if (sourceEntity === "OpMaterial") {
      materialId = entityId || (data && data.id);
      let material = data;
      if (!material && payload?.payload_too_large && materialId) {
        const fetched = await base44.asServiceRole.entities.OpMaterial.filter({ id: materialId });
        material = Array.isArray(fetched) ? fetched[0] : fetched;
      }
      projectId = (material && material.project_id) || (oldData && oldData.project_id);
    }

    if (!projectId) {
      return Response.json({ skipped: true, reason: "no project_id" });
    }

    const log = (msg) => console.log(`[recalcularCostos] ${msg}`);

    // Recalcular cost_labor_real = suma de cost_day de todas las OpAssignment del proyecto
    const assignments = await base44.asServiceRole.entities.OpAssignment.filter({ project_id: projectId });
    const costLaborReal = (Array.isArray(assignments) ? assignments : [])
      .reduce((acc, a) => acc + (a.cost_day || 0), 0);

    // Recalcular cost_materials_real = suma de cost_real de los OpMaterial del proyecto
    const materials = await base44.asServiceRole.entities.OpMaterial.filter({ project_id: projectId });
    const costMaterialsReal = (Array.isArray(materials) ? materials : [])
      .filter(m => m.status !== "cancelado")
      .reduce((acc, m) => acc + (m.cost_real || 0), 0);

    const updates = {
      cost_labor_real: costLaborReal,
      cost_materials_real: costMaterialsReal,
    };

    const updated = await base44.asServiceRole.entities.OpProject.update(projectId, updates);

    log(`proyecto=${projectId} labor=${costLaborReal} materiales=${costMaterialsReal}`);

    return Response.json({
      ok: true,
      project_id: projectId,
      cost_labor_real: costLaborReal,
      cost_materials_real: costMaterialsReal,
    });
  } catch (error) {
    console.error(`[recalcularCostos] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// CERRAR EL CICLO — compara el ESTIMADO de BIDAI contra el REAL de la ejecución.
// Reusa datos que ya viven en el sistema (NO duplica):
//   - Costo REAL de materiales: OpMaterial.cost_real del proyecto (status != cancelado).
//   - Costo REAL de mano de obra: OpAssignment.cost_day del proyecto.
//   - Tiempo REAL: OpStage hours_real (o (completed_at - start_date) en horas).
//   - Personal REAL: OpAssignment count distinct technician_id.
// Calcula y guarda la DESVIACIÓN y PRECISIÓN en el BidaiKnowledge.
// SOLO admin o arquitecto (accessInfo).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { knowledge_id, project_id, close_notes } = body || {};
    if (!knowledge_id && !project_id)
      return Response.json({ error: 'Falta knowledge_id o project_id' }, { status: 400 });

    // Buscar el registro de conocimiento
    let knowledge = null;
    if (knowledge_id) {
      knowledge = await sr.entities.BidaiKnowledge.get(knowledge_id).catch(() => null);
    }
    if (!knowledge && project_id) {
      const list = await sr.entities.BidaiKnowledge.filter({ project_id }, '-created_date', 20).catch(() => []);
      knowledge = (list || [])[0];
    }
    if (!knowledge) return Response.json({ error: 'No se encontró análisis de BIDAI para ese proyecto' }, { status: 404 });
    const pid = knowledge.project_id || project_id;
    if (!pid) return Response.json({ error: 'El análisis no tiene project_id vinculado' }, { status: 400 });

    // Cargar datos REALES del proyecto
    const [opMats, opAssigs, opStages] = await Promise.all([
      sr.entities.OpMaterial.filter({ project_id: pid }, '-created_date', 500).catch(() => []),
      sr.entities.OpAssignment.filter({ project_id: pid }, '-created_date', 500).catch(() => []),
      sr.entities.OpStage.filter({ project_id: pid }, '-created_date', 500).catch(() => []),
    ]);

    // Costo real de materiales (excluir cancelados)
    const realMats = (opMats || []).filter((m) => m.status !== 'cancelado' && m.cost_real != null);
    const realMaterialsTotal = realMats.reduce((s, m) => s + (Number(m.cost_real) || 0), 0);

    // Mapear costo real por material (unitario = total/qty) contra los estimados
    const matReal = (name) => {
      const n = String(name || '').toLowerCase();
      for (const m of realMats) {
        const mn = String(m.material || '').toLowerCase();
        if (mn && (mn.includes(n) || n.includes(mn)) && n.length > 2) {
          const qty = Number(m.quantity) || 0;
          const tot = Number(m.cost_real) || 0;
          return qty > 0 ? Math.round((tot / qty) * 100) / 100 : tot;
        }
      }
      return null;
    };
    const materials = (knowledge.materials || []).map((m) => {
      const rc = matReal(m.name);
      return rc != null ? { ...m, real_cost: rc } : { ...m, real_cost: 0 };
    });

    // Costo real de mano de obra (OpAssignment.cost_day)
    const realLaborTotal = (opAssigs || []).reduce((s, a) => s + (Number(a.cost_day) || 0), 0);

    // Tiempo real: OpStage hours_real (suma); si no, calcular de completed_at - start
    let realHours = 0;
    (opStages || []).forEach((st) => {
      if (st.hours_real && st.hours_real > 0) { realHours += Number(st.hours_real); return; }
      if (st.completed_at && st.start_date) {
        const ms = new Date(st.completed_at).getTime() - new Date(st.start_date).getTime();
        if (ms > 0) realHours += ms / 3600000;
      }
    });

    // Personal real: técnicos distintos asignados
    const techSet = new Set();
    (opAssigs || []).forEach((a) => { if (a.technician_id) techSet.add(a.technician_id); });
    const realCrew = techSet.size;

    const realTotal = Math.round((realMaterialsTotal + realLaborTotal) * 100) / 100;

    // Desviaciones y precisión
    const estTotal = Number(knowledge.estimated_total_cost) || 0;
    const estHours = Number(knowledge.estimated_hours_total) || 0;
    const devCost = estTotal > 0 ? Math.round(((realTotal - estTotal) / estTotal) * 1000) / 10 : null;
    const devTime = estHours > 0 ? Math.round(((realHours - estHours) / estHours) * 1000) / 10 : null;
    const accCost = devCost != null ? Math.max(0, Math.min(100, Math.round(100 - Math.abs(devCost)))) : null;
    const accTime = devTime != null ? Math.max(0, Math.min(100, Math.round(100 - Math.abs(devTime)))) : null;

    const finalizado = realTotal > 0 || realHours > 0;
    const updated = await sr.entities.BidaiKnowledge.update(knowledge.id, {
      real_materials_total: Math.round(realMaterialsTotal * 100) / 100,
      real_labor_total: Math.round(realLaborTotal * 100) / 100,
      real_total_cost: realTotal,
      real_hours_total: Math.round(realHours * 10) / 10,
      real_crew_count: realCrew,
      deviation_cost_pct: devCost,
      deviation_time_pct: devTime,
      accuracy_cost_pct: accCost,
      accuracy_time_pct: accTime,
      status: finalizado ? 'finalizado' : 'sin_datos',
      closed_at: new Date().toISOString(),
      closed_by: acc.name || '',
      close_notes: close_notes || '',
      materials,
    });

    return Response.json({
      ok: true,
      knowledge_id: knowledge.id,
      estimado: { total: estTotal, horas: estHours },
      real: { total: realTotal, horas: Math.round(realHours * 10) / 10, materiales: Math.round(realMaterialsTotal * 100) / 100, mano_obra: Math.round(realLaborTotal * 100) / 100, personas: realCrew },
      desviacion: { costo_pct: devCost, tiempo_pct: devTime },
      precision: { costo_pct: accCost, tiempo_pct: accTime },
      status: finalizado ? 'finalizado' : 'sin_datos',
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
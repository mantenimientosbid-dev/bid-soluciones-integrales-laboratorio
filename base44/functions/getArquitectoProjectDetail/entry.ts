import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { resolveServiceOrderIdForProject } from '../../shared/techOrderAccess.js';
import { resolverLeadIdParaProyecto, encontrarAnalisisBidai, encontrarCotizacion } from '../../shared/materializarPropuestaObra.js';

// Detalle de un proyecto para el arquitecto. SOLO admin o arquitecto (accessInfo).
// Reusa OpProject, OpStage, OpAssignment, OpMaterial, Technician, AsignacionHistorial
// y ArquitectoNota. Todo vía asServiceRole (RLS admin-only no bloquea al arquitecto).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const sr = base44.asServiceRole;
    const [projects, stages, assignments, materials, technicians, notas] = await Promise.all([
      sr.entities.OpProject.filter({ id: project_id }).catch(() => []),
      sr.entities.OpStage.filter({ project_id }, "order_index", 200).catch(() => []),
      sr.entities.OpAssignment.filter({ project_id }).catch(() => []),
      sr.entities.OpMaterial.filter({ project_id }).catch(() => []),
      sr.entities.Technician.filter({ active: true }).catch(() => []),
      sr.entities.ArquitectoNota.filter({ project_id }, "created_date", 500).catch(() => []),
    ]);
    const project = projects?.[0] || null;
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    // Historial de asignación (firma+historial) ligado a la orden del proyecto.
    let historial = [];
    try {
      const orderId = await resolveServiceOrderIdForProject(sr, project.order_id);
      if (orderId) {
        historial = await sr.entities.AsignacionHistorial.filter({ order_id: orderId }, "-date", 200).catch(() => []);
      }
    } catch (_) {}

    // Detección de análisis BIDAI/cotización SIN aplicar (aviso PASO 4).
    let unappliedAnalysis = null;
    try {
      if (!(stages || []).length) {
        const leadId = await resolverLeadIdParaProyecto(sr, project);
        const analysis = await encontrarAnalisisBidai(sr, project, leadId);
        const cot = await encontrarCotizacion(sr, project, leadId);
        if ((analysis?.stages?.length || 0) > 0 || (cot?.stages?.length || 0) > 0) {
          unappliedAnalysis = analysis
            ? { tipo: "bidai", id: analysis.id, especialidad: analysis.especialidad || "", stages: (analysis.stages||[]).length, materials: (analysis.materials||[]).length, crew: (analysis.crew||[]).length, horas: analysis.estimated_hours_total || 0 }
            : { tipo: "cotizacion", id: cot.id, folio: cot.folio || "", stages: (cot.stages||[]).length, materials: (cot.voz_materiales||[]).length, horas: cot.voz_horas_estimadas || 0 };
        }
      }
    } catch (_) {}

    return Response.json({
      access: acc,
      project,
      stages: stages || [],
      assignments: assignments || [],
      materials: materials || [],
      technicians: technicians || [],
      historial: historial || [],
      notas: notas || [],
      unapplied_analysis: unappliedAnalysis,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});
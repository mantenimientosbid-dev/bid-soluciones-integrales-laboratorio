import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { resolverLeadIdParaProyecto, encontrarAnalisisBidai, encontrarCotizacion } from '../../shared/materializarPropuestaObra.js';

// Resuelve el proyecto CANONICAL de obra para un trabajo (detecta duplicados sin
// borrar) e indica si hay un análisis de BIDAI/cotización SIN aplicar al proyecto.
// READ-ONLY: no modifica nada. Lo usan las vistas al cargar para redirigir al
// canonical y mostrar el aviso "hay un análisis sin aplicar" (PASO 3 y 4).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id } = body || {};
    if (!project_id) return Response.json({ error: 'Falta project_id' }, { status: 400 });

    const sr = base44.asServiceRole;
    const projArr = await sr.entities.OpProject.filter({ id: project_id }).catch(() => []);
    const project = projArr?.[0];
    if (!project) return Response.json({ error: 'Proyecto no encontrado' }, { status: 404 });

    const leadId = await resolverLeadIdParaProyecto(sr, project);
    let serviceOrderId = project.order_id || "";
    if (leadId) {
      try {
        const leads = await sr.entities.PipelineLead.filter({ id: leadId }).catch(() => []);
        if (leads?.[0]?.linked_order_id) serviceOrderId = leads[0].linked_order_id;
      } catch (_) {}
    }

    // Siblings (duplicados potenciales)
    const candidateIds = [leadId, serviceOrderId].filter(Boolean);
    const siblingLists = await Promise.all(
      candidateIds.map((oid) => sr.entities.OpProject.filter({ order_id: oid }).catch(() => []))
    );
    const all = (siblingLists.flat()).filter((p) => p.id);

    let canonical = project;
    if (all.length > 1) {
      const enriched = await Promise.all(all.map(async (p) => {
        const [docs, stages, cots] = await Promise.all([
          sr.entities.DocumentoProyecto.filter({ project_id: p.id, doc_type: "cronograma" }).catch(() => []),
          sr.entities.OpStage.filter({ project_id: p.id }).catch(() => []),
          p.order_id ? sr.entities.Cotizacion.filter({ linked_order_id: p.order_id }).catch(() => []) : [],
        ]);
        const score = ((docs || []).length > 0 ? 3 : 0) + ((cots || []).length > 0 ? 2 : 0) + ((stages || []).length > 0 ? 1 : 0);
        return { p, score, isServiceOrderBacked: p.order_id === serviceOrderId };
      }));
      enriched.sort((a, b) => (b.score - a.score) || ((b.isServiceOrderBacked ? 1 : 0) - (a.isServiceOrderBacked ? 1 : 0)));
      canonical = enriched[0].p;
    }

    const [stages, mats] = await Promise.all([
      sr.entities.OpStage.filter({ project_id: canonical.id }).catch(() => []),
      sr.entities.OpMaterial.filter({ project_id: canonical.id }).catch(() => []),
    ]);
    const analysis = await encontrarAnalisisBidai(sr, canonical, leadId, serviceOrderId);
    const cot = await encontrarCotizacion(sr, canonical, leadId, serviceOrderId);
    const hasUnapplied =
      (stages || []).length === 0 &&
      ((analysis?.stages?.length || 0) > 0 || (cot?.stages?.length || 0) > 0);

    const analysisSummary = analysis
      ? {
          tipo: "bidai",
          id: analysis.id,
          especialidad: analysis.especialidad || "",
          stages: (analysis.stages || []).length,
          materials: (analysis.materials || []).length,
          crew: (analysis.crew || []).length,
          horas: analysis.estimated_hours_total || 0,
          transcription: (analysis.transcription || "").slice(0, 400),
        }
      : cot
      ? {
          tipo: "cotizacion",
          id: cot.id,
          folio: cot.folio || "",
          stages: (cot.stages || []).length,
          materials: (cot.voz_materiales || []).length,
          horas: cot.voz_horas_estimadas || 0,
        }
      : null;

    return Response.json({
      ok: true,
      canonical_project_id: canonical.id,
      redirected: canonical.id !== project.id,
      has_stages: (stages || []).length > 0,
      has_materials: (mats || []).length > 0,
      has_unapplied_analysis: hasUnapplied,
      analysis_summary: analysisSummary,
      duplicates: Math.max(0, all.length - 1),
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
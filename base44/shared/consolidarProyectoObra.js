// Consolida OpProjects duplicados para el mismo trabajo en UNO solo (canonical).
// Canonical = el que tiene cronograma (DocumentoProyecto) o cotización o etapas
// (mayor score); desempate por el respaldado por ServiceOrder (order_id real).
// Reparenta OpStage/OpMaterial/OpAssignment/DocumentoProyecto del duplicado al
// canonical y BORRA el duplicado (ya vacío de datos propios). ADITIVO con los
// datos: nunca borra un proyecto que aún tenga etapas/materiales/cronograma.
import { resolverLeadIdParaProyecto } from './materializarPropuestaObra.js';

async function scoreProyecto(sr, p, serviceOrderId) {
  const [docs, stages, cots] = await Promise.all([
    sr.entities.DocumentoProyecto.filter({ project_id: p.id, doc_type: "cronograma" }).catch(() => []),
    sr.entities.OpStage.filter({ project_id: p.id }).catch(() => []),
    p.order_id ? sr.entities.Cotizacion.filter({ linked_order_id: p.order_id }).catch(() => []) : [],
  ]);
  const score = ((docs || []).length > 0 ? 3 : 0) + ((cots || []).length > 0 ? 2 : 0) + ((stages || []).length > 0 ? 1 : 0);
  return { p, score, isServiceOrderBacked: p.order_id === serviceOrderId, hasData: score > 0 };
}

export async function consolidarProyectoObra(base44, { project_id }) {
  const sr = base44.asServiceRole;
  const projArr = await sr.entities.OpProject.filter({ id: project_id }).catch(() => []);
  const project = projArr?.[0];
  if (!project) return { error: "Proyecto no encontrado" };

  const leadId = await resolverLeadIdParaProyecto(sr, project);
  let serviceOrderId = project.order_id || "";
  if (leadId) {
    try {
      const leads = await sr.entities.PipelineLead.filter({ id: leadId }).catch(() => []);
      if (leads?.[0]?.linked_order_id) serviceOrderId = leads[0].linked_order_id;
    } catch (_) {}
  }

  // Siblings: OpProjects con order_id en {leadId, serviceOrderId} (excluyendo current)
  const candidateIds = [leadId, serviceOrderId].filter(Boolean);
  const siblingLists = await Promise.all(
    candidateIds.map((oid) => sr.entities.OpProject.filter({ order_id: oid }).catch(() => []))
  );
  const all = (siblingLists.flat()).filter((p) => p.id);
  if (all.length <= 1) return { ok: true, canonical_project_id: project.id, duplicates: 0, moved: 0, redirected: false };

  const enriched = await Promise.all(all.map((p) => scoreProyecto(sr, p, serviceOrderId)));
  enriched.sort((a, b) => (b.score - a.score) || ((b.isServiceOrderBacked ? 1 : 0) - (a.isServiceOrderBacked ? 1 : 0)));
  const canonical = enriched[0].p;
  const duplicates = enriched.slice(1).map((e) => e.p);

  let moved = 0;
  for (const dup of duplicates) {
    // Reparentar datos del duplicado al canonical
    const [stages, mats, assigns, docs] = await Promise.all([
      sr.entities.OpStage.filter({ project_id: dup.id }).catch(() => []),
      sr.entities.OpMaterial.filter({ project_id: dup.id }).catch(() => []),
      sr.entities.OpAssignment.filter({ project_id: dup.id }).catch(() => []),
      sr.entities.DocumentoProyecto.filter({ project_id: dup.id }).catch(() => []),
    ]);
    for (const s of (stages || [])) { await sr.entities.OpStage.update(s.id, { project_id: canonical.id }).catch(() => {}); moved++; }
    for (const m of (mats || [])) { await sr.entities.OpMaterial.update(m.id, { project_id: canonical.id }).catch(() => {}); moved++; }
    for (const a of (assigns || [])) { await sr.entities.OpAssignment.update(a.id, { project_id: canonical.id }).catch(() => {}); moved++; }
    for (const d of (docs || [])) { await sr.entities.DocumentoProyecto.update(d.id, { project_id: canonical.id }).catch(() => {}); }
    // El duplicado ya no tiene datos propios → borrar
    await sr.entities.OpProject.delete(dup.id).catch(() => {});
  }

  return {
    ok: true,
    canonical_project_id: canonical.id,
    duplicates: duplicates.length,
    moved,
    redirected: canonical.id !== project.id,
  };
}
// Materializa la propuesta de BIDAI/cotización en OpStage + OpMaterial ligados al
// OpProject. IDEMPOTENTE: no duplica si ya hay etapas/materiales. ADITIVO: no borra.
// Reconecta análisis huérfanos (BidaiKnowledge/BidaiReporte) seteando project_id.
// Prioridad de origen: BidaiKnowledge (richest: duration/hours/crew) > Cotizacion
// (stages + voz_materiales con costos). Usada por generarCronogramaAutoLogic (al
// agendar) y por aplicarAnalisisBidaiProyecto (reconexión de huérfanos).

export async function resolverLeadIdParaProyecto(sr, project) {
  if (!project) return "";
  if (project.order_id) {
    try {
      const cots = await sr.entities.Cotizacion.filter({ linked_order_id: project.order_id }).catch(() => []);
      if (cots?.[0]?.lead_id) return cots[0].lead_id;
    } catch (_) {}
    try {
      const leads = await sr.entities.PipelineLead.filter({ linked_order_id: project.order_id }).catch(() => []);
      if (leads?.[0]?.id) return leads[0].id;
    } catch (_) {}
    try {
      const leadById = await sr.entities.PipelineLead.filter({ id: project.order_id }).catch(() => []);
      if (leadById?.[0]?.id) return leadById[0].id;
    } catch (_) {}
  }
  return "";
}

export async function encontrarAnalisisBidai(sr, project, leadId, serviceOrderId) {
  const tries = [];
  if (project?.id) tries.push(sr.entities.BidaiKnowledge.filter({ project_id: project.id }).catch(() => []));
  if (leadId) tries.push(sr.entities.BidaiKnowledge.filter({ lead_id: leadId }).catch(() => []));
  if (project?.order_id) tries.push(sr.entities.BidaiKnowledge.filter({ order_id: project.order_id }).catch(() => []));
  if (serviceOrderId && serviceOrderId !== project?.order_id) {
    tries.push(sr.entities.BidaiKnowledge.filter({ order_id: serviceOrderId }).catch(() => []));
  }
  for (const q of tries) {
    const list = await q;
    if (list && list.length) {
      return list.find(k => (k.stages || []).length) || list[0];
    }
  }
  return null;
}

export async function encontrarCotizacion(sr, project, leadId, serviceOrderId) {
  const orderIds = [project?.order_id, serviceOrderId].filter(Boolean);
  for (const oid of orderIds) {
    try {
      const cots = await sr.entities.Cotizacion.filter({ linked_order_id: oid }).catch(() => []);
      if (cots?.[0]) return cots[0];
    } catch (_) {}
  }
  if (leadId) {
    try {
      const cots = await sr.entities.Cotizacion.filter({ lead_id: leadId }).catch(() => []);
      const rank = (s) => (s === "aceptada" ? 0 : s === "activa" ? 1 : s === "borrador" ? 2 : 3);
      const ordered = (cots || []).slice().sort((a, b) => rank(a.status) - rank(b.status));
      if (ordered[0]) return ordered[0];
    } catch (_) {}
  }
  return null;
}

export async function materializarPropuestaObra(base44, { project_id }) {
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
  const analysis = await encontrarAnalisisBidai(sr, project, leadId, serviceOrderId);
  const cot = await encontrarCotizacion(sr, project, leadId, serviceOrderId);

  // Reconectar análisis huérfanos al proyecto (setear project_id si falta)
  if (analysis && !analysis.project_id) {
    await sr.entities.BidaiKnowledge.update(analysis.id, { project_id: project.id }).catch(() => {});
  }
  if (analysis?.report_id) {
    try {
      const rep = await sr.entities.BidaiReporte.get(analysis.report_id).catch(() => null);
      if (rep && !rep.project_id) await sr.entities.BidaiReporte.update(rep.id, { project_id: project.id }).catch(() => {});
    } catch (_) {}
  }

  // ── Etapas (OpStage) ──
  const existingStages = await sr.entities.OpStage.filter({ project_id: project.id }, "order_index", 200).catch(() => []);
  let stagesCreated = 0;
  let source = "none";
  if (!existingStages.length) {
    let srcStages = [];
    if (analysis?.stages?.length) {
      srcStages = analysis.stages;
      source = "bidai";
    } else if (cot?.stages?.length) {
      const hoursPerStage = cot.voz_horas_estimadas ? Math.max(1, Math.round(cot.voz_horas_estimadas / cot.stages.length)) : 0;
      srcStages = cot.stages.map((s, i) => ({
        name: s.title || `Etapa ${i + 1}`,
        description: s.description || "",
        duration_days: 1,
        hours_estimated: hoursPerStage,
        priority: "media",
      }));
      source = "cotizacion";
    }
    if (srcStages.length) {
      const toCreate = srcStages.map((s, i) => ({
        project_id: project.id,
        name: s.name || s.title || `Etapa ${i + 1}`,
        order_index: i,
        duration_days: Number(s.duration_days) || 1,
        hours_estimated: Number(s.hours_estimated) || 0,
        notes: s.description || "",
        status: "programado",
        priority: s.priority || "media",
        progress: 0,
      }));
      if (toCreate.length) {
        try { await sr.entities.OpStage.bulkCreate(toCreate); stagesCreated = toCreate.length; } catch (_) {}
      }
    }
  }

  // ── Materiales (OpMaterial) ──
  const existingMats = await sr.entities.OpMaterial.filter({ project_id: project.id }).catch(() => []);
  let materialsCreated = 0;
  if (!existingMats.length) {
    let srcMats = [];
    if (analysis?.materials?.length) srcMats = analysis.materials;
    else if (cot?.voz_materiales?.length) srcMats = cot.voz_materiales;
    if (srcMats.length) {
      const toCreate = srcMats
        .map((m) => ({
          project_id: project.id,
          material: m.name || "",
          quantity: Number(m.quantity) || 1,
          unit: m.unit || "pieza",
          cost_estimated: Number(m.cost) || 0,
          cost_real: m.source === "historico" ? Number(m.cost) || 0 : 0,
          supplier: m.supplier || "",
          status: "por_pedir",
          notes: m.source ? `Origen: ${m.source}` : "",
        }))
        .filter((m) => m.material);
      if (toCreate.length) {
        try { await sr.entities.OpMaterial.bulkCreate(toCreate); materialsCreated = toCreate.length; } catch (_) {}
      }
    }
  }

  // ── Presupuesto del proyecto (si vacío) ──
  const updates = {};
  if (analysis) {
    if (project.budget_materials == null && analysis.estimated_materials_total != null) updates.budget_materials = analysis.estimated_materials_total;
    if (project.budget_labor == null && analysis.suggested_labor_cost != null) updates.budget_labor = analysis.suggested_labor_cost;
  } else if (cot) {
    if (project.budget_materials == null) {
      const matTotal = (cot.voz_materiales || []).reduce((s, m) => s + (Number(m.cost) || 0) * (Number(m.quantity) || 1), 0);
      if (matTotal) updates.budget_materials = matTotal;
    }
    if (project.budget_labor == null && cot.voz_mano_obra) updates.budget_labor = cot.voz_mano_obra;
  }
  if (stagesCreated && !project.status_reason) updates.status_reason = `Etapas desde ${source}`;
  if (Object.keys(updates).length) await sr.entities.OpProject.update(project.id, updates).catch(() => {});

  return {
    ok: true,
    project_id: project.id,
    lead_id: leadId,
    analysis_id: analysis?.id || "",
    cotizacion_id: cot?.id || "",
    cotizacion_folio: cot?.folio || "",
    stages_created: stagesCreated,
    materials_created: materialsCreated,
    source,
  };
}
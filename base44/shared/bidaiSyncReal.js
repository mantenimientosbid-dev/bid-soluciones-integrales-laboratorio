// SYNC REAL (automático) — recalcula el costo/tiempo/personal REAL de un proyecto
// y lo guarda en el/los BidaiKnowledge de ese proyecto, calculando la desviación
// contra lo estimado por BIDAI. 100% automático (lo disparan automatizaciones de
// OpMaterial / PurchaseOrder / ServiceOrder completado / OpProject finalizado).
// Es SEGURO y ADITIVO: no duplica datos que ya viven en Compras/OpMaterial; solo
// los referencia y actualiza el campo real_* y la desviación en BidaiKnowledge.
// Idempotente: se puede llamar cuantas veces se quiera.

const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

// unit = costo total / cantidad (para obtener precio unitario real).
function realUnitFromMaterial(m) {
  const qty = Number(m.quantity) || 0;
  const tot = Number(m.cost_real) || 0;
  if (tot <= 0) return null;
  return qty > 0 ? Math.round((tot / qty) * 100) / 100 : tot;
}

// Busca el precio unitario REAL de un material por nombre, en OpMaterial (cost_real)
// y luego en PurchaseOrder items (unit_cost). Devuelve { unit, source } o null.
function findRealUnit(name, opMats, poItems) {
  const n = norm(name);
  if (!n || n.length < 2) return null;
  for (const m of opMats) {
    if (m.status === "cancelado") continue;
    if (m.cost_real == null || Number(m.cost_real) <= 0) continue;
    const mn = norm(m.material);
    if (mn && (mn.includes(n) || n.includes(mn))) {
      const u = realUnitFromMaterial(m);
      if (u != null) return { unit: u, source: "opmaterial" };
    }
  }
  for (const it of poItems) {
    if (!it.material_name) continue;
    const mn = norm(it.material_name);
    if (mn && (mn.includes(n) || n.includes(mn))) {
      const u = Number(it.unit_cost) || 0;
      if (u > 0) return { unit: Math.round(u * 100) / 100, source: "compra" };
    }
  }
  return null;
}

// Sincroniza los datos reales de un proyecto en todos sus BidaiKnowledge.
// Devuelve { actualizados: number, status, real: {...}, desviacion: {...} }.
export async function syncRealBidai(sr, projectId, opts = {}) {
  if (!projectId) return { error: "Falta project_id" };
  const isFinal = !!opts.finalizado;

  const [knowList, opMats, purchases, opAssigs, opStages, opProject] = await Promise.all([
    sr.entities.BidaiKnowledge.filter({ project_id: projectId }, "-created_date", 50).catch(() => []),
    sr.entities.OpMaterial.filter({ project_id: projectId }, "-created_date", 500).catch(() => []),
    sr.entities.PurchaseOrder.filter({ project_id: projectId }, "-created_date", 100).catch(() => []),
    sr.entities.OpAssignment.filter({ project_id: projectId }, "-created_date", 500).catch(() => []),
    sr.entities.OpStage.filter({ project_id: projectId }, "-created_date", 500).catch(() => []),
    sr.entities.OpProject.get(projectId).catch(() => null),
  ]);

  const knowledge = (knowList || []).filter(Boolean);
  if (knowledge.length === 0) return { actualizados: 0, status: "sin_conocimiento" };

  // Costo real de materiales (OpMaterial excluyendo cancelado).
  const realMats = (opMats || []).filter((m) => m.status !== "cancelado" && Number(m.cost_real) > 0);
  const realMaterialsTotal = realMats.reduce((s, m) => s + (Number(m.cost_real) || 0), 0);

  // Items de compras no canceladas (para match por nombre).
  const poItems = [];
  (purchases || []).forEach((po) => {
    if (po.status === "cancelada") return;
    (po.items || []).forEach((it) => poItems.push(it));
  });

  // Costo real mano de obra (OpAssignment.cost_day).
  const realLaborTotal = (opAssigs || []).reduce((s, a) => s + (Number(a.cost_day) || 0), 0);

  // Tiempo real: OpStage hours_real o (completed_at - start_date) en horas.
  let realHours = 0;
  let stagesDone = 0;
  (opStages || []).forEach((st) => {
    if (st.status === "finalizado" || st.completed_at) stagesDone++;
    if (st.hours_real && Number(st.hours_real) > 0) { realHours += Number(st.hours_real); return; }
    if (st.completed_at && st.start_date) {
      const ms = new Date(st.completed_at).getTime() - new Date(st.start_date).getTime();
      if (ms > 0) realHours += ms / 3600000;
    }
  });
  realHours = Math.round(realHours * 10) / 10;

  // Personal real: técnicos distintos.
  const techSet = new Set();
  (opAssigs || []).forEach((a) => { if (a.technician_id) techSet.add(a.technician_id); });
  const realCrew = techSet.size;

  const realTotal = Math.round((realMaterialsTotal + realLaborTotal) * 100) / 100;

  // Status del proyecto (para saber si finalizado).
  const projFinal = isFinal || opProject?.status === "finalizado";
  const hayReal = realTotal > 0 || realHours > 0;
  const status = projFinal ? (hayReal ? "finalizado" : "sin_datos") : (hayReal ? "en_ejecucion" : "estimado");

  let lastResult = null;
  for (const k of knowledge) {
    // Materiales estimados con su real_cost matcheado.
    const materials = (k.materials || []).map((m) => {
      const r = findRealUnit(m.name, realMats, poItems);
      return r != null ? { ...m, real_cost: r.unit } : { ...m, real_cost: m.real_cost || 0 };
    });

    const estTotal = Number(k.estimated_total_cost) || 0;
    const estHours = Number(k.estimated_hours_total) || 0;
    const devCost = estTotal > 0 ? Math.round(((realTotal - estTotal) / estTotal) * 1000) / 10 : null;
    const devTime = estHours > 0 ? Math.round(((realHours - estHours) / estHours) * 1000) / 10 : null;
    const accCost = devCost != null ? Math.max(0, Math.min(100, Math.round(100 - Math.abs(devCost)))) : null;
    const accTime = devTime != null ? Math.max(0, Math.min(100, Math.round(100 - Math.abs(devTime)))) : null;

    const patch = {
      real_materials_total: Math.round(realMaterialsTotal * 100) / 100,
      real_labor_total: Math.round(realLaborTotal * 100) / 100,
      real_total_cost: realTotal,
      real_hours_total: realHours,
      real_crew_count: realCrew,
      deviation_cost_pct: devCost,
      deviation_time_pct: devTime,
      accuracy_cost_pct: accCost,
      accuracy_time_pct: accTime,
      status,
      materials,
    };
    if (status === "finalizado") {
      patch.closed_at = new Date().toISOString();
      patch.closed_by = "Sistema (automático)";
      patch.close_notes = "Cerrado automáticamente por automatización de ejecución.";
    }

    try {
      await sr.entities.BidaiKnowledge.update(k.id, patch);
      lastResult = {
        knowledge_id: k.id,
        status,
        estimado: { total: estTotal, horas: estHours },
        real: { total: realTotal, horas: realHours, materiales: Math.round(realMaterialsTotal * 100) / 100, mano_obra: Math.round(realLaborTotal * 100) / 100, personas: realCrew, etapas_completadas: stagesDone },
        desviacion: { costo_pct: devCost, tiempo_pct: devTime },
        precision: { costo_pct: accCost, tiempo_pct: accTime },
      };
    } catch (e) { /* no bloquear los demás */ }
  }

  return { actualizados: knowledge.length, ...lastResult };
}
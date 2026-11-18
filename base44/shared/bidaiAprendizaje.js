// APRENDIZAJE BIDAI — base de conocimiento (BidaiKnowledge).
// Consulta trabajos similares ya cotizados/ejecutados para alimentar a la IA en
// nuevos análisis. Reusa materialInteligencia (Compras/OpMaterial/Inventario).
// Es SEGURO y ADITIVO: no duplica datos que ya viven en Compras/OpMaterial; solo
// referencia por project_id/lead_id. Distingue origen: real vs estimado IA.

const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

function matchService(a, b) {
  const na = norm(a), nb = norm(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

// Devuelve contexto de aprendizaje para un nuevo análisis:
// - trabajos similares (mismo service_type) ya cerrados (con datos reales)
// - materiales típicos con precio real promedio
// - tiempo real promedio, personal real promedio
// - sesgo sistemático de subestimación
// Devuelve un TEXTO resumen para inyectar en el prompt de la IA.
export async function contextoAprendizaje(sr, serviceType) {
  const all = await sr.entities.BidaiKnowledge.list(500).catch(() => []);
  // Los registros EXCLUIDOS por el admin no se usan para estimar costos ni tiempos.
  const similares = (all || []).filter((k) => matchService(k.service_type, serviceType) && !k.excluded);
  const cerrados = similares.filter((k) => k.status === "finalizado" && (k.real_total_cost > 0 || k.real_hours_total > 0));

  if (similares.length === 0) return { resumen: "", n: 0, nCerrados: 0 };

  // Materiales típicos: agregar por nombre normalizado
  const matMap = {};
  similares.forEach((k) => {
    (k.materials || []).forEach((m) => {
      if (!m.name) return;
      const key = norm(m.name);
      if (!matMap[key]) matMap[key] = { name: m.name, precios: [], cantidades: [], realPrecios: [], count: 0 };
      matMap[key].count++;
      if (m.cost > 0) matMap[key].precios.push(m.cost);
      if (m.real_cost > 0) matMap[key].realPrecios.push(m.real_cost);
      if (m.quantity > 0) matMap[key].cantidades.push(m.quantity);
    });
  });
  const matsTipicos = Object.values(matMap)
    .filter((m) => m.count >= 1)
    .map((m) => ({
      name: m.name,
      freq: m.count,
      precio_estimado_avg: m.precios.length ? Math.round((m.precios.reduce((a, b) => a + b, 0) / m.precios.length) * 100) / 100 : null,
      precio_real_avg: m.realPrecios.length ? Math.round((m.realPrecios.reduce((a, b) => a + b, 0) / m.realPrecios.length) * 100) / 100 : null,
      cantidad_avg: m.cantidades.length ? Math.round((m.cantidades.reduce((a, b) => a + b, 0) / m.cantidades.length) * 100) / 100 : null,
    }))
    .sort((a, b) => b.freq - a.freq)
    .slice(0, 10);

  // Tiempo real promedio
  const horasReales = cerrados.map((k) => k.real_hours_total).filter((h) => h > 0);
  const tiempoRealAvg = horasReales.length ? Math.round((horasReales.reduce((a, b) => a + b, 0) / horasReales.length) * 10) / 10 : null;
  const horasEstimadas = similares.map((k) => k.estimated_hours_total).filter((h) => h > 0);
  const tiempoEstimadoAvg = horasEstimadas.length ? Math.round((horasEstimadas.reduce((a, b) => a + b, 0) / horasEstimadas.length) * 10) / 10 : null;

  // Costo real promedio
  const costosReales = cerrados.map((k) => k.real_total_cost).filter((c) => c > 0);
  const costoRealAvg = costosReales.length ? Math.round(costosReales.reduce((a, b) => a + b, 0) / costosReales.length) : null;

  // Precisión / sesgo
  const desvCosto = cerrados.map((k) => k.deviation_cost_pct).filter((d) => d != null && !isNaN(d));
  const desvTiempo = cerrados.map((k) => k.deviation_time_pct).filter((d) => d != null && !isNaN(d));
  const sesgoCosto = desvCosto.length ? Math.round((desvCosto.reduce((a, b) => a + b, 0) / desvCosto.length) * 10) / 10 : null;
  const sesgoTiempo = desvTiempo.length ? Math.round((desvTiempo.reduce((a, b) => a + b, 0) / desvTiempo.length) * 10) / 10 : null;
  const accCosto = cerrados.map((k) => k.accuracy_cost_pct).filter((a) => a != null && !isNaN(a));
  const precisionCosto = accCosto.length ? Math.round(accCosto.reduce((a, b) => a + b, 0) / accCosto.length) : null;

  // Personal típico
  const crewMap = {};
  similares.forEach((k) => {
    (k.crew || []).forEach((c) => {
      if (!c.specialty) return;
      crewMap[c.specialty] = (crewMap[c.specialty] || 0) + (c.count || 1);
    });
  });
  const crewTipico = Object.entries(crewMap)
    .map(function (e) { return { specialty: e[0], avg_personas: Math.round((e[1] / similares.length) * 10) / 10 }; })
    .sort((a, b) => b.avg_personas - a.avg_personas);

  // Construir texto para el LLM
  const partes = [];
  partes.push("Basado en " + similares.length + " trabajo(s) similar(es)");
  if (cerrados.length) partes.push(" (" + cerrados.length + " ya ejecutado(s) con datos reales)");
  partes.push(":\n");

  if (matsTipicos.length) {
    partes.push("Materiales típicos para este tipo de trabajo:\n");
    matsTipicos.forEach((m) => {
      const precioReal = m.precio_real_avg ? ("$" + m.precio_real_avg + "/u (REAL, " + m.freq + "x usado)") : (m.precio_estimado_avg ? ("$" + m.precio_estimado_avg + "/u (estimado, " + m.freq + "x)") : "");
      if (precioReal) partes.push("- " + m.name + ": " + precioReal + (m.cantidad_avg ? (", cantidad típica " + m.cantidad_avg) : "") + "\n");
    });
  }
  if (tiempoRealAvg) partes.push("Tiempo real promedio en trabajos similares: " + tiempoRealAvg + "h (estimado prometía " + (tiempoEstimadoAvg || "—") + "h)\n");
  if (costoRealAvg) partes.push("Costo real promedio en trabajos similares: $" + costoRealAvg + "\n");
  if (crewTipico.length) {
    const crewTxt = crewTipico.map((c) => c.specialty + " (~" + c.avg_personas + ")").join(", ");
    partes.push("Personal típico: " + crewTxt + "\n");
  }
  if (sesgoCosto != null && sesgoCosto > 10) partes.push("⚠️ Históricamente BIDAI SUBESTIMA el costo de este tipo de trabajo en ~" + sesgoCosto + "% — AJUSTA tu estimación al alza en consecuencia.\n");
  if (sesgoTiempo != null && sesgoTiempo > 10) partes.push("⚠️ Históricamente BIDAI SUBESTIMA el tiempo de este tipo de trabajo en ~" + sesgoTiempo + "% — AJUSTA tus horas al alza.\n");
  if (precisionCosto != null) partes.push("Precisión histórica de costo de BIDAI en este tipo: " + precisionCosto + "%\n");

  return {
    resumen: partes.join("").trim(),
    n: similares.length,
    nCerrados: cerrados.length,
    matsTipicos,
    tiempoRealAvg,
    costoRealAvg,
    sesgoCosto,
    sesgoTiempo,
    precisionCosto,
  };
}

// Registra/actualiza un BidaiKnowledge a partir de una Cotización generada con
// BIDAI (voz). Dedup por cotizacion_id: si ya existe un registro para esta
// cotización, lo actualiza; si no, lo crea. Así NO se duplica al compartir /
// guardar / reenviar. Devuelve true si registró. No bloquea el flujo principal
// (quien llama debe envolver en try/catch). Mapea: service_type, stages,
// materials (voz_materiales con costo y origen), mano de obra, horas, lead/order.
export async function registrarAprendizajeDesdeCotizacion(sr, cot) {
  if (!cot || !cot.id) return false;
  // Detectar cotización BIDAI: tiene transcripción de voz, conceptos o materiales de voz.
  const esBidai = !!(cot.voz_transcripcion || (Array.isArray(cot.voz_conceptos) && cot.voz_conceptos.length) || (Array.isArray(cot.voz_materiales) && cot.voz_materiales.length));
  if (!esBidai) return false;

  // NO entrar al aprendizaje: cotizaciones de prueba (cliente/nombre/email contiene
  // prueba/test/demo/ejemplo/ficticio, o es un cliente marcado como de prueba por
  // el admin — p.ej. "Miguel Gardea" y sus variantes de correo). Es dato contaminante.
  const textoCliente = norm((cot.client_name || '') + ' ' + (cot.client_email || '') + ' ' + (cot.folio || '') + ' ' + (cot.description || ''));
  const TEST_FLAGS = ['prueba', 'test', 'demo', 'ejemplo', 'ficticio', 'dummy', 'miguel gardea', 'gardea.miguel94', 'pumas.94', 'miguel.gardea'];
  if (TEST_FLAGS.some(f => textoCliente.includes(f))) return false;

  // Auto-marcaje: "posible prueba" SOLO por nombre (los de nombre se saltan
  // arriba, nunca se registran). Huérfano = sin liga, NO es prueba: se marca
  // unlinked para revisión, pero SIGUE contando para estimaciones.
  const sinLigacion = !cot.lead_id && !cot.linked_order_id;
  const auto_flag = false;
  const unlinked = sinLigacion;
  const flag_reason = sinLigacion ? 'Sin lead ni orden ligada' : '';

  const mats = Array.isArray(cot.voz_materiales) ? cot.voz_materiales : [];
  const materialsTotal = mats.reduce((s, m) => s + (Number(m.cost) || 0) * (Number(m.quantity) || 1), 0);
  const labor = Number(cot.voz_mano_obra) || 0;
  const total = Number(cot.total) || (materialsTotal + labor);
  const rango_costo = total < 5000 ? 'menos_5k' : total < 15000 ? '5k_15k' : total < 50000 ? '15k_50k' : '50k_mas';

  // Segmento desde el lead (si hay)
  let segmento = '';
  if (cot.lead_id) {
    try {
      const leads = await sr.entities.PipelineLead.filter({ id: cot.lead_id }).catch(() => []);
      if (leads?.[0]?.segmento) segmento = leads[0].segmento;
    } catch (_) {}
  }

  const stages = (Array.isArray(cot.stages) ? cot.stages : []).map(s => ({
    name: s.title || s.name || 'Etapa',
    description: s.description || '',
    duration_days: Number(s.duration_days) || 1,
    hours_estimated: 0,
    priority: 'media',
    cost_estimated: 0,
  }));
  const materials = mats.map(m => ({
    name: m.name || '', quantity: Number(m.quantity) || 1, unit: m.unit || 'pieza',
    cost: Number(m.cost) || 0, source: m.source || 'estimado_ia',
    inventory_item_id: m.inventory_item_id || '', last_date: m.last_date || '',
    supplier: m.supplier || '', real_cost: 0,
  }));

  const payload = {
    service_type: cot.service_type || 'mantenimiento_general',
    service_description: cot.description || String(cot.voz_transcripcion || '').slice(0, 500),
    project_id: '',
    lead_id: cot.lead_id || '',
    order_id: cot.linked_order_id || '',
    work_label: (cot.client_name || 'Cliente') + ' — ' + (cot.folio || ''),
    cotizacion_id: cot.id,
    transcription: cot.voz_transcripcion || '',
    stages, materials, crew: [],
    suggested_labor_cost: labor,
    estimated_hours_total: Number(cot.voz_horas_estimadas) || 0,
    estimated_materials_total: Math.round(materialsTotal * 100) / 100,
    estimated_total_cost: Math.round(total * 100) / 100,
    segmento, rango_costo,
    analysis_date: new Date().toISOString(),
    status: 'estimado',
    auto_flag,
    unlinked,
    flag_reason,
  };

  // Dedup por cotizacion_id: actualizar si ya existe, crear si no.
  const existing = await sr.entities.BidaiKnowledge.filter({ cotizacion_id: cot.id }).catch(() => []);
  if (existing && existing.length) {
    await sr.entities.BidaiKnowledge.update(existing[0].id, payload).catch(() => {});
    return true;
  }
  await sr.entities.BidaiKnowledge.create(payload).catch(() => {});
  return true;
}
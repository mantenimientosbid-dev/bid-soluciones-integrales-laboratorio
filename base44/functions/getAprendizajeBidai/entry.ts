import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// VISTA DE APRENDIZAJE — agrega lo que BIDAI ha aprendido.
// Reusa los datos que ya viven en BidaiKnowledge (no duplica Compras/OpMaterial).
// Devuelve: materiales más usados con precio real promedio, tipos de trabajo más
// frecuentes con costo/tiempo real promedio, y la PRECISIÓN de BIDAI (%).
// SOLO admin o arquitecto (accessInfo).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const all = await sr.entities.BidaiKnowledge.list(500).catch(() => []);
    const allRecords = all || [];
    // Los EXCLUIDOS no entran a los agregados (materiales, tipos, precisión).
    const records = allRecords.filter((k) => !k.excluded);

    // --- Materiales más usados ---
    const matMap = {};
    records.forEach((k) => {
      (k.materials || []).forEach((m) => {
        if (!m.name) return;
        const key = m.name.toLowerCase().trim();
        if (!matMap[key]) matMap[key] = { name: m.name, usos: 0, precios: [], realPrecios: [], estimados: [], origen: {} };
        matMap[key].usos++;
        if (m.cost > 0) { matMap[key].precios.push(m.cost); matMap[key].estimados.push(m.cost); }
        if (m.real_cost > 0) matMap[key].realPrecios.push(m.real_cost);
        if (m.source) matMap[key].origen[m.source] = (matMap[key].origen[m.source] || 0) + 1;
      });
    });
    const materiales = Object.values(matMap)
      .map((m) => ({
        name: m.name,
        usos: m.usos,
        precio_estimado_avg: m.estimados.length ? Math.round((m.estimados.reduce((a, b) => a + b, 0) / m.estimados.length) * 100) / 100 : null,
        precio_real_avg: m.realPrecios.length ? Math.round((m.realPrecios.reduce((a, b) => a + b, 0) / m.realPrecios.length) * 100) / 100 : null,
        origen_dominante: Object.entries(m.origen).sort((a, b) => b[1] - a[1])[0]?.[0] || "",
      }))
      .filter((m) => m.usos >= 1)
      .sort((a, b) => b.usos - a.usos)
      .slice(0, 25);

    // --- Tipos de trabajo más frecuentes ---
    const tipoMap = {};
    records.forEach((k) => {
      const st = k.service_type || "otro";
      if (!tipoMap[st]) tipoMap[st] = { service_type: st, count: 0, costos: [], reales: [], horas: [], horasReales: [], desvCosto: [], accCosto: [] };
      tipoMap[st].count++;
      if (k.estimated_total_cost > 0) tipoMap[st].costos.push(k.estimated_total_cost);
      if (k.real_total_cost > 0) tipoMap[st].reales.push(k.real_total_cost);
      if (k.estimated_hours_total > 0) tipoMap[st].horas.push(k.estimated_hours_total);
      if (k.real_hours_total > 0) tipoMap[st].horasReales.push(k.real_hours_total);
      if (k.deviation_cost_pct != null && !isNaN(k.deviation_cost_pct)) tipoMap[st].desvCosto.push(k.deviation_cost_pct);
      if (k.accuracy_cost_pct != null && !isNaN(k.accuracy_cost_pct)) tipoMap[st].accCosto.push(k.accuracy_cost_pct);
    });
    const tiposTrabajo = Object.values(tipoMap)
      .map((t) => ({
        service_type: t.service_type,
        count: t.count,
        costo_estimado_avg: t.costos.length ? Math.round(t.costos.reduce((a, b) => a + b, 0) / t.costos.length) : null,
        costo_real_avg: t.reales.length ? Math.round(t.reales.reduce((a, b) => a + b, 0) / t.reales.length) : null,
        tiempo_estimado_avg: t.horas.length ? Math.round((t.horas.reduce((a, b) => a + b, 0) / t.horas.length) * 10) / 10 : null,
        tiempo_real_avg: t.horasReales.length ? Math.round((t.horasReales.reduce((a, b) => a + b, 0) / t.horasReales.length) * 10) / 10 : null,
        sesgo_costo_pct: t.desvCosto.length ? Math.round((t.desvCosto.reduce((a, b) => a + b, 0) / t.desvCosto.length) * 10) / 10 : null,
        precision_costo_pct: t.accCosto.length ? Math.round(t.accCosto.reduce((a, b) => a + b, 0) / t.accCosto.length) : null,
      }))
      .sort((a, b) => b.count - a.count);

    // --- Precisión global de BIDAI ---
    const cerrados = records.filter((k) => k.status === "finalizado");
    const accCostoAll = cerrados.map((k) => k.accuracy_cost_pct).filter((a) => a != null && !isNaN(a));
    const accTiempoAll = cerrados.map((k) => k.accuracy_time_pct).filter((a) => a != null && !isNaN(a));
    const desvCostoAll = cerrados.map((k) => k.deviation_cost_pct).filter((d) => d != null && !isNaN(d));

    const precisionGlobal = {
      analisis_totales: allRecords.length,
      analisis_cerrados: cerrados.length,
      precision_costo_pct: accCostoAll.length ? Math.round(accCostoAll.reduce((a, b) => a + b, 0) / accCostoAll.length) : null,
      precision_tiempo_pct: accTiempoAll.length ? Math.round(accTiempoAll.reduce((a, b) => a + b, 0) / accTiempoAll.length) : null,
      sesgo_costo_global_pct: desvCostoAll.length ? Math.round((desvCostoAll.reduce((a, b) => a + b, 0) / desvCostoAll.length) * 10) / 10 : null,
    };

    // --- Registros recientes (TODOS, incluidos excluidos/marcados, para gestión) ---
    const recientes = allRecords
      .slice(0, 50)
      .map((k) => ({
        id: k.id,
        work_label: k.work_label,
        service_type: k.service_type,
        project_id: k.project_id,
        lead_id: k.lead_id,
        order_id: k.order_id,
        cotizacion_id: k.cotizacion_id,
        architect_name: k.architect_name,
        analysis_date: k.analysis_date,
        status: k.status,
        estimated_total_cost: k.estimated_total_cost,
        estimated_hours_total: k.estimated_hours_total,
        real_total_cost: k.real_total_cost,
        real_hours_total: k.real_hours_total,
        deviation_cost_pct: k.deviation_cost_pct,
        accuracy_cost_pct: k.accuracy_cost_pct,
        excluded: !!k.excluded,
        auto_flag: !!k.auto_flag,
        unlinked: !!k.unlinked,
        flag_reason: k.flag_reason || "",
      }));

    return Response.json({
      ok: true,
      precisionGlobal,
      materiales,
      tiposTrabajo,
      recientes,
      total: allRecords.length,
      active_count: records.length,
      excluded_count: allRecords.filter((k) => k.excluded).length,
      auto_flag_count: allRecords.filter((k) => k.auto_flag).length,
      unlinked_count: allRecords.filter((k) => k.unlinked).length,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// BIBLIOTECA DE ANÁLISIS BIDAI — lista navegable de todos los análisis guardados
// en BidaiKnowledge, con filtros (especialidad, segmento, rango_costo, estado,
// fechas, texto) y detalle individual (transcripción, etapas, materiales con
// origen, personal, comparativa estimado vs real).
// SOLO admin o arquitecto (accessInfo). Reusa BidaiKnowledge — no duplica nada.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const {
      especialidad, segmento, rango_costo, status,
      fecha_desde, fecha_hasta, texto,
      lead_id, project_id, order_id,
      detail_id,
    } = body || {};

    // ── DETALLE: devolver un análisis completo + entidades ligadas ──────────
    if (detail_id) {
      const k = await sr.entities.BidaiKnowledge.get(detail_id).catch(() => null);
      if (!k) return Response.json({ error: 'No encontrado' }, { status: 404 });

      // Cotización ligada (directa o vía reporte)
      let cotizacion = null;
      if (k.cotizacion_id) {
        cotizacion = await sr.entities.Cotizacion.get(k.cotizacion_id).catch(() => null);
      } else if (k.report_id) {
        const rep = await sr.entities.BidaiReporte.get(k.report_id).catch(() => null);
        if (rep?.cotizacion_id) {
          cotizacion = await sr.entities.Cotizacion.get(rep.cotizacion_id).catch(() => null);
        }
      }

      // Proyecto ligado
      let proyecto = null;
      if (k.project_id) {
        proyecto = await sr.entities.OpProject.get(k.project_id).catch(() => null);
      }

      // Lead ligado
      let lead = null;
      if (k.lead_id) {
        lead = await sr.entities.PipelineLead.get(k.lead_id).catch(() => null);
      }

      return Response.json({
        ok: true,
        detalle: {
          ...k,
          cotizacion_folio: cotizacion?.folio || '',
          cotizacion_status: cotizacion?.status || '',
          cotizacion_total: cotizacion?.total || 0,
          cotizacion_token: cotizacion?.token || '',
          proyecto_title: proyecto?.title || '',
          proyecto_status: proyecto?.status || '',
          lead_client_name: lead?.client_name || '',
          lead_segmento: lead?.segmento || k.segmento || '',
        },
      });
    }

    // ── LISTA: cargar todos y filtrar en memoria ───────────────────────────
    const all = await sr.entities.BidaiKnowledge.list(500).catch(() => []);
    let records = (all || []).slice();

    if (especialidad) records = records.filter((k) => k.especialidad === especialidad);
    if (segmento) records = records.filter((k) => k.segmento === segmento);
    if (rango_costo) records = records.filter((k) => k.rango_costo === rango_costo);
    if (status) records = records.filter((k) => k.status === status);
    if (lead_id) records = records.filter((k) => k.lead_id === lead_id);
    if (project_id) records = records.filter((k) => k.project_id === project_id);
    if (order_id) records = records.filter((k) => k.order_id === order_id);
    if (fecha_desde) {
      const d = new Date(fecha_desde);
      records = records.filter((k) => k.analysis_date && new Date(k.analysis_date) >= d);
    }
    if (fecha_hasta) {
      const d = new Date(fecha_hasta + 'T23:59:59');
      records = records.filter((k) => k.analysis_date && new Date(k.analysis_date) <= d);
    }
    if (texto) {
      const t = String(texto).toLowerCase();
      records = records.filter((k) =>
        (k.transcription || '').toLowerCase().includes(t) ||
        (k.service_description || '').toLowerCase().includes(t) ||
        (k.work_label || '').toLowerCase().includes(t)
      );
    }

    // Del más reciente al más viejo
    records.sort((a, b) =>
      new Date(b.analysis_date || b.created_date || 0) - new Date(a.analysis_date || a.created_date || 0)
    );

    // Mapear para tarjetas de lista
    const lista = records.map((k) => ({
      id: k.id,
      work_label: k.work_label || '',
      service_type: k.service_type || '',
      service_description: (k.service_description || '').slice(0, 140),
      especialidad: k.especialidad || '',
      segmento: k.segmento || '',
      rango_costo: k.rango_costo || '',
      status: k.status || 'estimado',
      analysis_date: k.analysis_date,
      architect_name: k.architect_name || '',
      estimated_hours_total: k.estimated_hours_total || 0,
      estimated_total_cost: k.estimated_total_cost || 0,
      materials_count: (k.materials || []).length,
      stages_count: (k.stages || []).length,
      crew_count: (k.crew || []).length,
      has_real: (k.real_total_cost > 0 || k.real_hours_total > 0),
      real_total_cost: k.real_total_cost || 0,
      real_hours_total: k.real_hours_total || 0,
      accuracy_cost_pct: k.accuracy_cost_pct,
      cotizacion_id: k.cotizacion_id || '',
      project_id: k.project_id || '',
      lead_id: k.lead_id || '',
      order_id: k.order_id || '',
    }));

    // Filtros disponibles (para poblar selects del UI)
    const filtros = {
      especialidades: [...new Set(records.map((k) => k.especialidad).filter(Boolean))].sort(),
      segmentos: [...new Set(records.map((k) => k.segmento).filter(Boolean))].sort(),
      rangos: [...new Set(records.map((k) => k.rango_costo).filter(Boolean))].sort(),
      statuses: [...new Set(records.map((k) => k.status).filter(Boolean))].sort(),
    };

    return Response.json({ ok: true, lista, total: lista.length, filtros });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
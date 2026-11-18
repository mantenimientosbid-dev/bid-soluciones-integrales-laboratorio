import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { resolverCostosMateriales } from '../../shared/vozMateriales.js';
import { contextoAprendizaje } from '../../shared/bidaiAprendizaje.js';

// BIDAI (unificado) — a partir de una nota de voz del responsable de obra,
// DETECTA MULTIPLES TRABAJOS en el audio y, para cada uno, propone PROCESO
// (etapas con descripcion y duracion), TIEMPOS, materiales, personal y costos.
// Reusa el mismo mecanismo voz -> IA -> InventoryItem (resolverCostosMateriales).
// GUARDA un REPORTE (BidaiReporte) con la lista de trabajos Y los campos planos
// mergeados (backward compat). Guarda BidaiKnowledge plano (no se toca).
// NO crea etapas/cotizacion: devuelve la PROPUESTA editable; la aplicacion la
// hace el frontend al confirmar. NUNCA asigna un tecnico automaticamente.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { transcription, audio_url, work, file_urls } = body || {};
    if (!transcription || !String(transcription).trim())
      return Response.json({ error: 'Falta la transcripción del audio' }, { status: 400 });
    if (!work || !(work.lead_id || work.order_id || work.project_id))
      return Response.json({ error: 'Falta el contexto del trabajo (lead/orden/proyecto)' }, { status: 400 });

    // APRENDIZAJE: consultar base de conocimiento de trabajos similares.
    const aprend = await contextoAprendizaje(sr, work.service_type || "mantenimiento_general");

    const promptBase =
        'Eres BIDAI, el asistente de planeación de obras de BID Soluciones Integrales (plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, mantenimiento).\n' +
        'A partir de la transcripción de una nota de voz del responsable de obra, tu tarea es:\n' +
        '\n' +
        '1. DETECTAR TODOS LOS TRABAJOS DISTINTOS mencionados en el audio. Si el audio menciona varios trabajos (ej: "resanar el muro del baño, cambiar la mezcladora y pintar la recámara"), eso son TRES trabajos separados, no uno. Devuelve cada trabajo como un elemento independiente en el array "trabajos". Si solo hay un trabajo, devuelve un array con un solo elemento.\n' +
        '\n' +
        '2. Para CADA trabajo detectado, devuelve:\n' +
        '   - title: nombre corto y claro del trabajo (ej: "Resane de muro del baño", "Cambio de mezcladora", "Pintura de recámara").\n' +
        '   - especialidad: clasifica este trabajo en UNA de estas 10 especialidades (escribe el nombre EXACTO): "Plomería", "Electricidad", "Pintura", "Carpintería", "Cerrajería", "Impermeabilización", "Albañilería", "Limpieza", "Jardín", "Mantenimiento general".\n' +
        '   - stages: lista ordenada de etapas del PROCESO (2 a 6), cada una con:\n' +
        '     * name: nombre de la etapa\n' +
        '     * description: descripción de qué se hace en esta etapa y cómo se ejecuta (no la omitas)\n' +
        '     * duration_days: duración estimada en días (número, por defecto 1)\n' +
        '     * hours_estimated: horas estimadas para esta etapa (número, 0 si no se sabe)\n' +
        '     * priority: "baja"|"media"|"alta"|"urgente"\n' +
        '   - estimated_hours_total: horas totales estimadas para este trabajo (número).\n' +
        '   - materials: lista de materiales {name, quantity (número, por defecto 1), unit (pieza/metro/kg/litro/bolsa/conexion)}.\n' +
        '   - crew: lista de perfiles de personal necesarios {specialty: "plomeria"|"electricidad"|"pintura"|"impermeabilizacion"|"carpinteria"|"cerrajeria"|"mantenimiento_general"|"ayudante", count (número de personas), profile_label (descripcion corta del rol, ej "Plomero", "Ayudante")}.\n' +
        '   - suggested_labor_cost: costo razonable de mano de obra total en MXN para este trabajo (estimacion) segun el trabajo descrito.\n' +
        '\n' +
        'IMPORTANTE: El orden lógico de la propuesta es: TRABAJOS DETECTADOS → PROCESO Y TIEMPOS → MATERIALES → PERSONAL → COSTOS. NO brinques directo a materiales; SIEMPRE explica el proceso (etapas con su descripción) y los tiempos primero, para cada trabajo.\n' +
        'NO asignes tecnicos especificos; solo propón el perfil/especialidad y la cantidad de personas.\n' +
        'Responde SOLO el objeto JSON.\n';

    let prompt = promptBase;
    if (aprend.resumen) {
      prompt += '\n=== HISTORIAL DE APRENDIZAJE (usa esto como referencia; si aplica, ajusta y menciona) ===\n' + aprend.resumen + '\n';
      prompt += 'Si ajustaste costos/horas con base en este historial, incluye el campo "learning_note" con un texto corto, ej: "Ajustado según 3 trabajos anteriores (subestimación previa ~20%)." Si no usaste historial, devuelve learning_note vacío.\n';
    } else {
      prompt += 'Si no hay historial relevante, devuelve learning_note como cadena vacía.\n';
    }
    prompt += 'Transcripción: "' + String(transcription).replace(/"/g, "'") + '"';

    const ai = await sr.integrations.Core.InvokeLLM({
      prompt,
      file_urls: Array.isArray(file_urls) && file_urls.length ? file_urls : undefined,
      response_json_schema: {
        type: 'object',
        properties: {
          trabajos: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                especialidad: { type: 'string' },
                stages: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      description: { type: 'string' },
                      duration_days: { type: 'number' },
                      hours_estimated: { type: 'number' },
                      priority: { type: 'string' },
                    },
                  },
                },
                estimated_hours_total: { type: 'number' },
                materials: {
                  type: 'array',
                  items: { type: 'object', properties: { name: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string' } } },
                },
                crew: {
                  type: 'array',
                  items: { type: 'object', properties: { specialty: { type: 'string' }, count: { type: 'number' }, profile_label: { type: 'string' } } },
                },
                suggested_labor_cost: { type: 'number' },
              },
            },
          },
          learning_note: { type: 'string' },
        },
      },
    }).catch(() => ({}));

    // Construir lista de trabajos detectados
    const VALID_PRIORITIES = ['baja', 'media', 'alta', 'urgente'];
    const trabajos = (ai?.trabajos || []).map((t, ti) => {
      const tStages = (t.stages || []).map((s, si) => ({
        name: String(s.name || '').trim() || `Etapa ${si + 1}`,
        description: String(s.description || '').trim(),
        duration_days: Number(s.duration_days) || 1,
        hours_estimated: Number(s.hours_estimated) || 0,
        priority: VALID_PRIORITIES.includes(s.priority) ? s.priority : 'media',
        order: si,
      }));
      const tMaterials = (t.materials || [])
        .map((m) => ({
          name: String(m.name || '').trim(),
          quantity: Number(m.quantity) || 1,
          unit: String(m.unit || 'pieza').trim() || 'pieza',
        }))
        .filter((m) => m.name);
      const tCrew = (t.crew || []).map((c) => ({
        specialty: String(c.specialty || 'mantenimiento_general').trim(),
        count: Math.max(1, Number(c.count) || 1),
        profile_label: String(c.profile_label || '').trim(),
      }));
      return {
        title: String(t.title || '').trim() || `Trabajo ${ti + 1}`,
        especialidad: String(t.especialidad || '').trim(),
        stages: tStages,
        materials: tMaterials,
        crew: tCrew,
        estimated_hours_total: Number(t.estimated_hours_total) || 0,
        suggested_labor_cost: Number(t.suggested_labor_cost) || 0,
      };
    });

    // Si la IA no devolvió trabajos, crear uno vacío para no romper el flujo
    if (trabajos.length === 0) {
      trabajos.push({
        title: work?.work_label || 'Trabajo',
        especialidad: '',
        stages: [],
        materials: [],
        crew: [],
        estimated_hours_total: 0,
        suggested_labor_cost: 0,
      });
    }

    // Mergear todos los materiales de todos los trabajos (dedup por nombre,
    // sumar cantidades) para resolver costos una sola vez
    const matMap = new Map();
    for (const t of trabajos) {
      for (const m of t.materials) {
        if (matMap.has(m.name)) {
          matMap.get(m.name).quantity += m.quantity;
        } else {
          matMap.set(m.name, { ...m });
        }
      }
    }
    const allMaterials = Array.from(matMap.values());
    const materialsWithCosts = await resolverCostosMateriales(sr, allMaterials);

    // Mapa nombre -> material con costo resuelto (para asignar costo a cada job)
    const matCostByName = new Map();
    materialsWithCosts.forEach((m) => matCostByName.set(m.name, m));

    // Asignar costos resueltos a los materiales de cada trabajo
    const trabajosWithCosts = trabajos.map((t) => ({
      ...t,
      materials: t.materials.map((m) => {
        const r = matCostByName.get(m.name);
        return {
          name: m.name,
          quantity: m.quantity,
          unit: m.unit,
          cost: r?.cost || 0,
          source: r?.source || 'estimado_ia',
          inventory_item_id: r?.inventory_item_id || '',
          last_date: r?.last_date || '',
          supplier: r?.supplier || '',
        };
      }),
    }));

    // Campos planos mergeados (backward compat: BidaiReporte plano + BidaiKnowledge)
    const stages = trabajos.flatMap((t) => t.stages);
    const materials = materialsWithCosts;
    const crew = trabajos.flatMap((t) => t.crew);
    const suggested_labor = trabajos.reduce((s, t) => s + (Number(t.suggested_labor_cost) || 0), 0);
    const estimated_hours_total = trabajos.reduce((s, t) => s + (Number(t.estimated_hours_total) || 0), 0);
    const learning_note = String(ai?.learning_note || '').trim();
    const especialidad = trabajos[0]?.especialidad || '';

    const materialsTotal = materialsWithCosts.reduce((s, m) => s + (Number(m.cost) || 0) * (Number(m.quantity) || 1), 0);
    const total_cost = Math.round((materialsTotal + suggested_labor) * 100) / 100;
    const rango_costo = total_cost < 5000 ? 'menos_5k' : total_cost < 15000 ? '5k_15k' : total_cost < 50000 ? '15k_50k' : '50k_mas';

    // Cargar el lead para obtener el segmento del cliente
    let segmento = '';
    if (work.lead_id) {
      try {
        const leadData = await sr.entities.PipelineLead.get(work.lead_id).catch(() => null);
        if (leadData?.segmento) segmento = leadData.segmento;
      } catch (_) {}
    }

    // Guardar el REPORTE en el trabajo (con trabajos + campos planos mergeados).
    const report = await sr.entities.BidaiReporte.create({
      lead_id: work.lead_id || '',
      order_id: work.order_id || '',
      project_id: work.project_id || '',
      work_label: work.work_label || '',
      audio_url: audio_url || '',
      transcription: String(transcription),
      stages,
      materials,
      crew,
      trabajos: trabajosWithCosts,
      suggested_labor_cost: suggested_labor,
      estimated_hours_total,
      total_cost,
      created_by_name: acc.name || '',
    });

    // APRENDIZAJE: guardar el análisis en la base de conocimiento (plano, no se toca).
    const descShort = String(transcription).slice(0, 500);
    try {
      await sr.entities.BidaiKnowledge.create({
        service_type: work.service_type || 'mantenimiento_general',
        service_description: descShort,
        project_id: work.project_id || '',
        lead_id: work.lead_id || '',
        order_id: work.order_id || '',
        work_label: work.work_label || '',
        report_id: report.id,
        architect_user_id: acc.user_id || '',
        architect_name: acc.name || '',
        transcription: String(transcription),
        stages: stages.map((s) => ({ name: s.name, description: s.description, duration_days: s.duration_days, hours_estimated: s.hours_estimated, priority: s.priority, cost_estimated: 0 })),
        especialidad,
        segmento,
        rango_costo,
        materials: materials.map((m) => ({
          name: m.name, quantity: m.quantity, unit: m.unit, cost: m.cost,
          source: m.source, inventory_item_id: m.inventory_item_id || '',
          last_date: m.last_date || '', supplier: m.supplier || '', real_cost: 0,
        })),
        crew,
        suggested_labor_cost: suggested_labor,
        estimated_hours_total,
        estimated_materials_total: Math.round(materialsTotal * 100) / 100,
        estimated_total_cost: total_cost,
        analysis_date: new Date().toISOString(),
        status: 'estimado',
      });
    } catch (e) { /* no bloquear el análisis si falla el aprendizaje */ }

    return Response.json({
      ok: true,
      report_id: report.id,
      transcription: String(transcription),
      trabajos: trabajosWithCosts,
      stages,
      materials,
      crew,
      suggested_labor_cost: suggested_labor,
      estimated_hours_total,
      materials_total: materialsTotal,
      total_cost,
      aprendizaje: { n: aprend.n, nCerrados: aprend.nCerrados, resumen: aprend.resumen, sesgoCosto: aprend.sesgoCosto, precisionCosto: aprend.precisionCosto },
      learning_note,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
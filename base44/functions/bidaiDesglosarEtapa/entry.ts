import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { accessInfo } from '../../shared/obraAccess.js';
import { resolverCostosMateriales } from '../../shared/vozMateriales.js';

// BIDAI — Desglosa UNA etapa específica en: qué hacer (subtasks), qué material
// se requiere para ESA etapa (con costo real/IA via resolverCostosMateriales) y
// herramientas. Reusa la misma inteligencia de materiales. SOLO admin/arquitecto.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { stage, work, transcription } = body || {};
    if (!stage || !stage.name) return Response.json({ error: 'Falta la etapa' }, { status: 400 });

    const ctx = String(transcription || work?.work_label || '').slice(0, 800).replace(/"/g, "'");

    const ai = await sr.integrations.Core.InvokeLLM({
      prompt:
        'Eres BIDAI, asistente de planeación de obras de BID Soluciones Integrales (plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, mantenimiento).\n' +
        'Desglosa UNA etapa específica de un trabajo en detalle. Dado el nombre y descripción de la etapa y el contexto del trabajo, devuelve:\n' +
        '- subtasks: pasos específicos a realizar en esta etapa (3 a 8), cada uno {description} claro y accionable.\n' +
        '- materials: materiales específicos necesarios PARA ESTA etapa {name, quantity (numero, por defecto 1), unit (pieza/metro/kg/litro/bolsa/conexion/m2)}.\n' +
        '- tools: herramientas necesarias (lista de strings).\n' +
        'Sé específico y práctico. Responde SOLO el objeto JSON.\n' +
        'Etapa: "' + String(stage.name).replace(/"/g, "'") + '"\n' +
        'Descripción: "' + String(stage.description || '').replace(/"/g, "'") + '"\n' +
        'Contexto del trabajo: "' + ctx + '"',
      response_json_schema: {
        type: 'object',
        properties: {
          subtasks: { type: 'array', items: { type: 'object', properties: { description: { type: 'string' } } } },
          materials: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, quantity: { type: 'number' }, unit: { type: 'string' } } } },
          tools: { type: 'array', items: { type: 'string' } },
        },
      },
    }).catch(() => ({}));

    const subtasks = (ai?.subtasks || []).map((s) => String(s.description || '').trim()).filter(Boolean);
    const materials = (ai?.materials || [])
      .map((m) => ({
        name: String(m.name || '').trim(),
        quantity: Number(m.quantity) || 1,
        unit: String(m.unit || 'pieza').trim() || 'pieza',
      }))
      .filter((m) => m.name);
    const tools = (ai?.tools || []).map((t) => String(t || '').trim()).filter(Boolean);

    const materialsWithCosts = await resolverCostosMateriales(sr, materials);

    return Response.json({
      ok: true,
      stage_name: stage.name,
      subtasks,
      materials: materialsWithCosts,
      tools,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
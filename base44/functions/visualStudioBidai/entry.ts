import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// BIDAI → parámetros estructurados para el editor visual.
// Convierte una instrucción en lenguaje natural en: tipo de intervención,
// materiales/acabados, medidas declaradas, elementos a conservar y los datos
// que faltan (solo los necesarios).

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const instructions = String(body.instructions || '').trim();
    if (!instructions) return Response.json({ error: 'Escribe una instrucción para BIDAI' }, { status: 400 });

    const schema = {
      type: 'object',
      properties: {
        intervention_type: { type: 'string', enum: ['construccion', 'demolicion', 'remodelacion', 'reparacion'] },
        work_description: { type: 'string' },
        materials: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              color_hex: { type: 'string' },
              finish: { type: 'string' },
            },
          },
        },
        preserve: { type: 'array', items: { type: 'string' } },
        measurements: {
          type: 'object',
          properties: {
            width_m: { type: 'number' },
            height_m: { type: 'number' },
            depth_m: { type: 'number' },
          },
        },
        aesthetic_preferences: { type: 'array', items: { type: 'string' } },
        construction_specs: { type: 'array', items: { type: 'string' } },
        missing_info: { type: 'array', items: { type: 'string' } },
      },
    };

    const prompt = `Eres BIDAI, asistente técnico de BID Soluciones Integrales (mantenimiento, construcción y remodelación de inmuebles).
El usuario describe una intervención visual sobre una fotografía de un inmueble. Convierte su texto en parámetros estructurados para un editor de imágenes.

Instrucción del usuario: "${instructions}"
Tipo de intervención actual: ${body.intervention_type || 'remodelacion'}

Reglas:
- intervention_type: construccion (agregar muros, bardas, techumbres, pérgolas, habitaciones), demolicion (quitar o demoler algo), remodelacion (cambiar acabados, pintura, pisos, recubrimientos) o reparacion (corregir daños visibles).
- materials: materiales y acabados concretos con color hex aproximado cuando el usuario mencione un color (ej. porcelanato gris claro #D9D9D9). Máximo 4.
- preserve: elementos que el usuario pide conservar explícitamente.
- measurements: solo medidas que el usuario haya declarado; usa 0 si no las mencionó.
- aesthetic_preferences: preferencias estéticas (color, estilo, tono).
- construction_specs: especificaciones constructivas (material estructural, altura, calibre, tipo de instalación).
- missing_info: máximo 3 datos que realmente faltan y son necesarios para cotizar (ej. "medidas del área", "tipo de muro existente"). No pidas información que ya esté en la instrucción.
No inventes costos, cantidades de obra ni diagnósticos estructurales.`;

    const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: schema,
    });

    const data = typeof res === 'string' ? JSON.parse(res) : res;
    return Response.json({
      intervention_type: data?.intervention_type || body.intervention_type || 'remodelacion',
      work_description: data?.work_description || instructions,
      materials: data?.materials || [],
      preserve: data?.preserve || [],
      measurements: data?.measurements || {},
      aesthetic_preferences: data?.aesthetic_preferences || [],
      construction_specs: data?.construction_specs || [],
      missing_info: data?.missing_info || [],
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
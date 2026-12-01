import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { resolveVisualTarget, sanitizeMessage } from '../../shared/visualStudioAccess.js';
import { describeBarraStorage, resolveBarraStorage } from '../../shared/visualBarra.js';
import { proposalTypologyForMark } from '../../shared/visualProposalScope.js';
import {
  hasVisualMeasureConflict, interventionOperation, mergeSuggestedMeasures, missingVisualInputs, requestedFurnitureTypology,
  summarizeIntervention, visualMeasures, visualObjectTextDetails,
} from '../../shared/visualIntervention.js';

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
    const instructions = String(body.instructions || '').trim().slice(0, 4000);
    if (!instructions) return Response.json({ error: 'Escribe una instrucción para BIDAI' }, { status: 400 });

    const { session, error, status } = await resolveVisualTarget(base44, user, body.session_id || '');
    if (error) return Response.json({ error }, { status });
    const sr = base44.asServiceRole;
    const image = body.source_image_id && await sr.entities.SourceImage.get(body.source_image_id).catch(() => null);
    if (!image || image.is_deleted || image.visual_session_id !== session.id) {
      return Response.json({ error: 'La fotografía no pertenece a esta sesión.' }, { status: 404 });
    }

    let element = null;
    if (body.element_id) {
      element = await sr.entities.BuildingElement.get(body.element_id).catch(() => null);
      const scene = element?.visual_scene_id && await sr.entities.VisualScene.get(element.visual_scene_id).catch(() => null);
      if (!element || element.is_deleted || !scene || scene.is_deleted
        || scene.visual_session_id !== session.id || scene.source_image_id !== image.id) {
        return Response.json({ error: 'El elemento no pertenece a esta fotografía.' }, { status: 404 });
      }
    }
    const context = summarizeIntervention(element);
    const operation = context.operation || interventionOperation(body.intervention_type);
    const region = body.region_id && await sr.entities.EditRegion.get(body.region_id).catch(() => null);
    if (body.region_id && (!region || region.is_deleted || region.visual_session_id !== session.id || region.source_image_id !== image.id
      || (element && region.element_id && region.element_id !== element.id))) {
      return Response.json({ error: 'La marca no pertenece a esta fotografía.' }, { status: 404 });
    }
    const typology = context.typology || (operation === 'construccion' && (
      region ? proposalTypologyForMark(region, instructions) : requestedFurnitureTypology(instructions)
    )) || '';
    const typedFurniture = typology === 'barra' || typology === 'mueble_tablaroca';
    const typedDetails = visualObjectTextDetails(typology, instructions);
    const measures = mergeSuggestedMeasures(element ? visualMeasures(context.measurements, typology) : body.measurements,
      typedDetails.measurements);
    const recordedMaterials = Array.isArray(body.materials) ? body.materials.slice(0, 6)
      .flatMap((material) => typeof material?.name === 'string' ? [material.name.slice(0, 120)] : []) : [];
    const recordedPreserve = typeof body.preserve === 'string' ? body.preserve.slice(0, 500) : '';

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
      },
    };

    const prompt = `Eres BIDAI, asistente técnico de BID Soluciones Integrales (mantenimiento, construcción y remodelación de inmuebles).
El usuario describe una intervención visual sobre una fotografía de un inmueble. Convierte su texto en parámetros estructurados para un editor de imágenes.

Instrucción del usuario: ${JSON.stringify(instructions)}
Tipo de intervención actual: ${operation}
Trabajo de la fotografía seleccionada: ${JSON.stringify({ ...context, typology })}
Medidas ya registradas en metros: ${JSON.stringify(measures)}
Materiales elegidos: ${JSON.stringify(recordedMaterials)}
Partes a conservar: ${JSON.stringify(recordedPreserve)}
${typology === 'barra' ? describeBarraStorage(resolveBarraStorage(context.storage, instructions)) : ''}

Reglas:
- intervention_type: construccion (agregar muros, bardas, techumbres, pérgolas, habitaciones), demolicion (quitar o demoler algo), remodelacion (cambiar acabados, pintura, pisos, recubrimientos) o reparacion (corregir daños visibles).
- materials: materiales y acabados concretos con color hex aproximado cuando el usuario mencione un color (ej. porcelanato gris claro #D9D9D9). Máximo 4.
- preserve: elementos que el usuario pide conservar explícitamente.
- measurements: solo medidas explícitas en la instrucción. Omite las que no se mencionan, nunca completes ni verifiques medidas. En una barra, el largo frontal corresponde a width_m, el fondo a depth_m y la altura de la cubierta a height_m.
- aesthetic_preferences: preferencias estéticas (color, estilo, tono).
- construction_specs: especificaciones constructivas (material estructural, altura, calibre, tipo de instalación).
Esta tarea es una propuesta visual conceptual. La ubicación, el diagnóstico estructural y las medidas faltantes no son requisitos para visualizar. Conserva la intención y los materiales elegidos. No emitas instrucciones de demolición ni afirmes que un elemento se puede retirar de forma segura.`;

    const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: schema,
    });

    const data = typeof res === 'string' ? JSON.parse(res) : res;
    return Response.json({
      intervention_type: operation,
      work_description: data?.work_description || instructions,
      materials: !element && !recordedMaterials.length && typedDetails.material ? [{ name: typedDetails.material }] : data?.materials || [],
      preserve: data?.preserve || [],
      measurements: mergeSuggestedMeasures(measures, element || typedFurniture ? {} : data?.measurements),
      aesthetic_preferences: data?.aesthetic_preferences || [],
      construction_specs: data?.construction_specs || [],
      missing_info: [
        ...missingVisualInputs(['zona'], { hasRegion: body.has_region === true, description: instructions }),
        ...(hasVisualMeasureConflict(instructions, measures, context.typology)
          ? ['Las medidas de la descripción difieren de las guardadas. Revisa la ficha para confirmar cuál versión quieres usar.']
          : []),
      ],
    });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || 'BIDAI no pudo interpretar la instrucción.') }, { status: 500 });
  }
}

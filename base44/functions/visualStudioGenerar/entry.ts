import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { buildVisualPrompt } from '../../shared/visualStudioPrompt.js';

// BID Visual Studio AI — generación real de visualizaciones.
// Recibe la fotografía original, la máscara y los parámetros estructurados,
// llama al proveedor de edición de imágenes y guarda la variante resultante.
// Si el proveedor no devuelve imagen, el job queda en error: nunca se simula
// un resultado.

const VALID_TYPES = ['construccion', 'demolicion', 'remodelacion', 'reparacion'];

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const {
      session_id, visual_project_id, client_email, source_image_url, mask_url,
      intervention_type, instructions, materials, preserve, measurements,
      variant_label, zone, model,
    } = body;

    if (!source_image_url) return Response.json({ error: 'La fotografía original es obligatoria' }, { status: 400 });
    if (!instructions || !String(instructions).trim()) {
      return Response.json({ error: 'Escribe qué quieres cambiar antes de generar' }, { status: 400 });
    }
    if (!VALID_TYPES.includes(intervention_type)) {
      return Response.json({ error: 'Tipo de intervención inválido' }, { status: 400 });
    }

    const prompt = buildVisualPrompt({
      intervention_type,
      instructions: String(instructions).trim(),
      materials: Array.isArray(materials) ? materials : [],
      preserve: Array.isArray(preserve) ? preserve : [],
      measurements: measurements || {},
      zone,
    });

    const job = await base44.entities.AIProcessingJob.create({
      visual_session_id: session_id,
      client_email,
      status: 'procesando',
      provider: 'core.generate_image',
      model: model || 'automatic',
      prompt,
      input_image_url: source_image_url,
      mask_url: mask_url || '',
      attempts: 1,
      started_at: new Date().toISOString(),
      created_by_name: user.full_name || user.email,
    });

    try {
      const existing = [source_image_url];
      if (mask_url) existing.push(mask_url);

      const result = await base44.asServiceRole.integrations.Core.GenerateImage({
        prompt,
        existing_image_urls: existing,
      });
      const image_url = result?.url || result?.data?.url;
      if (!image_url) throw new Error('El proveedor no devolvió ninguna imagen');

      const variant = await base44.entities.VisualVariant.create({
        visual_session_id: session_id,
        visual_project_id,
        client_email,
        variant_label: variant_label || 'Propuesta',
        image_url,
        source_image_url,
        mask_url: mask_url || '',
        intervention_type,
        instructions: String(instructions).trim(),
        materials: Array.isArray(materials) ? materials : [],
        preserve_items: Array.isArray(preserve) ? preserve : [],
        measurements: measurements || {},
        status: 'pendiente',
        model: model || 'automatic',
        prompt,
        generation_round: 1,
        created_by_name: user.full_name || user.email,
      });

      await base44.entities.AIProcessingJob.update(job.id, {
        status: 'completado',
        visual_variant_id: variant.id,
        finished_at: new Date().toISOString(),
        cost_note: '1 generación de imagen (créditos de integración Core.GenerateImage)',
      });

      return Response.json({ variant, job_id: job.id });
    } catch (genError) {
      const message = String(genError?.message || genError).slice(0, 900);
      await base44.entities.AIProcessingJob.update(job.id, {
        status: 'error',
        error_message: message,
        finished_at: new Date().toISOString(),
      });
      return Response.json(
        { error: 'No se pudo generar la visualización', detail: message, job_id: job.id },
        { status: 502 },
      );
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
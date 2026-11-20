import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { buildVisualPrompt } from '../../shared/visualStudioPrompt.js';
import {
  loadAccessProfile, canAccessVisual, signVisualFile, sanitizeMessage,
} from '../../shared/visualStudioAccess.js';

// BID Visual Studio AI — generación real de visualizaciones.
// Reglas de privacidad y control:
//  - Las fotografías y máscaras son privadas: al proveedor solo se le entrega
//    una URL firmada de 10 minutos, nunca un enlace permanente.
//  - El render resultante se descarga y se guarda en almacenamiento privado.
//  - Los mensajes de error se guardan sin enlaces ni tokens.
//  - Una sola generación simultánea por sesión, para controlar créditos.

const VALID_TYPES = ['construccion', 'demolicion', 'remodelacion', 'reparacion'];

async function toPrivateUri(base44, sourceUrl, name) {
  const resp = await fetch(sourceUrl, { signal: AbortSignal.timeout(90000) });
  if (!resp.ok) throw new Error(`No se pudo descargar el render generado (${resp.status})`);
  const buf = await resp.arrayBuffer();
  const type = resp.headers.get('content-type') || 'image/png';
  const ext = type.includes('jpeg') ? 'jpg' : type.includes('webp') ? 'webp' : 'png';
  const up = await base44.integrations.Core.UploadPrivateFile({
    file: new File([buf], `${name}.${ext}`, { type }),
  });
  return up?.file_uri || up?.data?.file_uri || '';
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const {
      session_id, visual_project_id, client_email,
      source_image_url, source_image_uri, source_image_id,
      mask_url, mask_uri,
      intervention_type, instructions, materials, preserve, measurements,
      variant_label, zone, model,
    } = body;

    if (!source_image_uri && !source_image_url) {
      return Response.json({ error: 'La fotografía original es obligatoria' }, { status: 400 });
    }
    if (!instructions || !String(instructions).trim()) {
      return Response.json({ error: 'Escribe qué quieres cambiar antes de generar' }, { status: 400 });
    }
    if (!VALID_TYPES.includes(intervention_type)) {
      return Response.json({ error: 'Tipo de intervención inválido' }, { status: 400 });
    }

    const sr = base44.asServiceRole;
    const session = session_id
      ? await sr.entities.VisualSession.get(session_id).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
      : null;
    if (session_id && !session) {
      return Response.json({ error: 'Sesión visual no encontrada' }, { status: 404 });
    }
    const visualProjectId = visual_project_id || session?.visual_project_id || '';
    const project = visualProjectId
      ? await sr.entities.VisualProject.get(visualProjectId).catch(() => null)
      : null;
    const obra = project?.project_id
      ? await sr.entities.OpProject.get(project.project_id).catch(() => null)
      : null;

    // El correo del cliente NUNCA se toma del cuerpo de la petición.
    const profile = await loadAccessProfile(base44, user);
    const allowed = await canAccessVisual(base44, user, profile, {
      is_deleted: !!session?.is_deleted,
      project_is_deleted: !!project?.is_deleted,
      project_created_by_id: project?.created_by_id || '',
      client_email: project?.client_email || '',
      project_id: project?.project_id || '',
      responsible_email: obra?.responsible_email || '',
    }, { write: true });
    if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

    // Control de créditos: una generación simultánea por sesión.
    if (session_id) {
      const inFlight = await sr.entities.AIProcessingJob
        .filter({ visual_session_id: session_id, status: 'procesando' })
        .catch(() => []);
      if ((inFlight || []).length > 0) {
        return Response.json(
          { error: 'Ya hay una generación en curso para esta zona. Espera a que termine.' },
          { status: 429 },
        );
      }
    }

    // Al proveedor solo se le entrega acceso temporal a los archivos privados.
    let providerSourceUrl = source_image_url || '';
    if (!providerSourceUrl && source_image_uri) {
      providerSourceUrl = await signVisualFile(base44, source_image_uri, 600);
    }
    if (!providerSourceUrl) {
      return Response.json({ error: 'No se pudo preparar la fotografía original' }, { status: 400 });
    }

    let providerMaskUrl = mask_url || '';
    if (!providerMaskUrl && mask_uri) {
      providerMaskUrl = await signVisualFile(base44, mask_uri, 600);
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
      input_image_url: source_image_uri || source_image_url,
      mask_url: mask_uri || mask_url || '',
      attempts: 1,
      started_at: new Date().toISOString(),
      created_by_name: user.full_name || user.email,
    });

    try {
      const existing = [providerSourceUrl];
      if (providerMaskUrl) existing.push(providerMaskUrl);

      const result = await base44.asServiceRole.integrations.Core.GenerateImage({
        prompt,
        existing_image_urls: existing,
      });
      const generatedUrl = result?.url || result?.data?.url;
      if (!generatedUrl) throw new Error('El proveedor no devolvió ninguna imagen');

      const imageUri = await toPrivateUri(base44, generatedUrl, `render-${session_id || Date.now()}`);
      if (!imageUri) throw new Error('No se pudo guardar el render en almacenamiento privado');

      const variant = await base44.entities.VisualVariant.create({
        visual_session_id: session_id,
        visual_project_id: visualProjectId,
        client_email,
        variant_label: variant_label || 'Propuesta',
        image_uri: imageUri,
        image_url: '',
        source_image_id: source_image_id || '',
        source_image_uri: source_image_uri || '',
        source_image_url: source_image_url || '',
        mask_uri: mask_uri || '',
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
      const message = sanitizeMessage(genError?.message || genError, 900);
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
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}
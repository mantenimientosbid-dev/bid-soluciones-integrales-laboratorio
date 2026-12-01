import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { secrets } from 'base44:runtime';
import {
  buildProposalGeneration, buildProposalScope, proposalTypologyForMark,
} from '../../shared/visualProposalScope.js';
import { proposalMaskPng } from '../../shared/visualProposalMask.js';
import {
  loadAccessProfile, canAccessVisual, signVisualFile, sanitizeMessage,
} from '../../shared/visualStudioAccess.js';
import {
  loadEngineConfig, submitJob, OPERATIONS, OPERATION_BY_INTERVENTION, INTERVENTION_BY_OPERATION,
  operationRoute, OPERATIONS_BY_PROVIDER, OPERATION_LABELS,
} from '../../shared/visualEngine/index.js';
import { storePrivateImage, variantPayloadFromJob } from '../../shared/visualEngine/result.js';
import { checkGenerationQuota } from '../../shared/visualEngine/quota.js';
import {
  reserveGeneration, markSent, markCompleted, markFailed,
} from '../../shared/visualEngine/usageBudget.js';
import { downloadHeaders, estimateCost } from '../../shared/visualEngine/replicate.js';

// BID Visual Studio AI — generación con motor intercambiable.
//
//  - `operation` (remove | finish | construct | repair) es la fuente de verdad;
//    `intervention_type` se acepta por compatibilidad y se deriva de la operación.
//  - El motor activo se lee de VisualEngineConfig. Por defecto base44_native.
//  - base44_native responde en la misma llamada (síncrono).
//  - Un motor externo devuelve el trabajo en `procesando`; el cliente consulta
//    visualStudioTrabajoEstado hasta que se completa.
//  - La máscara binaria (blanco = intervenir, negro = conservar) se entrega como
//    URL firmada de 10 minutos. En base44_native viaja solo como imagen de
//    referencia: la plataforma no recibe máscaras reales.

function logProposalInTest(correlationId: string, boundary: string, summary: object) {
  if (secrets?.get?.('BID_ENVIRONMENT') === 'test' && secrets?.get?.('BID_VISUAL_TRACE') === '1') {
    console.info('[BID visual proposal]', { correlation_id: correlationId, boundary, ...summary });
  }
}

export default async function (req) {
  let admin = false;
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    admin = user.role === 'admin';

    const body = await req.json().catch(() => ({}));
    const correlationId = crypto.randomUUID();
    const {
      session_id, visual_project_id, source_image_id,
      mask_width, mask_height, mask_operation,
      target_regions, target_element_id,
      intervention_type, instructions, variant_label, model, operation: rawOperation,
    } = body;

    if (!session_id || !source_image_id || !Array.isArray(target_regions)) {
      return Response.json({ error: 'Abre la fotografía y revisa sus zonas guardadas en Diseñar antes de generar.' }, { status: 400 });
    }
    if (!instructions || !String(instructions).trim()) {
      return Response.json({ error: 'Escribe qué quieres cambiar antes de generar' }, { status: 400 });
    }

    const operation = OPERATIONS.includes(rawOperation)
      ? rawOperation
      : OPERATION_BY_INTERVENTION[intervention_type] || '';
    const interventionType = INTERVENTION_BY_OPERATION[operation] || '';

    if (!operation || !interventionType) {
      return Response.json({ error: 'Operación inválida' }, { status: 400 });
    }

    const sr = base44.asServiceRole;
    const session = session_id
      ? await sr.entities.VisualSession.get(session_id).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
      : null;
    if (session_id && !session) {
      return Response.json({ error: 'Sesión visual no encontrada' }, { status: 404 });
    }
    if (session && visual_project_id && visual_project_id !== session.visual_project_id) {
      return Response.json({ error: 'El proyecto no corresponde a la sesión.' }, { status: 400 });
    }
    const visualProjectId = session?.visual_project_id || visual_project_id || '';
    const project = visualProjectId
      ? await sr.entities.VisualProject.get(visualProjectId).catch(() => null)
      : null;
    const obra = project?.project_id
      ? await sr.entities.OpProject.get(project.project_id).catch(() => null)
      : null;

    // El correo del cliente NUNCA se toma del cuerpo de la petición para permisos.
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

    let designScope = null;
    let proposalElement = null;
    let storedRegions = [];
    let originalUri = '';
    let originalUrl = '';
    {
      const getElement = (id: string) => sr.entities.BuildingElement.get(id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      const getScene = (id: string) => sr.entities.VisualScene.get(id)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      const [source, regionResult, element] = await Promise.all([
        sr.entities.SourceImage.get(source_image_id).catch((e) => (e.status === 404 ? null : Promise.reject(e))),
        sr.entities.EditRegion.filter({ visual_session_id: session.id, source_image_id }, { limit: 500 }),
        target_element_id ? getElement(target_element_id) : null,
      ]);
      const scene = element?.visual_scene_id ? await getScene(element.visual_scene_id) : null;
      storedRegions = Array.isArray(regionResult) ? regionResult : regionResult?.items || [];
      proposalElement = element;
      const scopeInput = { source, session, body, operation, storedRegions, element, scene };
      try {
        designScope = buildProposalScope(scopeInput);
        const active = designScope.target_regions.filter((region) => region.type !== 'conservar');
        if (active.length > 1) {
          const otherIds = [...new Set(active.map(({ element_id }) => element_id).filter((id) => id && id !== target_element_id))];
          const linked = await Promise.all(otherIds.map(getElement));
          if (linked.some((item) => !item?.is_deleted && ['barra', 'mueble_tablaroca'].includes(item?.typology_key))) {
            throw new Error('Selecciona una sola figura de barra o mueble para generar con sus propias medidas y materiales.');
          }
        } else if (!designScope.element && active[0].element_id) {
          const linked = await getElement(active[0].element_id);
          if (['barra', 'mueble_tablaroca'].includes(linked?.typology_key)) {
            designScope = buildProposalScope({ ...scopeInput,
              body: { ...body, target_element_id: linked.id },
              element: linked, scene: await getScene(linked.visual_scene_id),
            });
            proposalElement = linked;
          }
        }
      } catch (error) {
        return Response.json({ error: error.message }, { status: 400 });
      }
      const active = designScope.target_regions.filter((region) => region.type !== 'conservar');
      const guideKey = !designScope.element && active.length === 1 ? proposalTypologyForMark(active[0], instructions) : '';
      if (guideKey) {
        const rows = await sr.entities.ConstructionTypology.filter({ key: guideKey, active: true }, { limit: 1 });
        const typologies = Array.isArray(rows) ? rows : rows?.items || [];
        designScope = buildProposalScope({ ...scopeInput, typologies });
        if (!designScope.element && ['barra', 'mueble_tablaroca'].includes(guideKey)) {
          return Response.json({ error: 'La tipología solicitada no está activa en la biblioteca. Revisa el alcance en Diseñar.' }, { status: 409 });
        }
      }
      originalUri = source.file_uri || '';
      originalUrl = source.file_url || '';
    }
    logProposalInTest(correlationId, 'alcance_guardado', {
      operation, width: designScope.mask_size.width, height: designScope.mask_size.height,
      regions: designScope.target_regions.map(({ type, shape, points }) => ({ type, shape, vertices: points.length })),
      typology: designScope.element?.typology_key || null,
    });

    const engine = await loadEngineConfig(base44);
    if (!engine.enabled) {
      return Response.json({ error: 'El motor de IA visual está desactivado en Configuración.' }, { status: 503 });
    }

    // Enrutamiento híbrido: cada operación tiene su propio proveedor.
    // Eliminar → Replicate (máscara binaria real); Construir, Acabados y Reparar
    // → motor Base44. Si el proveedor de la operación falla, el error se devuelve
    // tal cual: no se reenvía a otro motor ni se consumen créditos adicionales.
    const route = operationRoute(engine, operation);

    // Cada motor declara sus operaciones reales. Replicate solo ejecuta Eliminar.
    if (!route.supported) {
      return Response.json({
        error: 'Esta operación no está habilitada en el motor asignado.',
        ...(admin ? {
          detail: `${OPERATION_LABELS[operation] || operation} usa ${route.provider}, que solo ejecuta: ${(OPERATIONS_BY_PROVIDER[route.provider] || []).map((key) => OPERATION_LABELS[key] || key).join(', ')}.`,
          provider: route.provider,
        } : {}),
      }, { status: 400 });
    }

    if (!route.configured) {
      const detail = route.provider === 'replicate_api'
        ? 'Falta el secreto REPLICATE_API_TOKEN. La eliminación con máscara real no puede ejecutarse hasta que se configure.'
        : 'Faltan los secretos COMFYUI_BASE_URL y COMFYUI_API_KEY.';
      return Response.json({
        error: 'El motor asignado a esta operación no está configurado todavía.',
        ...(admin ? { detail, provider: route.provider } : {}),
      }, { status: 503 });
    }

    // Control de créditos: un trabajo activo por sesión.
    if (session_id) {
      const inFlight = await sr.entities.AIProcessingJob
        .filter({ visual_session_id: session_id, status: { $in: ['en_cola', 'procesando'] } })
        .catch(() => []);
      if ((inFlight || []).length > 0) {
        return Response.json(
          { error: 'Ya hay una generación en curso para esta zona. Espera a que termine.' },
          { status: 429 },
        );
      }
    }

    // Cuota y gasto por usuario: control SECUNDARIO, se conserva tal cual.
    const quota = await checkGenerationQuota({ sr, user, config: engine, provider: route.provider });
    if (!quota.allowed) {
      return Response.json(
        admin ? { error: quota.message, code: quota.code, usage: quota.usage }
          : { error: 'La generación no está disponible en este momento.' },
        { status: 429 },
      );
    }

    // Al proveedor solo se le entrega acceso temporal a los archivos privados.
    // 15 minutos: suficiente para que el proveedor descargue al iniciar el trabajo.
    const providerSourceUrl = originalUri
      ? await signVisualFile(base44, originalUri, 900)
      : originalUrl;
    if (!providerSourceUrl) {
      return Response.json({ error: 'No se pudo preparar la fotografía original' }, { status: 400 });
    }

    let mask;
    try {
      mask = await proposalMaskPng(designScope);
    } catch (error) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    const uploaded = await sr.integrations.Core.UploadPrivateFile({
      file: new File([mask], `mascara-${crypto.randomUUID()}.png`, { type: mask.type }),
    });
    const savedMaskUri = uploaded?.file_uri || uploaded?.data?.file_uri || '';
    const providerMaskUrl = savedMaskUri ? await signVisualFile(base44, savedMaskUri, 900) : '';
    if (!providerMaskUrl) {
      return Response.json({ error: 'No se pudo preparar la máscara de la intervención.' }, { status: 400 });
    }

    const generation = buildProposalGeneration({
      body, operation, scope: designScope, element: proposalElement, storedRegions,
    });
    const { prompt } = generation;
    logProposalInTest(correlationId, 'solicitud_preparada', {
      mask_bytes: mask.size, source_ready: !!providerSourceUrl, mask_ready: !!providerMaskUrl,
      measurement_count: Object.keys(generation.measurements).length,
      material_count: generation.materials.length, protected_item_count: generation.preserve.length,
    });

    const modelForOperation = route.provider === 'replicate_api'
      ? engine.models?.[operation] || engine.replicate_model || model || ''
      : engine.models?.[operation] || model || '';
    const modelVersion = route.provider === 'replicate_api' ? engine.replicate_version || '' : '';
    const startedAt = new Date().toISOString();
    const engineMeta = {
      visual_project_id: visualProjectId,
      variant_label: variant_label || 'Propuesta',
      source_image_id: source_image_id || '',
      source_image_uri: originalUri,
      source_image_url: originalUrl,
      intervention_type: interventionType,
      instructions: generation.instructions,
      materials: generation.materials,
      preserve_items: generation.preserve,
      measurements: generation.measurements,
      operation,
      mask_operation: mask_operation || operation,
      mask_width: Number(mask_width) || 0,
      mask_height: Number(mask_height) || 0,
      mask_polarity: engine.mask_polarity || 'white_is_hole',
      engine_provider: route.provider,
      ...(designScope ? {
        design_scope: designScope,
        design_element_configuration: generation.elementConfiguration,
        design_element_stage: generation.elementStage,
      } : {}),
    };

    // Cuota GLOBAL del mes: una sola bolsa compartida por todos los perfiles.
    // Se reserva justo antes de enviar; si algo falla antes, no se aparta nada.
    const reservation = await reserveGeneration({
      sr,
      user,
      provider: route.provider,
      operation,
      kind: body?.request_kind || 'generate_image',
      model: modelForOperation,
      refs: { visual_project_id: visualProjectId, visual_session_id: session_id || '' },
    });
    if (!reservation.allowed) {
      return Response.json(
        admin ? { error: reservation.message, code: reservation.code, usage: reservation.usage }
          : { error: 'La generación no está disponible en este momento.' },
        { status: 429 },
      );
    }
    const usageEventId = reservation.event?.id || '';

    const job = await sr.entities.AIProcessingJob.create({
      visual_session_id: session_id,
      client_email: session.client_email || project?.client_email || '',
      status: 'procesando',
      provider: route.provider,
      model: modelForOperation,
      model_version: modelVersion,
      operation,
      prompt,
      input_image_url: originalUri || originalUrl,
      mask_url: savedMaskUri,
      attempts: 1,
      started_at: startedAt,
      engine_meta: { ...engineMeta, usage_event_id: usageEventId },
      created_by_name: user.full_name || user.email,
    });

    const outcome = await submitJob({
      base44,
      config: engine,
      provider: route.provider,
      request: {
        prompt,
        imageUrl: providerSourceUrl,
        maskUrl: providerMaskUrl,
        operation,
        model: modelForOperation,
        modelVersion,
        maskPolarity: engine.mask_polarity || 'white_is_hole',
        projectId: visualProjectId,
        sessionId: session_id || '',
      },
    });
    logProposalInTest(correlationId, 'respuesta_proveedor', {
      status: outcome.status, has_image: !!outcome.result_url,
    });

    const duration = Math.max(0, Date.now() - new Date(startedAt).getTime());

    if (outcome.status === 'failed') {
      const message = sanitizeMessage(outcome.error || 'El motor no pudo completar el trabajo', 900);
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'error',
        error_message: message,
        duration_ms: duration,
        finished_at: new Date().toISOString(),
      });
      // El proveedor recibió la solicitud: puede facturarse aunque falle.
      await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
      return Response.json(
        { error: 'No se pudo generar la visualización', ...(admin ? { detail: message, job_id: job.id } : {}) },
        { status: 502 },
      );
    }

    if (outcome.status === 'processing') {
      await markSent(sr, usageEventId, {
        providerJobId: outcome.provider_job_id || '',
        model: outcome.model || modelForOperation,
      }).catch(() => null);
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'procesando',
        provider_job_id: outcome.provider_job_id || '',
        model: outcome.model || modelForOperation,
        model_version: outcome.model_version || modelVersion,
        duration_ms: duration,
        engine_meta: { ...engineMeta, usage_event_id: usageEventId, provider_meta: outcome.meta || {} },
      });
      return Response.json({
        job_id: job.id,
        status: 'procesando',
        ...(admin ? { provider: route.provider } : {}),
      });
    }

    // Motor síncrono: el resultado ya está listo.
    let imageUri;
    try {
      imageUri = await storePrivateImage(base44, outcome.result_url, `render-${session_id}`, {
        headers: route.provider === 'replicate_api' ? downloadHeaders() : {},
      });
    } catch (error) {
      const message = sanitizeMessage(error?.message, 400);
      await sr.entities.AIProcessingJob.update(job.id, {
        status: 'error', error_message: message, duration_ms: duration, finished_at: new Date().toISOString(),
      });
      await markFailed(sr, usageEventId, { message, billable: true }).catch(() => null);
      return Response.json({ error: 'El proveedor respondió, pero la imagen no se pudo guardar.' }, { status: 502 });
    }
    const variant = await base44.entities.VisualVariant.create(
      variantPayloadFromJob({ ...job, model: outcome.model || modelForOperation, engine_meta: engineMeta }, imageUri),
    );

    const cost = outcome.cost || {};
    const gpuSeconds = Number(outcome.gpu_seconds);
    await sr.entities.AIProcessingJob.update(job.id, {
      status: 'completado',
      visual_variant_id: variant.id,
      output_uri: imageUri,
      model: outcome.model || modelForOperation,
      model_version: outcome.model_version || modelVersion,
      duration_ms: duration,
      gpu_seconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
      cost_value: typeof cost.value === 'number' ? cost.value : undefined,
      cost_unit: cost.unit || '',
      cost_currency: cost.currency || '',
      cost_estimate_value: estimateCost(gpuSeconds, engine.gpu_price_per_second) ?? undefined,
      cost_estimate_currency: 'USD',
      finished_at: new Date().toISOString(),
      cost_note: cost.note || '',
    });

    await markCompleted(sr, usageEventId, {
      estimatedUsd: estimateCost(gpuSeconds, engine.gpu_price_per_second) ?? undefined,
      observedUsd: cost.currency === 'USD' && typeof cost.value === 'number' ? cost.value : undefined,
      gpuSeconds: Number.isFinite(gpuSeconds) ? gpuSeconds : undefined,
      model: outcome.model || modelForOperation,
    }).catch(() => null);

    const warning = operation === 'remove' && route.provider === 'base44_native'
      ? 'La eliminación es aproximada. Revisa cómo quedó la zona antes de aprobar la propuesta.'
      : '';

    return Response.json({ job_id: job.id, status: 'completado', ...(admin ? { variant, provider: route.provider } : { variant_id: variant.id }), warning });
  } catch (error) {
    return Response.json({ error: admin ? sanitizeMessage(error?.message || error, 400) : 'No se pudo generar la visualización.' }, { status: 500 });
  }
}

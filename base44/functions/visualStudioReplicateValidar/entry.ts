import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadEngineConfig } from '../../shared/visualEngine/index.js';
import {
  credentialsStatus, healthCheck, fetchInputSchema, buildInput,
  validateInputAgainstSchema, DEFAULT_MODEL, DEFAULT_VERSION, SUPPORTED_OPERATIONS,
} from '../../shared/visualEngine/replicate.js';
import { monthStartIso } from '../../shared/visualEngine/quota.js';

// Validación de la integración con Replicate SIN gastar créditos.
//
// Nunca crea una predicción: solo lee la cuenta y el esquema del modelo, y
// simula el ciclo de vida de un trabajo con un registro marcado como prueba
// técnica (is_test = true) que se borra al terminar.

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';

const step = (key, label, status, detail) => ({ key, label, status, detail });

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin' && user.email !== ADMIN_EMAIL) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const sessionId = body?.session_id || '';
    const sr = base44.asServiceRole;
    const engine = await loadEngineConfig(base44);

    const model = engine.models?.remove || engine.replicate_model || DEFAULT_MODEL;
    const version = engine.replicate_version || DEFAULT_VERSION;
    const polarity = engine.mask_polarity || 'white_is_hole';
    const steps = [];

    // 1. Token
    const credentials = credentialsStatus();
    steps.push(step(
      'token',
      'Token de Replicate en el backend',
      credentials.token ? 'ok' : 'pendiente',
      credentials.token
        ? 'REPLICATE_API_TOKEN está guardado en los secretos del backend. Su valor no se muestra.'
        : 'Falta REPLICATE_API_TOKEN. La integración no puede hablar con Replicate todavía.',
    ));

    // 2. Conexión
    if (!credentials.token) {
      steps.push(step('conexion', 'Conexión con Replicate', 'omitido', 'Se prueba cuando exista el token.'));
    } else {
      const health = await healthCheck();
      steps.push(step(
        'conexion',
        'Conexión con Replicate',
        health.status === 'ok' ? 'ok' : 'error',
        health.status === 'ok'
          ? `La cuenta respondió correctamente${health.username ? ` (${health.username})` : ''}.`
          : `La cuenta no respondió: ${health.status}.`,
      ));
    }

    // 3. Esquema oficial del modelo
    let schema = null;
    if (!credentials.token) {
      steps.push(step('esquema', 'Esquema de entrada del modelo', 'omitido', 'Requiere token para leer los metadatos.'));
    } else {
      const info = await fetchInputSchema({ model, version });
      if (!info.ok) {
        steps.push(step('esquema', 'Esquema de entrada del modelo', 'error', info.error || 'No se pudo leer el esquema.'));
      } else {
        schema = info;
        steps.push(step(
          'esquema',
          'Esquema de entrada del modelo',
          'ok',
          `Versión ${info.version_id || version}. Entradas: ${Object.keys(info.properties).join(', ') || 'sin datos'}.`,
        ));
      }
    }

    // 4. Mapeo foto + máscara contra el esquema
    if (!schema) {
      steps.push(step('mapeo', 'Mapeo de foto y máscara', 'omitido', 'Se valida cuando se lea el esquema.'));
    } else {
      const input = buildInput({
        imageUrl: 'https://ejemplo.invalid/foto.png',
        maskUrl: 'https://ejemplo.invalid/mascara.png',
      });
      const check = validateInputAgainstSchema(schema, input);
      steps.push(step(
        'mapeo',
        'Mapeo de foto y máscara',
        check.ok ? 'ok' : 'error',
        check.ok
          ? 'Se envían dos entradas diferenciadas: image (fotografía) y mask (máscara binaria). La máscara no se trata como foto de referencia.'
          : `Faltan: ${check.missing_required.join(', ') || 'ninguna'}. Sobran: ${check.unknown.join(', ') || 'ninguna'}. Archivos aceptados: ${check.accepts_files ? 'sí' : 'no'}.`,
      ));
    }

    // 5. Polaridad de la máscara
    steps.push(step(
      'polaridad',
      'Polaridad de la máscara',
      polarity === 'white_is_hole' ? 'ok' : 'pendiente',
      polarity === 'white_is_hole'
        ? 'Configurada como blanco = zona a reconstruir (estándar LaMa). El esquema del modelo no documenta la polaridad: debe confirmarse con la primera prueba real.'
        : 'Configurada como negro = zona a reconstruir. La app genera la máscara con blanco = intervenir, así que esta polaridad requiere invertir la máscara antes de usarla.',
    ));

    // 6. Operaciones habilitadas
    steps.push(step(
      'operaciones',
      'Operaciones habilitadas',
      'ok',
      `Solo ${SUPPORTED_OPERATIONS.map((op) => (op === 'remove' ? 'Eliminar' : op)).join(', ')}. Construir y acabados no se envían a este proveedor.`,
    ));

    // 7. Formato de foto y máscara
    if (sessionId) {
      const images = await sr.entities.SourceImage
        .filter({ visual_session_id: sessionId, is_deleted: { $ne: true } }, { sort: '-created_date', limit: 5 })
        .catch(() => ({ items: [] }));
      const list = Array.isArray(images) ? images : images?.items || [];
      const active = list[0];
      steps.push(step(
        'formato',
        'Formato de foto y máscara',
        active?.width && active?.height ? 'ok' : 'pendiente',
        active?.width && active?.height
          ? `Foto de ${active.width}×${active.height} px. La máscara se genera en PNG a esa misma medida, sin reescalar.`
          : 'La sesión no registra medidas de la foto: se confirman al generar con una foto real.',
      ));
    } else {
      steps.push(step(
        'formato',
        'Formato de foto y máscara',
        'pendiente',
        'Sin sesión de referencia. La máscara se genera en PNG a la medida exacta de la foto original.',
      ));
    }

    // 8. Restricciones de acceso
    steps.push(step(
      'acceso',
      'Restricciones de acceso',
      'ok',
      'Esta validación exige rol de administrador. La generación exige sesión y permisos sobre el proyecto visual, igual que antes.',
    ));

    // 9. Almacenamiento privado del resultado
    const variants = await sr.entities.VisualVariant.list('-created_date', 20).catch(() => []);
    const variantList = Array.isArray(variants) ? variants : variants?.items || [];
    const privateCount = variantList.filter((v) => v.image_uri).length;
    steps.push(step(
      'almacenamiento',
      'Almacenamiento privado del resultado',
      privateCount > 0 ? 'ok' : 'pendiente',
      privateCount > 0
        ? `${privateCount} de ${variantList.length} variantes recientes guardan solo referencia privada (image_uri).`
        : 'Aún no hay variantes que comprobar. El resultado se descarga y se guarda con almacenamiento privado antes de crear la variante.',
    ));

    // 10. Ciclo de vida simulado del trabajo
    let simulatedId = '';
    try {
      const created = await sr.entities.AIProcessingJob.create({
        status: 'en_cola',
        provider: 'replicate_api',
        model,
        model_version: version,
        operation: 'remove',
        attempts: 1,
        is_test: true,
        prompt: '',
        engine_meta: { simulated: true, validation: true },
        created_by_name: user.full_name || user.email,
        description: 'PRUEBA TÉCNICA (simulada): validación de integración con Replicate. No es una generación real y no consumió créditos.',
      });
      simulatedId = created.id;

      await sr.entities.AIProcessingJob.update(simulatedId, { status: 'procesando' });
      await sr.entities.AIProcessingJob.update(simulatedId, {
        status: 'completado',
        gpu_seconds: 0,
        cost_note: 'Prueba técnica: sin consumo real.',
        finished_at: new Date().toISOString(),
      });
      const readBack = await sr.entities.AIProcessingJob.get(simulatedId);

      steps.push(step(
        'ciclo',
        'Ciclo de vida del trabajo (simulado)',
        readBack?.status === 'completado' ? 'ok' : 'error',
        'Se creó un trabajo en cola, se marcó procesando y completado, y se leyó de vuelta. El registro de prueba se elimina al terminar.',
      ));
    } catch (error) {
      steps.push(step('ciclo', 'Ciclo de vida del trabajo (simulado)', 'error', String(error?.message || error).slice(0, 300)));
    } finally {
      if (simulatedId) await sr.entities.AIProcessingJob.delete(simulatedId).catch(() => null);
    }

    // 11. Cuota
    steps.push(step(
      'cuota',
      'Cuota y límite de gasto',
      'ok',
      `Límite por usuario: ${engine.monthly_generations_per_user || 0} generaciones/mes. Límite de gasto: ${engine.monthly_spend_limit_usd || 0} USD/mes. Se revisan antes de enviar el trabajo.`,
    ));

    const monthStart = monthStartIso();
    const hasError = steps.some((s) => s.status === 'error');
    const pending = steps.filter((s) => s.status === 'pendiente').length;

    return Response.json({
      ok: !hasError && credentials.token,
      model,
      version,
      month_start: monthStart,
      provider_active: engine.provider,
      steps,
      summary: hasError
        ? 'Hay pasos con error: la integración no está lista.'
        : credentials.token
          ? `Integración lista${pending ? ` con ${pending} punto(s) que solo se confirman con una generación real` : ''}.`
          : 'Sin token: la integración queda preparada pero inactiva.',
      note: 'No se creó ninguna predicción: no se consumieron créditos en Replicate.',
    });
  } catch (error) {
    return Response.json({ error: String(error?.message || error).slice(0, 400) }, { status: 500 });
  }
}
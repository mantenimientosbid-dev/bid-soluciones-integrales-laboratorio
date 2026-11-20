import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { sanitizeMessage } from '../../shared/visualStudioAccess.js';

// BID Visual Studio AI — retención, inventario y eliminación lógica.
// Solo admin. Nada de lo que hace esta función borra un archivo físico: la
// plataforma no permite eliminar archivos privados desde la aplicación. Lo que
// hace es (1) revocar el acceso marcando el registro como eliminado, (2) dejar
// el archivo en la lista de pendientes de borrado físico y (3) registrar la
// solicitud para poder ejecutarla fuera de la app.

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';

const ENTITIES = {
  SourceImage: { uri: 'file_uri', legacy: 'file_url', parent: 'VisualSession', parentField: 'visual_session_id' },
  VisualVariant: { uri: 'image_uri', legacy: 'image_url', parent: 'VisualSession', parentField: 'visual_session_id' },
  VisualSession: { uri: 'mask_file_uri', legacy: 'mask_file_url', parent: 'VisualProject', parentField: 'visual_project_id' },
  ProgressPhoto: { uri: 'file_uri', legacy: 'file_url', parent: 'VisualProject', parentField: 'visual_project_id' },
  VisualProject: { uri: 'cover_image_uri', legacy: 'cover_image_url', parent: '', parentField: '' },
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const email = String(user.email || '').trim().toLowerCase();
    if (user.role !== 'admin' && email !== ADMIN_EMAIL) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const action = body?.action || 'inventario';
    const sr = base44.asServiceRole;

    const handles = {
      SourceImage: sr.entities.SourceImage,
      VisualVariant: sr.entities.VisualVariant,
      VisualSession: sr.entities.VisualSession,
      ProgressPhoto: sr.entities.ProgressPhoto,
      VisualProject: sr.entities.VisualProject,
    };

    const policyRows = await sr.entities.VisualRetentionPolicy.list().catch(() => []);
    const policy = (policyRows || [])[0] || {};
    const diasActivo = Number(policy.dias_retencion_activo) || 365;
    const diasEliminado = Number(policy.dias_retencion_eliminado) || 30;
    const activa = policy.activa !== false;

    const daysBetween = (iso) => {
      if (!iso) return null;
      const ms = Date.now() - new Date(iso).getTime();
      return Math.floor(ms / 86400000);
    };

    if (action === 'eliminar_logico' || action === 'solicitar_eliminacion') {
      const entity = String(body?.entity || '');
      const recordId = String(body?.record_id || '');
      const cfg = ENTITIES[entity];
      if (!cfg) return Response.json({ error: 'Entidad inválida' }, { status: 400 });
      if (!recordId) return Response.json({ error: 'record_id es obligatorio' }, { status: 400 });

      const record = await handles[entity].get(recordId)
        .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!record) return Response.json({ error: 'Registro no encontrado' }, { status: 404 });

      const now = new Date().toISOString();
      const request = await sr.entities.VisualDeletionRequest.create({
        entity,
        record_id: recordId,
        visual_project_id: record.visual_project_id || (entity === 'VisualProject' ? recordId : ''),
        file_uri: record[cfg.uri] || '',
        reason: String(body?.reason || '').slice(0, 500),
        status: action === 'eliminar_logico' ? 'aplicada' : 'solicitada',
        requested_by_name: user.full_name || user.email,
        requested_by_email: user.email,
        requested_at: now,
        applied_at: action === 'eliminar_logico' ? now : null,
        notes: 'El archivo físico queda pendiente de eliminación fuera de la aplicación.',
      });

      if (action === 'solicitar_eliminacion') {
        return Response.json({
          request,
          aviso: 'Solicitud registrada. El acceso NO se ha revocado todavía: usa eliminar_logico para revocarlo.',
        });
      }

      await handles[entity].update(recordId, {
        is_deleted: true,
        deleted_at: now,
        deleted_by: user.full_name || user.email,
      });

      return Response.json({
        request,
        applied: true,
        aviso: 'Acceso revocado (eliminación lógica). El archivo físico sigue existiendo y queda en el reporte de pendientes de borrado físico.',
      });
    }

    // Inventario y reporte de pendientes.
    const projects = await sr.entities.VisualProject.list().catch(() => []);
    const sessions = await sr.entities.VisualSession.list().catch(() => []);
    const projectIds = new Set((projects || []).map((p) => p.id));
    const sessionIds = new Set((sessions || []).map((s) => s.id));

    const parentExists = (entity, rec) => {
      const cfg = ENTITIES[entity];
      if (!cfg.parent) return true;
      const parentId = rec[cfg.parentField];
      if (!parentId) return false;
      return cfg.parent === 'VisualSession' ? sessionIds.has(parentId) : projectIds.has(parentId);
    };

    const inventario = [];
    const pendientesFisicos = [];

    for (const entity of Object.keys(ENTITIES)) {
      const cfg = ENTITIES[entity];
      const rows = await handles[entity].filter({}, '-created_date', 500).catch(() => []);
      const list = rows || [];

      const conArchivoPrivado = list.filter((r) => !!r[cfg.uri]);
      const conUrlPublica = list.filter((r) => !!r[cfg.legacy]);
      const eliminados = list.filter((r) => r.is_deleted);
      const pendientes = eliminados.filter((r) => !!r[cfg.uri]);
      const huerfanos = list.filter((r) => !r.is_deleted && !parentExists(entity, r));

      pendientes.forEach((r) => {
        const dias = daysBetween(r.deleted_at);
        pendientesFisicos.push({
          entity,
          record_id: r.id,
          file_uri: r[cfg.uri],
          deleted_at: r.deleted_at || '',
          dias_desde_eliminacion: dias,
          listo_para_borrado: activa && dias !== null && dias >= diasEliminado,
        });
      });

      inventario.push({
        entity,
        total: list.length,
        con_archivo_privado: conArchivoPrivado.length,
        con_url_publica: conUrlPublica.length,
        eliminados_logicamente: eliminados.length,
        pendientes_borrado_fisico: pendientes.length,
        huerfanos: huerfanos.length,
        ejemplos_huerfanos: huerfanos.slice(0, 5).map((r) => r.id),
        retencion_dias_activo: diasActivo,
        retencion_dias_eliminado: diasEliminado,
      });
    }

    const solicitudes = await sr.entities.VisualDeletionRequest
      .filter({}, '-requested_at', 100)
      .catch(() => []);

    return Response.json({
      action: 'inventario',
      politica: { activa, dias_retencion_activo: diasActivo, dias_retencion_eliminado: diasEliminado },
      inventario,
      pendientes_borrado_fisico: pendientesFisicos,
      solicitudes_abiertas: (solicitudes || []).filter((s) => s.status === 'solicitada' || s.status === 'aplicada').length,
      aviso: 'Ningún archivo se elimina físicamente desde la aplicación. La eliminación definitiva se ejecuta fuera de la app sobre el almacenamiento privado; aquí solo se revoca el acceso y se documenta el pendiente.',
    });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadAccessProfile, canAccessVisual, signVisualFile } from '../../shared/visualStudioAccess.js';

// BID Visual Studio AI — puerta única de acceso a archivos.
// Los archivos están en almacenamiento privado: esta función valida la sesión,
// los permisos del solicitante y el estado del registro antes de emitir una URL
// firmada de duración limitada. Un registro con eliminación lógica ya no
// entrega su archivo. Los registros anteriores a la migración conservan su URL
// pública: se devuelven tal cual y marcados con legacy: true.

const SIGNED_SECONDS = 900;

const KINDS = {
  source: { entity: 'SourceImage', uri: 'file_uri', legacy: 'file_url' },
  variant: { entity: 'VisualVariant', uri: 'image_uri', legacy: 'image_url' },
  variant_mask: { entity: 'VisualVariant', uri: 'mask_uri', legacy: 'mask_url' },
  stage: { entity: 'VisualStage', uri: 'image_uri', legacy: 'image_url' },
  progress: { entity: 'ProgressPhoto', uri: 'file_uri', legacy: 'file_url' },
  session_mask: { entity: 'VisualSession', uri: 'mask_file_uri', legacy: 'mask_file_url' },
  project_cover: { entity: 'VisualProject', uri: 'cover_image_uri', legacy: 'cover_image_url' },
  project_approved: { entity: 'VisualProject', uri: 'approved_variant_uri', legacy: 'approved_variant_url' },
};

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const incoming = Array.isArray(body?.refs) ? body.refs : [];
    const seen = new Set();
    const refs = incoming
      .filter((r) => r && r.kind && r.id && KINDS[r.kind])
      .filter((r) => {
        const key = `${r.kind}:${r.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 40);

    if (!refs.length) return Response.json({ error: 'Sin archivos solicitados' }, { status: 400 });

    const sr = base44.asServiceRole;
    const handles = {
      SourceImage: sr.entities.SourceImage,
      VisualVariant: sr.entities.VisualVariant,
      ProgressPhoto: sr.entities.ProgressPhoto,
      VisualSession: sr.entities.VisualSession,
      VisualProject: sr.entities.VisualProject,
      VisualStage: sr.entities.VisualStage,
    };

    // Carga por lote: una consulta por entidad, nunca una por archivo.
    const idsByEntity = {};
    refs.forEach((r) => {
      const entity = KINDS[r.kind].entity;
      if (!idsByEntity[entity]) idsByEntity[entity] = new Set();
      idsByEntity[entity].add(r.id);
    });

    const loaded = {};
    await Promise.all(Object.keys(idsByEntity).map(async (entity) => {
      const ids = [...idsByEntity[entity]].slice(0, 200);
      const rows = await handles[entity].filter({ id: { $in: ids } }).catch(() => []);
      (rows || []).forEach((row) => { loaded[`${entity}:${row.id}`] = row; });
    }));

    // Proyectos visuales involucrados (vínculo con la obra y el cliente).
    const projectIds = new Set();
    refs.forEach((r) => {
      const entity = KINDS[r.kind].entity;
      const rec = loaded[`${entity}:${r.id}`];
      if (!rec) return;
      if (entity === 'VisualProject') projectIds.add(rec.id);
      else if (rec.visual_project_id) projectIds.add(rec.visual_project_id);
    });

    const projects = {};
    if (projectIds.size) {
      const rows = await sr.entities.VisualProject
        .filter({ id: { $in: [...projectIds].slice(0, 100) } })
        .catch(() => []);
      (rows || []).forEach((p) => { projects[p.id] = p; });
    }

    // Obras asociadas: dan el responsable de obra (alcance del arquitecto).
    const obraIds = [...new Set(Object.values(projects).map((p) => p.project_id).filter(Boolean))].slice(0, 100);
    const obras = {};
    if (obraIds.length) {
      const rows = await sr.entities.OpProject.filter({ id: { $in: obraIds } }).catch(() => []);
      (rows || []).forEach((o) => { obras[o.id] = o; });
    }

    const profile = await loadAccessProfile(base44, user);
    const cache = {};

    const files = [];
    const denied = [];
    const toSign = [];

    for (const r of refs) {
      const cfg = KINDS[r.kind];
      const key = `${r.kind}:${r.id}`;
      const rec = loaded[`${cfg.entity}:${r.id}`];
      if (!rec) {
        denied.push({ key, reason: 'not_found' });
        continue;
      }

      const project = cfg.entity === 'VisualProject' ? rec : projects[rec.visual_project_id || ''];
      const obra = project?.project_id ? obras[project.project_id] : null;

      const allowed = await canAccessVisual(base44, user, profile, {
        is_deleted: !!rec.is_deleted,
        project_is_deleted: !!project?.is_deleted,
        project_created_by_id: project?.created_by_id || '',
        client_email: project?.client_email || '',
        project_id: project?.project_id || '',
        responsible_email: obra?.responsible_email || '',
      }, { cache });

      if (!allowed) {
        denied.push({ key, reason: rec.is_deleted || project?.is_deleted ? 'deleted' : 'forbidden' });
        continue;
      }

      const uri = rec[cfg.uri] || '';
      if (uri) {
        toSign.push({ key, uri });
      } else if (rec[cfg.legacy]) {
        files.push({ key, url: rec[cfg.legacy], expires_in: 0, legacy: true });
      } else {
        denied.push({ key, reason: 'no_file' });
      }
    }

    // Firma en lotes pequeños: el Worker tiene conexiones limitadas.
    for (let i = 0; i < toSign.length; i += 6) {
      const chunk = toSign.slice(i, i + 6);
      const settled = await Promise.all(chunk.map(async (item) => {
        const url = await signVisualFile(base44, item.uri, SIGNED_SECONDS);
        return { ...item, url };
      }));
      settled.forEach((item) => {
        if (item.url) files.push({ key: item.key, url: item.url, expires_in: SIGNED_SECONDS, legacy: false });
        else denied.push({ key: item.key, reason: 'sign_failed' });
      });
    }

    return Response.json({ files, denied, expires_in: SIGNED_SECONDS });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
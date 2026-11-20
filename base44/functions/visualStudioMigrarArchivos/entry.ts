import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// BID Visual Studio AI — migración de archivos públicos a almacenamiento privado.
// Solo admin. Por defecto corre en modo simulación (dry_run) y NO escribe nada.
// Nunca borra el campo público heredado ni archivos: solo agrega la referencia
// privada (*_uri), así las referencias existentes siguen funcionando.

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';

const TARGETS = [
  { entity: 'SourceImage', label: 'Fotografías originales', legacy: 'file_url', uri: 'file_uri' },
  { entity: 'VisualVariant', label: 'Renders generados', legacy: 'image_url', uri: 'image_uri' },
  { entity: 'VisualVariant', label: 'Máscaras de variante', legacy: 'mask_url', uri: 'mask_uri' },
  { entity: 'VisualSession', label: 'Máscaras de sesión', legacy: 'mask_file_url', uri: 'mask_file_uri' },
  { entity: 'ProgressPhoto', label: 'Fotografías de seguimiento', legacy: 'file_url', uri: 'file_uri' },
  { entity: 'VisualProject', label: 'Portadas de proyecto', legacy: 'cover_image_url', uri: 'cover_image_uri' },
  { entity: 'VisualProject', label: 'Renders aprobados', legacy: 'approved_variant_url', uri: 'approved_variant_uri' },
];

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
    const dryRun = body?.dry_run !== false;
    const limit = Math.min(Math.max(Number(body?.limit) || 20, 1), 50);

    const sr = base44.asServiceRole;
    const handles = {
      SourceImage: sr.entities.SourceImage,
      VisualVariant: sr.entities.VisualVariant,
      VisualSession: sr.entities.VisualSession,
      ProgressPhoto: sr.entities.ProgressPhoto,
      VisualProject: sr.entities.VisualProject,
    };

    const results = [];

    for (const target of TARGETS) {
      const rows = await handles[target.entity]
        .filter({}, '-created_date', 200)
        .catch(() => []);
      const pending = (rows || []).filter((r) => r[target.legacy] && !r[target.uri]);

      const entry = {
        entity: target.entity,
        label: target.label,
        pendientes: pending.length,
        migrados: 0,
        fallidos: 0,
        ejemplos: pending.slice(0, 5).map((r) => ({ id: r.id, origen: r[target.legacy] })),
      };

      if (!dryRun && pending.length) {
        for (const row of pending.slice(0, limit)) {
          try {
            const resp = await fetch(row[target.legacy], { signal: AbortSignal.timeout(60000) });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const buf = await resp.arrayBuffer();
            const type = resp.headers.get('content-type') || 'image/jpeg';
            const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg';
            const up = await sr.integrations.Core.UploadPrivateFile({
              file: new File([buf], `${target.entity}-${row.id}.${ext}`, { type }),
            });
            const uri = up?.file_uri || up?.data?.file_uri || '';
            if (!uri) throw new Error('Sin file_uri');
            await handles[target.entity].update(row.id, { [target.uri]: uri });
            entry.migrados += 1;
          } catch (_) {
            entry.fallidos += 1;
          }
        }
      }

      results.push(entry);
    }

    return Response.json({
      dry_run: dryRun,
      limit,
      targets: results,
      aviso: 'La migración solo agrega la referencia privada. No borra archivos, no borra campos públicos y no cambia rutas: las referencias anteriores siguen funcionando.',
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
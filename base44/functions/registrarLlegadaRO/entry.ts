import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// "YA LLEGUÉ" del Responsable de Obra (RO) en campo. Registra la llegada a un
// proyecto (fecha/hora + ubicación si está disponible, sin bloquear si no hay
// GPS) y NOTIFICA al admin. Es INDEPENDIENTE del "llegué" del técnico.
// SOLO admin o arquitecto (accessInfo). Aditivo; reusa AdminNotification y OpProject.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id, lat, lng } = body || {};
    if (!project_id) return Response.json({ error: 'Falta project_id' }, { status: 400 });

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Debes iniciar sesión' }, { status: 401 });

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    const work_label = project?.title || project?.client_name || 'Proyecto';

    // Anti-duplicado: si ya hay un reporte en_curso de este RO para el proyecto, devolverlo.
    const existing = await sr.entities.ReporteVisita.filter({ project_id, ro_user_id: user.id, status: 'en_curso' }).catch(() => []);
    if (existing && existing.length) {
      return Response.json({ ok: true, report_id: existing[0].id, arrival_at: existing[0].arrival_at, existed: true });
    }

    const arrival_at = new Date().toISOString();
    const report = await sr.entities.ReporteVisita.create({
      project_id,
      work_label,
      ro_user_id: user.id,
      ro_name: user.full_name || acc.name || '',
      arrival_at,
      arrival_lat: typeof lat === 'number' ? lat : null,
      arrival_lng: typeof lng === 'number' ? lng : null,
      concepts: [],
      status: 'en_curso',
    });

    // Notificar al admin.
    await sr.entities.AdminNotification.create({
      title: 'Responsable de obra llegó',
      message: `${user.full_name || 'El responsable de obra'} llegó a ${work_label}.`,
      type: 'alert',
      client_name: project?.client_name || '',
    }).catch(() => {});

    return Response.json({ ok: true, report_id: report.id, arrival_at });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
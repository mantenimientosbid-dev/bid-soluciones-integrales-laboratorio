import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const todayStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' });
function nivelFromPuntos(p) {
  if (p >= 100) return 'Diamante';
  if (p >= 50) return 'Platino';
  if (p >= 25) return 'Oro';
  if (p >= 10) return 'Plata';
  return 'Bronce';
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { project_id } = await req.json();
    if (!project_id) return Response.json({ error: 'project_id requerido' }, { status: 400 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length) return Response.json({ error: 'No autorizado' }, { status: 403 });
    const tech = techs[0];
    const today = todayStr();

    // Validar pertenencia del proyecto (Personal o responsable de alguna etapa del proyecto)
    let owns = false;
    const assigns = await base44.asServiceRole.entities.OpAssignment.filter({ technician_id: tech.id, project_id }, '-date', 50);
    if ((assigns || []).length > 0) owns = true;
    if (!owns) {
      const direct = await base44.asServiceRole.entities.OpStage.filter({ responsible_technician_id: tech.id, project_id }, 'order_index', 50);
      if ((direct || []).length > 0) owns = true;
    }
    if (!owns) return Response.json({ error: 'Sin permiso sobre este proyecto' }, { status: 403 });

    // Bono configurable
    let bono = 50;
    try {
      const settings = await base44.asServiceRole.entities.OpSettings.list(null, 1);
      if (settings && settings.length && settings[0].bono_adelantar != null) bono = Number(settings[0].bono_adelantar);
    } catch (_) {}

    // Etapas del proyecto ordenadas
    const stages = await base44.asServiceRole.entities.OpStage.filter({ project_id }, 'order_index', 300);
    const sorted = (stages || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0));

    // Etapas activas hoy
    const todayStages = sorted.filter(s => {
      const start = s.start_date || '';
      const end = s.end_date || start;
      return start && start <= today && today <= end;
    });
    const allDone = todayStages.length > 0 && todayStages.every(s => s.status === 'finalizado');
    if (!allDone) return Response.json({ error: 'Aún tienes actividades de hoy pendientes en este proyecto' }, { status: 400 });

    // Siguiente etapa no finalizada después de las de hoy
    const maxIdx = Math.max(...todayStages.map(s => s.order_index || 0));
    const next = sorted.find(s => (s.order_index || 0) > maxIdx && s.status !== 'finalizado');
    if (!next) return Response.json({ error: 'No hay más etapas para adelantar en este proyecto' }, { status: 400 });

    // Marcar adelantada + hecha (misma entidad de Operaciones → Etapas)
    await base44.asServiceRole.entities.OpStage.update(next.id, {
      status: 'finalizado',
      progress: 100,
      adelantada: true,
      completed_at: new Date().toISOString(),
    });

    // Premio: +2 puntos (doble) + bono extra
    const pts = 2;
    const newPoints = (tech.puntos_productividad || 0) + pts;
    const newAdelantadas = (tech.actividades_adelantadas || 0) + 1;
    // Atómico ($inc) para no perder puntos ante concurrencia
    await base44.asServiceRole.entities.Technician.updateMany(
      { id: tech.id },
      { $inc: { puntos_productividad: pts, actividades_completadas: 1, actividades_adelantadas: 1 } }
    );

    let project = null;
    try { project = await base44.asServiceRole.entities.OpProject.get(project_id); } catch (_) {}

    // Registrar bono en ledger (BonoProductividad)
    await base44.asServiceRole.entities.BonoProductividad.create({
      technician_id: tech.id,
      technician_name: tech.name,
      stage_id: next.id,
      stage_name: next.name,
      project_id,
      project_title: project?.title || '',
      amount: bono,
      points: pts,
      date: today,
      adelantada: true,
    });

    return Response.json({
      success: true,
      stage: { id: next.id, name: next.name, project_title: project?.title || '' },
      points_awarded: pts,
      bonus_amount: bono,
      new_points: newPoints,
      new_level: nivelFromPuntos(newPoints),
      adelantadas: newAdelantadas,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
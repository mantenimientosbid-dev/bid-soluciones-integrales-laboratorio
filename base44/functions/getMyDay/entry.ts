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

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length) return Response.json({ activities: [], today: todayStr(), advance: {}, bono_adelantar: 50, points: 0, level: 'Bronce', actividades_adelantadas: 0 });
    const tech = techs[0];
    const today = todayStr();

    // Bono configurable (OpSettings)
    let bono_adelantar = 50;
    try {
      const settings = await base44.asServiceRole.entities.OpSettings.list(null, 1);
      if (settings && settings.length && settings[0].bono_adelantar != null) bono_adelantar = Number(settings[0].bono_adelantar);
    } catch (_) {}

    // Proyectos asignados al técnico vía Personal (OpAssignment)
    const assigns = await base44.asServiceRole.entities.OpAssignment.filter({ technician_id: tech.id }, '-date', 200);
    const projectIds = new Set((assigns || []).map(a => a.project_id).filter(Boolean));

    // Etapas donde el técnico es responsable directo (añade su proyecto)
    const direct = await base44.asServiceRole.entities.OpStage.filter({ responsible_technician_id: tech.id }, 'order_index', 200);
    for (const s of (direct || [])) { if (s.project_id) projectIds.add(s.project_id); }

    const projects = {};
    for (const pid of projectIds) {
      try { projects[pid] = await base44.asServiceRole.entities.OpProject.get(pid); } catch (_) {}
    }

    const activities = [];
    const advance = {};
    const upcoming_stages = [];
    for (const pid of projectIds) {
      const stages = await base44.asServiceRole.entities.OpStage.filter({ project_id: pid }, 'order_index', 200);
      const sorted = (stages || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
      // Estado de la orden ligada (gate de "Hecha": solo si el servicio está en proceso).
      let order_status = "";
      if (projects[pid]?.order_id) {
        try {
          const linkedOrder = await base44.asServiceRole.entities.ServiceOrder.get(projects[pid].order_id);
          order_status = linkedOrder?.status || "";
        } catch (_) { order_status = ""; }
      }
      const todayStages = [];
      for (const s of sorted) {
        const start = s.start_date || '';
        const end = s.end_date || start;
        if (!start) continue;
        if (start <= today && today <= end) {
          todayStages.push(s);
          activities.push({
            id: s.id, name: s.name, project_id: pid,
            project_title: projects[pid]?.title || '', client_name: projects[pid]?.client_name || '',
            status: s.status, progress: s.progress || 0, hours_estimated: s.hours_estimated,
            priority: s.priority, order_index: s.order_index, adelantada: !!s.adelantada,
            order_status,
            shift: ((assigns || []).find(a => a.stage_id === s.id)?.shift) || "",
            start_date: s.start_date, end_date: s.end_date,
          });
        }
      }
      // Próximas etapas (futuras) del técnico — respeta fechas del cronograma
      for (const s of sorted) {
        if (s.start_date && s.start_date > today && s.responsible_technician_id === tech.id && s.status !== 'finalizado') {
          const stageAssign = (assigns || []).find(a => a.stage_id === s.id);
          upcoming_stages.push({
            id: s.id, name: s.name, project_id: pid,
            project_title: projects[pid]?.title || '', client_name: projects[pid]?.client_name || '',
            start_date: s.start_date, end_date: s.end_date,
            shift: stageAssign?.shift || "",
            hours_estimated: s.hours_estimated,
          });
        }
      }

      const allDone = todayStages.length > 0 && todayStages.every(s => s.status === 'finalizado');
      let nextStage = null;
      if (allDone) {
        const maxIdx = Math.max(...todayStages.map(s => s.order_index || 0));
        const next = sorted.find(s => (s.order_index || 0) > maxIdx && s.status !== 'finalizado');
        if (next) {
          nextStage = { id: next.id, name: next.name, order_index: next.order_index, start_date: next.start_date, end_date: next.end_date, hours_estimated: next.hours_estimated };
        }
      }
      advance[pid] = {
        project_title: projects[pid]?.title || '',
        client_name: projects[pid]?.client_name || '',
        all_done_today: allDone,
        next_stage: nextStage,
      };
    }

    activities.sort((a, b) =>
      (a.project_title || '').localeCompare(b.project_title || '') ||
      (a.order_index || 0) - (b.order_index || 0)
    );
    upcoming_stages.sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''));

    return Response.json({
      activities, today, advance, bono_adelantar, upcoming_stages,
      points: tech.puntos_productividad || 0,
      level: nivelFromPuntos(tech.puntos_productividad || 0),
      actividades_adelantadas: tech.actividades_adelantadas || 0,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
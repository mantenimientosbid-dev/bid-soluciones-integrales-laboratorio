import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { stage_id, status } = await req.json();
    if (!stage_id) return Response.json({ error: 'stage_id requerido' }, { status: 400 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length) return Response.json({ error: 'No autorizado' }, { status: 403 });
    const tech = techs[0];

    const stage = await base44.asServiceRole.entities.OpStage.get(stage_id);
    if (!stage) return Response.json({ error: 'Etapa no encontrada' }, { status: 404 });

    // Validar pertenencia: responsable directo o proyecto asignado en Personal
    let owns = stage.responsible_technician_id === tech.id;
    if (!owns && stage.project_id) {
      const assigns = await base44.asServiceRole.entities.OpAssignment.filter(
        { technician_id: tech.id, project_id: stage.project_id }, '-date', 50
      );
      owns = (assigns || []).length > 0;
    }
    if (!owns) return Response.json({ error: 'Sin permiso sobre esta etapa' }, { status: 403 });

    // Gate: "Hecha" solo si el servicio ya inició (orden ligada en_proceso = "En servicio").
    // Marcar "Hecha" SOLO actualiza esta etapa; NUNCA finaliza la orden/proyecto completo
    // (la orden se finaliza por el flujo de evidencia, no desde aquí).
    if (status === 'hecha' && stage.project_id) {
      try {
        const proj = await base44.asServiceRole.entities.OpProject.get(stage.project_id);
        if (proj?.order_id) {
          const linkedOrder = await base44.asServiceRole.entities.ServiceOrder.get(proj.order_id);
          const orderStatus = linkedOrder?.status || "";
          if (orderStatus && orderStatus !== 'en_proceso') {
            return Response.json({ error: 'Inicia el servicio (Llegué) antes de marcar etapas como hechas.' }, { status: 400 });
          }
        }
      } catch (_) { /* si no se resuelve la orden, no bloqueamos (proyecto sin orden) */ }
    }

    const wasFinalizado = stage.status === 'finalizado';

    // Mapear estado técnico -> estado OpStage (misma entidad de Operaciones → Etapas)
    const update = {};
    if (status === 'pendiente') {
      update.status = 'programado';
      update.progress = 0;
    } else if (status === 'en_progreso') {
      update.status = 'en_tiempo';
      update.progress = Math.max(stage.progress || 0, 10);
    } else if (status === 'hecha') {
      update.status = 'finalizado';
      update.progress = 100;
      update.completed_at = new Date().toISOString();
      // Comparar fecha real vs fecha planeada del cronograma firmado
      if (stage.end_date) {
        const todayDate = new Date().toISOString().slice(0, 10);
        const diff = Math.round((new Date(todayDate + "T00:00:00") - new Date(stage.end_date + "T00:00:00")) / (1000 * 60 * 60 * 24));
        update.real_vs_planned_days = diff; // positivo = retraso, negativo = adelanto
      }
    } else {
      return Response.json({ error: 'status inválido' }, { status: 400 });
    }

    await base44.asServiceRole.entities.OpStage.update(stage_id, update);

    // Premio puntos: +1 por actividad completada a tiempo (solo la primera vez que se marca hecha)
    let points_awarded = 0;
    if (status === 'hecha' && !wasFinalizado) {
      points_awarded = 1;
      // Atómico ($inc) para no perder puntos si dos marcas coinciden
      await base44.asServiceRole.entities.Technician.updateMany(
        { id: tech.id },
        { $inc: { puntos_productividad: 1, actividades_completadas: 1 } }
      );
    }

    return Response.json({ success: true, stage_id, status, update, points_awarded });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
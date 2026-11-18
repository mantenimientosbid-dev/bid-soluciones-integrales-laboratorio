import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { ensureRealOrderForSynthetic } from '../../shared/techOrderAccess.js';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { order_id, action, lat, lng } = await req.json();
  if (!order_id || !action) return Response.json({ error: 'order_id y action son requeridos' }, { status: 400 });

  const sr = base44.asServiceRole;
  let realOrderId = order_id;

  // Soporte para ids sintéticos proj:<project_id> (proyectos huérfanos sin orden
  // real): crear la ServiceOrder perezosamente al primer acción del bider y
  // reconectar el proyecto. Así el flujo completo funciona sin importar si la
  // orden real existía o no.
  if (String(order_id).startsWith("proj:")) {
    const techs = await sr.entities.Technician.filter({ user_id: user.id }).catch(() => []);
    const myTech = Array.isArray(techs) ? techs[0] : techs;
    if (!myTech) return Response.json({ error: 'No tienes perfil de técnico' }, { status: 403 });
    try {
      const r = await ensureRealOrderForSynthetic(sr, order_id, myTech);
      realOrderId = r.order_id;
    } catch (e) {
      return Response.json({ error: e.message || 'No se pudo preparar el trabajo' }, { status: 500 });
    }
  }

  // Autorización: solo el técnico asignado a la orden o un admin pueden mutar
  // sus tiempos/estado. Evita que cualquier usuario autenticado falsee
  // transiciones de estado en órdenes ajenas.
  const order = await sr.entities.ServiceOrder.get(realOrderId).catch(() => null);
  if (!order) return Response.json({ error: 'Orden no encontrada' }, { status: 404 });
  const isAdmin = user.role === 'admin' || String(user.email || '').trim().toLowerCase() === 'mantenimientosbid@gmail.com';
  if (!isAdmin) {
    const techs = await base44.asServiceRole.entities.Technician.filter({ user_id: user.id }).catch(() => []);
    const myTech = Array.isArray(techs) ? techs[0] : techs;
    if (!myTech || myTech.id !== order.technician_id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  const now = new Date().toISOString();
  let updateData = {};

  if (action === 'travel_start') {
    updateData = {
      status: 'tecnico_en_camino',
      travel_start_time: now,
      technician_lat_start: lat || null,
      technician_lng_start: lng || null,
    };
  } else if (action === 'work_start') {
    // Calculate travel duration
    let travel_duration_minutes = null;
    if (order.travel_start_time) {
      const diff = new Date(now) - new Date(order.travel_start_time);
      travel_duration_minutes = Math.round(diff / 60000);
    }
    updateData = {
      status: 'en_proceso',
      actual_start_time: now,
      travel_duration_minutes,
    };
  } else if (action === 'work_end') {
    let work_duration_minutes = null;
    if (order.actual_start_time) {
      const diff = new Date(now) - new Date(order.actual_start_time);
      work_duration_minutes = Math.round(diff / 60000);
    }
    updateData = {
      status: 'completado',
      actual_end_time: now,
      work_duration_minutes,
    };
  }

  await sr.entities.ServiceOrder.update(realOrderId, updateData);
  return Response.json({ success: true, data: updateData, real_order_id: realOrderId });
});
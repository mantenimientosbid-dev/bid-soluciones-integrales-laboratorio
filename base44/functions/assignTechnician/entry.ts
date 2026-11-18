import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

// Estimated service duration in hours (fallback if not set)
const DEFAULT_DURATION_HOURS = 2;

function parseDateTime(dateStr, timeStr) {
  if (!dateStr) return null;
  const time = timeStr || "09:00";
  return new Date(`${dateStr}T${time}:00`);
}

function hasTimeConflict(existingOrder, candidateStart, candidateDuration) {
  if (!existingOrder.service_date) return false;
  if (!["solicitado", "confirmado", "tecnico_en_camino", "en_proceso"].includes(existingOrder.status)) return false;

  const existingStart = parseDateTime(existingOrder.service_date, existingOrder.service_time);
  if (!existingStart) return false;

  const existingDurationHours = existingOrder.total_tokens
    ? (existingOrder.total_tokens * 0.5) // 1 token = 30 min
    : DEFAULT_DURATION_HOURS;

  const existingEnd = new Date(existingStart.getTime() + existingDurationHours * 60 * 60 * 1000);
  const candidateEnd = new Date(candidateStart.getTime() + candidateDuration * 60 * 60 * 1000);

  // Buffer: 30 min between jobs
  const BUFFER_MS = 30 * 60 * 1000;

  return candidateStart < new Date(existingEnd.getTime() + BUFFER_MS) &&
         candidateEnd > new Date(existingStart.getTime() - BUFFER_MS);
}

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);

  const body = await req.json();
  const order = body.data || body.order;

  if (!order?.id) {
    return Response.json({ error: 'No order data' }, { status: 400 });
  }

  // Already assigned
  if (order.technician_id) {
    return Response.json({ message: 'Already assigned' });
  }

  const isUrgent = !order.service_date ||
    order.service_date === new Date().toISOString().split("T")[0];

  // Fetch all active technicians
  const allTechnicians = await base44.asServiceRole.entities.Technician.filter({ active: true });

  // For urgent: only "disponible"; for scheduled: allow any non-blocked technician
  const candidates = isUrgent
    ? allTechnicians.filter(t => t.status === 'disponible')
    : allTechnicians.filter(t => t.status !== 'no_disponible');

  if (candidates.length === 0) {
    return Response.json({ message: 'No available technicians', assigned: false });
  }

  // Fetch all future/active orders to check conflicts
  const allOrders = await base44.asServiceRole.entities.ServiceOrder.list('-service_date', 500);

  const candidateStart = parseDateTime(order.service_date, order.service_time) || new Date();
  const candidateDuration = order.total_tokens
    ? (order.total_tokens * 0.5)
    : DEFAULT_DURATION_HOURS;

  // Zone matching priority
  const orderCity = (order.city || '').toLowerCase().trim();
  const orderAddress = (order.service_address || '').toLowerCase();

  const scoreTechnician = (t) => {
    let score = 0;

    // Zone score
    const techCity = (t.city || '').toLowerCase().trim();
    const techZone = (t.work_zone || '').toLowerCase();
    if (orderCity && techCity === orderCity) score += 100;
    else if (orderCity && techZone.includes(orderCity)) score += 60;
    else if (techCity && orderAddress.includes(techCity)) score += 40;

    // Rating score (0-50 points)
    score += (t.average_rating || 0) * 10;

    // Workload score: prefer less busy technicians
    const techOrders = allOrders.filter(o =>
      o.technician_id === t.id &&
      ["solicitado","confirmado","tecnico_en_camino","en_proceso"].includes(o.status)
    );
    score -= techOrders.length * 5;

    // Disponible bonus for urgent
    if (isUrgent && t.status === 'disponible') score += 30;

    return score;
  };

  // Filter out technicians with time conflicts
  const available = candidates.filter(t => {
    const techOrders = allOrders.filter(o =>
      o.technician_id === t.id && o.id !== order.id
    );
    return !techOrders.some(o => hasTimeConflict(o, candidateStart, candidateDuration));
  });

  if (available.length === 0) {
    // Notify admin: no technician available without conflict
    await base44.asServiceRole.entities.AdminNotification.create({
      title: '⚠️ Sin técnico disponible',
      message: `La orden ${order.id} (${order.service_address}) no pudo asignarse automáticamente. Todos los técnicos tienen conflicto de horario.`,
      type: 'alert',
      order_id: order.id,
      client_name: order.client_name || order.client_email,
    });
    return Response.json({ message: 'No technician without conflict', assigned: false });
  }

  // Pick best scored technician
  const best = available.sort((a, b) => scoreTechnician(b) - scoreTechnician(a))[0];

  // Assign
  await base44.asServiceRole.entities.ServiceOrder.update(order.id, {
    technician_id: best.id,
    technician_name: best.name,
    status: 'confirmado',
  });

  // If urgent, mark technician as en_servicio
  if (isUrgent) {
    await base44.asServiceRole.entities.Technician.update(best.id, {
      status: 'en_servicio',
    });
  }

  // Notify admin
  await base44.asServiceRole.entities.AdminNotification.create({
    title: '✅ Técnico asignado automáticamente',
    message: `${best.name} asignado a la orden de ${order.client_name || order.client_email} (${order.service_address}) el ${order.service_date || 'hoy'}${order.service_time ? ' a las ' + order.service_time : ''}.`,
    type: 'new_order',
    order_id: order.id,
    client_name: order.client_name || order.client_email,
    amount: order.total_price,
  });

  return Response.json({
    message: 'Technician assigned',
    technician_id: best.id,
    technician_name: best.name,
    is_urgent: isUrgent,
    zone_match: (best.city || '').toLowerCase() === orderCity,
  });
});
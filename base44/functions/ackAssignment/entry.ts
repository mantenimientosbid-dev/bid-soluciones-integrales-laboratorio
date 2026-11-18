import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';

// Acuse de recibo del bider sobre un trabajo asignado.
// action: "seen" (abrió/vio el trabajo) | "confirm" (confirmó que verá el trabajo).
// SOLO el bider asignado puede acusar. Idempotente: no sobreescribe si ya existe.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { order_id, action } = body || {};
    if (!order_id || !['seen', 'confirm'].includes(action)) {
      return Response.json({ error: 'order_id y action (seen|confirm) requeridos' }, { status: 400 });
    }

    // Resolver el Technician del usuario (mismo email).
    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email }).catch(() => []);
    const tech = techs?.[0];
    if (!tech) return Response.json({ error: 'No hay perfil de bider para este usuario' }, { status: 403 });

    const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id).catch(() => null);
    if (!order) return Response.json({ error: 'Orden no encontrada' }, { status: 404 });

    // Fail-closed: solo el bider asignado puede acusar su trabajo.
    if (!order.technician_id || order.technician_id !== tech.id) {
      return Response.json({ error: 'Este trabajo no está asignado a tu perfil' }, { status: 403 });
    }

    const now = new Date().toISOString();
    const update = {};
    if (action === 'seen' && !order.assignment_seen_at) {
      update.assignment_seen_at = now;
    }
    if (action === 'confirm' && !order.assignment_confirmed_at) {
      update.assignment_confirmed_at = now;
      // Si confirmó, también marcamos visto si no estaba.
      if (!order.assignment_seen_at) update.assignment_seen_at = now;
    }

    if (Object.keys(update).length === 0) {
      return Response.json({ ok: true, already: true, action });
    }

    await base44.asServiceRole.entities.ServiceOrder.update(order_id, update);
    return Response.json({ ok: true, action, at: now });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';

// Solicitar membresía (cliente). Registra la solicitud como PENDIENTE y notifica
// al admin para darle seguimiento. NO cobra en línea (Stripe se conecta después).
// Reusa User (auth.me) y AdminNotification. El cliente solo crea lo suyo.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;

    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Debes iniciar sesión' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { plan_id } = body || {};
    if (!plan_id) return Response.json({ error: 'Falta plan_id' }, { status: 400 });

    const plan = await sr.entities.MembresiaPlan.get(plan_id).catch(() => null);
    if (!plan) return Response.json({ error: 'Plan no encontrado' }, { status: 404 });
    if (plan.active === false) return Response.json({ error: 'Este plan no está disponible' }, { status: 400 });

    // Anti-duplicado: si ya tiene una membresía activa o pendiente, no crear otra.
    const existing = await sr.entities.MembresiaCliente.filter({ user_id: user.id }).catch(() => []);
    const vigente = (existing || []).find((m) => m.status === 'activa' || m.status === 'pendiente');
    if (vigente) {
      return Response.json({ error: `Ya tienes una membresía ${vigente.status}`, membresia_id: vigente.id }, { status: 409 });
    }

    const mem = await sr.entities.MembresiaCliente.create({
      user_id: user.id,
      client_name: user.full_name || '',
      client_email: user.email || '',
      plan_id: plan.id,
      plan_name: plan.name,
      price: Number(plan.price) || 0,
      periodicity: plan.periodicity,
      benefits: plan.benefits || [],
      status: 'pendiente',
      requested_at: new Date().toISOString(),
    });

    // Notificar al admin para seguimiento manual (mientras no hay cobro automático).
    await sr.entities.AdminNotification.create({
      title: 'Solicitud de membresía',
      message: `${user.full_name || user.email} solicita el plan "${plan.name}" (${plan.periodicity}).`,
      type: 'alert',
      client_name: user.full_name || user.email,
    }).catch(() => {});

    return Response.json({ ok: true, membresia_id: mem.id, status: 'pendiente' });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
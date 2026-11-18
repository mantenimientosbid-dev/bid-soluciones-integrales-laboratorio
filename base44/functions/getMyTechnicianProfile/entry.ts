import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // El admin tiene prioridad: no se le trata como técnico
    if (user.role === 'admin') {
      return Response.json({ is_technician: false, is_admin: true });
    }

    // Buscar Technician por email (lectura service-role: Technician es admin-only)
    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    const tech = techs && techs[0];

    if (!tech) {
      return Response.json({ is_technician: false });
    }

    // Ligar la cuenta: backfill del user_id si aún no estaba guardado
    if (!tech.user_id && user.id) {
      try {
        await base44.asServiceRole.entities.Technician.update(tech.id, { user_id: user.id });
      } catch (_) { /* no bloquea el flujo */ }
    }

    const active = tech.active !== false;
    return Response.json({
      is_technician: true,
      active,
      technician_id: tech.id,
      name: tech.name,
      status: tech.status,
      accepting_orders: tech.accepting_orders !== false
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
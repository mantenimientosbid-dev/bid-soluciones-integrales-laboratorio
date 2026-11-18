import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { accepting_orders } = await req.json();
    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length) return Response.json({ error: 'Técnico no encontrado' }, { status: 404 });

    const status = accepting_orders ? 'disponible' : 'no_disponible';
    await base44.asServiceRole.entities.Technician.update(techs[0].id, { accepting_orders, status });
    return Response.json({ success: true, accepting_orders, status });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
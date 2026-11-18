import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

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

    const techs = await base44.asServiceRole.entities.Technician.list('-puntos_productividad', 200);
    const ranking = (techs || []).map((t, i) => ({
      position: i + 1,
      technician_id: t.id,
      name: t.name,
      photo_url: t.photo_url || '',
      points: t.puntos_productividad || 0,
      level: nivelFromPuntos(t.puntos_productividad || 0),
      adelantadas: t.actividades_adelantadas || 0,
      completadas: t.actividades_completadas || 0,
    }));

    let my_id = null;
    const me = (techs || []).find(t => t.email === user.email);
    if (me) my_id = me.id;

    return Response.json({ ranking, my_technician_id: my_id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
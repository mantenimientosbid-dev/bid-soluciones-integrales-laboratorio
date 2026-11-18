import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { technician_id, lat, lng } = await req.json();
  if (!technician_id) return Response.json({ error: 'technician_id es requerido' }, { status: 400 });

  // Autorización: solo el propio técnico (o un admin) puede actualizar su GPS.
  // Evita que cualquier usuario autenticado sobreescriba la ubicación de otro técnico.
  const isAdmin = user.role === 'admin' || String(user.email || '').trim().toLowerCase() === 'mantenimientosbid@gmail.com';
  if (!isAdmin) {
    const techs = await base44.asServiceRole.entities.Technician.filter({ user_id: user.id }).catch(() => []);
    const myTech = Array.isArray(techs) ? techs[0] : techs;
    if (!myTech || myTech.id !== technician_id) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  await base44.asServiceRole.entities.Technician.update(technician_id, {
    lat,
    lng,
    location_updated_at: new Date().toISOString(),
  });

  return Response.json({ success: true });
});
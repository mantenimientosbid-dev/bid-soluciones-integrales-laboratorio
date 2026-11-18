import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { desmarcarEnviada } from '../../shared/cotizacionEnvio.js';

// Inverso de marcarCotizacionEnviada: regresa una cotización a BORRADOR (si se
// compartió por error) y devuelve el lead de "cotizados" a "leads". Botón de
// seguridad visible para admin/arquitecto en la cotización compartida.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { cotizacion_id } = body || {};
    if (!cotizacion_id) return Response.json({ error: 'cotizacion_id requerido' }, { status: 400 });

    const cot = await base44.asServiceRole.entities.Cotizacion.get(cotizacion_id);
    if (!cot) return Response.json({ error: 'Cotización no encontrada' }, { status: 404 });

    const res = await desmarcarEnviada(base44.asServiceRole, cot);
    return Response.json({ ok: true, revertida: res.revertida, folio: cot.folio, status: res.revertida ? 'borrador' : cot.status });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
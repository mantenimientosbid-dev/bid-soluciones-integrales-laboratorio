import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { marcarEnviada } from '../../shared/cotizacionEnvio.js';
import { registrarAprendizajeDesdeCotizacion } from '../../shared/bidaiAprendizaje.js';

// Marca una cotización como ENVIADA al cliente (canal WhatsApp / link / manual).
// Flip borrador -> activa y avanza el lead a "cotizados" si corresponde.
// No envía correo (eso lo hace enviarCotizacionEmail, que llama a marcarEnviada
// internamente). Reusa el helper compartido — no duplica la lógica.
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

    const res = await marcarEnviada(base44.asServiceRole, cot);
    // APRENDIZAJE BIDAI: registrar la cotización en la base de conocimiento al
    // compartir por WhatsApp (dedup por cotizacion_id). No bloquea el envío.
    try { await registrarAprendizajeDesdeCotizacion(base44.asServiceRole, cot); } catch (_) {}
    return Response.json({ ok: true, enviada: res.enviada, folio: cot.folio, status: res.enviada ? 'activa' : cot.status });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
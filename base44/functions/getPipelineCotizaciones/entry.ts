import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Lista las cotizaciones para el Pipeline (admin y arquitecto). Service-role
// salta el RLS admin-only de Cotizacion; el acceso se valida con accessInfo.
// Devuelve solo los campos que el Pipeline necesita para etiquetas de borrador,
// conteo y cotización vigente. Ordenado por -created_date.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const list = await sr.entities.Cotizacion.list('-created_date', 500).catch(() => []);
    const data = (list || []).map(c => ({
      id: c.id,
      folio: c.folio || '',
      lead_id: c.lead_id || '',
      client_name: c.client_name || '',
      client_email: c.client_email || '',
      client_phone: c.client_phone || '',
      service_type: c.service_type || '',
      quote_date: c.quote_date || '',
      subtotal: c.subtotal || 0,
      include_iva: !!c.include_iva,
      format_type: c.format_type || 'cotizacion',
      status: c.status || 'activa',
      token: c.token || '',
      reemplazada_por_folio: c.reemplazada_por_folio || '',
      voz_transcripcion: c.voz_transcripcion || '',
      voz_conceptos: Array.isArray(c.voz_conceptos) ? c.voz_conceptos : [],
      voz_mano_obra: c.voz_mano_obra || 0,
      voz_horas_estimadas: c.voz_horas_estimadas || 0,
      created_date: c.created_date || '',
    }));
    return Response.json(data);
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
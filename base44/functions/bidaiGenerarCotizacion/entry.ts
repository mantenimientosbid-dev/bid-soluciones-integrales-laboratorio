import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { crearCotizacionBorrador } from '../../shared/cotizacionBuild.js';

// BIDAI -> Generar cotización. Crea un BORRADOR de Cotizacion a partir de la
// PROPUESTA editada (etapas, materiales, costos) reusando el mismo mecanismo de
// cotización (crearCotizacionBorrador = folio + buildHTML + entidad). SOLO admin
// o arquitecto. Vincula la cotización al reporte de visita. NO la envía.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const {
      report_id, client_name, client_phone, client_email, service_type,
      description, ai_intro, stages, materials, subtotal, include_iva, lead_id,
      format_type,
    } = body || {};
    if (!report_id) return Response.json({ error: 'Falta report_id' }, { status: 400 });
    if (!client_name) return Response.json({ error: 'Falta client_name' }, { status: 400 });

    const { cot, folio, token, html, file_name } = await crearCotizacionBorrador(sr, {
      client_name, client_phone, client_email, service_type,
      description, ai_intro, stages, materialsWithCosts: materials,
      subtotal, include_iva, transcription: '', hours: 0, lead_id,
      format_type: format_type || "cotizacion",
      status: 'borrador',
    });

    // Vincular la cotización al reporte de visita.
    await sr.entities.BidaiReporte.update(report_id, { cotizacion_id: cot.id }).catch(() => {});

    // Propagar cotizacion_id al BidaiKnowledge (vía report_id)
    try {
      const knowList = await sr.entities.BidaiKnowledge.filter({ report_id }, '-created_date', 5);
      if (knowList && knowList.length) {
        await sr.entities.BidaiKnowledge.update(knowList[0].id, { cotizacion_id: cot.id });
      }
    } catch (_) {}

    return Response.json({ ok: true, cotizacion_id: cot.id, folio, token, html, file_name });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
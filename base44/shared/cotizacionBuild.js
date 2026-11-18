// Helper compartido para crear un BORRADOR de Cotizacion (folio + HTML + entidad)
// reusando la misma plantilla que generateCotizacion (buildHTML). Lo usan
// cotizarPorVoz y bidaiGenerarCotizacion — no duplicar la lógica de folio/HTML.
// El borrador nace con status "borrador" (interno, no enviado). Conserva los
// conceptos/audios grabados (voz_conceptos) para poder reabrir la edición.
import { buildHTML, serviceLabel, slugify } from './cotizacionHTML.js';
import { buildPropuestaComercialHTML, propuestaComercialFileName } from './documentoHTML.js';

export async function crearCotizacionBorrador(sr, opts) {
  const {
    client_name, client_phone, client_email, service_type,
    description, ai_intro, stages, materialsWithCosts,
    subtotal, include_iva, transcription, hours, lead_id,
    format_type = 'cotizacion', conceptos, status = 'borrador', mano_obra = 0,
  } = opts || {};

  const svcType = service_type || 'mantenimiento_general';
  const svcLabelStr = serviceLabel(svcType);
  const today = new Date().toISOString().slice(0, 10);

  // Folio: BID-YYMM-NN (cotizacion) o PROP-YYMM-NN (propuesta).
  const isPropuesta = format_type === 'propuesta';
  const yy = today.slice(2, 4), mm = today.slice(5, 7);
  const prefix = isPropuesta ? `PROP-${yy}${mm}-` : `BID-${yy}${mm}-`;
  const existing = await sr.entities.Cotizacion.list(1000).catch(() => []);
  const n = (existing || []).filter((c) => String(c.folio || '').startsWith(prefix)).length + 1;
  const folio = `${prefix}${String(n).padStart(2, '0')}`;

  const iva = include_iva ? Math.round(Number(subtotal || 0) * 0.16 * 100) / 100 : 0;
  const total = Math.round((Number(subtotal || 0) + iva) * 100) / 100;

  // HTML: propuesta (Design System extenso) o cotizacion (plantilla corta).
  let html, fileName;
  if (isPropuesta) {
    html = buildPropuestaComercialHTML({
      folio, fecha: today, vigenciaDays: 7, clientName: client_name,
      serviceLabel: svcLabelStr, description: description || '',
      resumenEjecutivo: ai_intro || '', stages,
      subtotal: Number(subtotal || 0), includeIva: !!include_iva, iva, total,
      extraNotes: '',
    });
    fileName = propuestaComercialFileName(folio, client_name);
  } else {
    html = buildHTML({
      folio, clientName: client_name, clientPhone: client_phone || '',
      quoteDate: today, serviceType: svcType, aiIntro: ai_intro || '', stages,
      subtotal: Number(subtotal || 0), includeIva: !!include_iva, description: description || '',
      photosBase64: [], extraNotes: '',
    });
    const tipoServicioSlug = svcType === 'otro'
      ? slugify((description || '').trim().split(/\s+/).slice(0, 2).join(' '))
      : slugify(svcLabelStr);
    fileName = `${slugify(client_name || 'cliente')}-${slugify(folio)}-${tipoServicioSlug}.pdf`;
  }
  const token = crypto.randomUUID();

  const cot = await sr.entities.Cotizacion.create({
    folio, lead_id: lead_id || '', client_name, client_email: client_email || '',
    client_phone: client_phone || '', service_type: svcType, service_label: svcLabelStr,
    description: description || '', quote_date: today, vigencia_days: 7,
    subtotal: Number(subtotal || 0), include_iva: !!include_iva, iva, total,
    ai_intro: ai_intro || '', stages, photos: [], extra_notes: '', html, file_name: fileName,
    token, status,
    format_type: isPropuesta ? 'propuesta' : 'cotizacion',
    voz_transcripcion: transcription || '', voz_conceptos: Array.isArray(conceptos) ? conceptos : [],
    voz_materiales: materialsWithCosts || [],
    voz_horas_estimadas: hours || 0,
    voz_mano_obra: Number(mano_obra) || 0,
  });

  return { cot, folio, token, html, file_name: fileName };
}
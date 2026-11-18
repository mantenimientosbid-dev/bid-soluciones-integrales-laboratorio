import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { buildHTML, serviceLabel, slugify } from '../../shared/cotizacionHTML.js';
import { accessInfo } from '../../shared/obraAccess.js';
import { registrarAprendizajeDesdeCotizacion } from '../../shared/bidaiAprendizaje.js';

// Actualiza una cotización existente (texto, fotos, monto) reconstruyendo el HTML.
// No crea un nuevo registro ni reenvía correo: edita la cotización ya generada.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const {
      cotizacion_id,
      ai_intro, description, stages, photos, subtotal, include_iva, extra_notes,
      service_type, client_name, quote_date,
      voz_materiales, voz_horas_estimadas, voz_transcripcion, voz_conceptos, voz_mano_obra, status,
    } = body;

    if (!cotizacion_id) {
      return Response.json({ error: "cotizacion_id requerido" }, { status: 400 });
    }

    const existing = await base44.asServiceRole.entities.Cotizacion.get(cotizacion_id);
    if (!existing) {
      return Response.json({ error: "Cotizacion no encontrada" }, { status: 404 });
    }

    const mergedStages = Array.isArray(stages) && stages.length ? stages : (existing.stages || []);
    const mergedPhotos = Array.isArray(photos) ? photos.map(p => typeof p === "string" ? p : (p?.url || "")) : (existing.photos || []);
    const subtotalNum = Number(subtotal ?? existing.subtotal) || 0;
    const useIva = include_iva === undefined || include_iva === null ? !!existing.include_iva : !!include_iva;
    const ivaAmount = useIva ? subtotalNum * 0.16 : 0;
    const totalAmount = subtotalNum + ivaAmount;

    const svcType = service_type || existing.service_type;
    const clientName = client_name || existing.client_name;
    const quoteDate = quote_date || existing.quote_date;
    const desc = description ?? existing.description;
    const intro = ai_intro ?? existing.ai_intro;
    const notes = extra_notes ?? existing.extra_notes;

    const html = buildHTML({
      folio: existing.folio,
      clientName: clientName,
      clientPhone: existing.client_phone,
      quoteDate: quoteDate,
      serviceType: svcType,
      aiIntro: intro,
      stages: mergedStages,
      subtotal: subtotalNum,
      includeIva: useIva,
      description: desc,
      photosBase64: mergedPhotos,
      extraNotes: notes || "",
    });

    // Reconstruir nombre de archivo con los datos actualizados
    let tipoServicioSlug;
    if (svcType === "otro") {
      tipoServicioSlug = slugify((desc || "").trim().split(/\s+/).slice(0, 2).join(" "));
    } else {
      tipoServicioSlug = slugify(serviceLabel(svcType));
    }
    const fileName = `${slugify(clientName)}-${slugify(existing.folio)}-${tipoServicioSlug}.pdf`;

    await base44.asServiceRole.entities.Cotizacion.update(cotizacion_id, {
      ai_intro: intro,
      description: desc,
      stages: mergedStages,
      photos: mergedPhotos,
      subtotal: subtotalNum,
      include_iva: useIva,
      iva: ivaAmount,
      total: totalAmount,
      extra_notes: notes,
      service_type: svcType,
      client_name: clientName,
      quote_date: quoteDate,
      html,
      file_name: fileName,
      ...(voz_materiales !== undefined ? { voz_materiales } : {}),
      ...(voz_horas_estimadas !== undefined ? { voz_horas_estimadas } : {}),
      ...(voz_transcripcion !== undefined ? { voz_transcripcion } : {}),
      ...(voz_conceptos !== undefined ? { voz_conceptos } : {}),
      ...(voz_mano_obra !== undefined ? { voz_mano_obra } : {}),
      ...(status !== undefined ? { status } : {}),
    });

    // APRENDIZAJE BIDAI: al "Guardar" una cotización BIDAI, registrar/actualizar
    // en la base de conocimiento (dedup por cotizacion_id). No bloquea el guardado.
    try {
      const updated = await base44.asServiceRole.entities.Cotizacion.get(cotizacion_id).catch(() => null);
      if (updated) await registrarAprendizajeDesdeCotizacion(base44.asServiceRole, updated);
    } catch (_) {}

    return Response.json({
      html,
      folio: existing.folio,
      file_name: fileName,
      cotizacion_id: existing.id,
      token: existing.token,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
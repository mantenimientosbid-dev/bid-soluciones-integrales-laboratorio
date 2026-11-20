import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { propuestaHtmlFromCotizacion } from '../../shared/documentoHTML.js';
import { visualQuotePhotos, injectVisualGallery } from '../../shared/visualCotizacionArchivos.js';

// Lectura PÚBLICA de una cotización por TOKEN único e impredecible (UUID por cotización).
// No requiere auth: el token es inadivinable y único; cada link muestra SOLO su cotización.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};

    if (!token || typeof token !== "string") {
      return Response.json({ error: "Enlace inválido" }, { status: 400 });
    }

    let cot = null;
    try {
      const found = await base44.asServiceRole.entities.Cotizacion.filter({ token });
      cot = found?.[0] || null;
    } catch (_) { cot = null; }
    if (!cot) {
      return Response.json({ error: "Cotización no encontrada o enlace expirado" }, { status: 404 });
    }

    // Un borrador es interno (no enviado al cliente): no se puede ver por link público.
    if (cot.status === "borrador") {
      return Response.json({ error: "Esta cotización aún no ha sido enviada" }, { status: 403 });
    }

    // Imágenes de la propuesta visual vinculada (por VisualVariant.cotizacion_id).
    // Se entregan como bytes incrustados para que la vista y el PDF no dependan
    // de ningún enlace temporal ni público.
    const visual = await visualQuotePhotos(base44, cot, { inline: true }).catch(() => ({ photos: [], variant_id: '', inlined: false }));
    const photos = (visual?.photos?.length ? visual.photos : (cot.photos || []));

    return Response.json({
      folio: cot.folio,
      client_name: cot.client_name,
      service_label: cot.service_label || "",
      quote_date: cot.quote_date || "",
      vigencia_days: cot.vigencia_days ?? 7,
      subtotal: cot.subtotal ?? 0,
      include_iva: !!cot.include_iva,
      iva: cot.iva ?? 0,
      total: cot.total ?? 0,
      ai_intro: cot.ai_intro || "",
      stages: cot.stages || [],
      photos,
      visual_variant_id: visual?.variant_id || "",
      visual_images_inlined: !!visual?.inlined,
      extra_notes: cot.extra_notes || "",
      html: (() => {
        const base = cot.format_type === "propuesta" ? propuestaHtmlFromCotizacion({ ...cot, photos }) : (cot.html || "");
        return visual?.photos?.length ? injectVisualGallery(base, photos) : base;
      })(),
      file_name: cot.file_name || "",
      status: cot.status || "activa",
      accepted_at: cot.accepted_at || "",
      accepted_by: cot.accepted_by || "",
      accepted_signature_url: cot.accepted_signature_url || "",
      anticipo_amount: cot.anticipo_amount ?? 0,
      anticipo_status: cot.anticipo_status || "",
      client_email: cot.client_email || "",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar la cotización" }, { status: 500 });
  }
});
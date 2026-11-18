import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { buildHTML, buildEmailHTML, serviceLabel, slugify, getDefaultStages } from '../../shared/cotizacionHTML.js';
import { buildPropuestaComercialHTML, propuestaComercialFileName } from '../../shared/documentoHTML.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';
import { accessInfo } from '../../shared/obraAccess.js';
import { marcarEnviada } from '../../shared/cotizacionEnvio.js';

// ── Handler ──────────────────────────────────────────────────────────────────
// Crea un BORRADOR de cotización (no enviado) o actualiza uno existente si se
// pasa cotizacion_id (continuar/regenerar). El lead NO avanza a "cotizados" al
// generar; solo avanza al ENVIAR (marcarEnviada). Si se crea una nueva cotización
// para un lead que ya tenía una ACTIVA, la anterior se marca "reemplazada".
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }
    const sr = base44.asServiceRole;

    const body = await req.json();
    const {
      lead_id, folio: folioIn, client_name, client_email, client_phone,
      quote_date, service_type, description, photos, photos_base64, subtotal,
      include_iva, extra_notes, send_email, app_base_url, format_type,
      cotizacion_id, conceptos,
    } = body;

    // ── Continuar/regenerar un borrador existente ──────────────────────────────
    // Reusa el mismo folio + token + format_type del registro original.
    let existingCot = null;
    if (cotizacion_id) {
      try { existingCot = await sr.entities.Cotizacion.get(cotizacion_id); } catch (_) { existingCot = null; }
    }
    const isPropuesta = (existingCot?.format_type) === "propuesta" || format_type === "propuesta";

    const svcLabelMap = {
      plomeria: "plomeria", electricidad: "electricidad", pintura: "pintura",
      impermeabilizacion: "impermeabilizacion", carpinteria: "carpinteria",
      cerrajeria: "cerrajeria", mantenimiento_general: "mantenimiento general", otro: "servicios",
    };
    const svcType = service_type || existingCot?.service_type || "mantenimiento_general";
    const svcLabel = svcLabelMap[svcType] || "mantenimiento";

    let aiIntro = `Estimado(a) ${client_name}, es un gusto presentarle la siguiente propuesta economica para los trabajos de ${svcLabel} en su propiedad. En BID Soluciones Integrales nos comprometemos a ofrecer un servicio de alta calidad, con personal certificado y materiales de primera, garantizando resultados duraderos y a su entera satisfaccion.`;
    let aiStages = null;

    try {
      const aiRes = await sr.integrations.Core.InvokeLLM({
        prompt: `Eres el sistema de cotizaciones de BID Soluciones Integrales.
Genera para un cliente:
1. Un parrafo introductorio profesional de 2-3 oraciones para una cotizacion de ${svcLabel}.
   El trabajo es: "${description}".
2. Exactamente 3 servicios/etapas del trabajo, especificas a la descripcion dada. Sin emojis ni caracteres especiales.
   Cada etapa tiene: title (nombre corto), description (1 oracion breve del problema o contexto), bullets (3-5 trabajos especificos).

Responde EXACTAMENTE en este formato JSON sin texto adicional:
{"intro":"parrafo aqui sin saltos de linea","stages":[{"title":"Nombre etapa","description":"Una oracion breve del contexto","bullets":["bullet 1","bullet 2","bullet 3"]},{"title":"...","description":"...","bullets":["..."]},{"title":"...","description":"...","bullets":["..."]}]}`,
        response_json_schema: null,
      });

      const text = typeof aiRes === "string" ? aiRes : (aiRes?.result || aiRes?.text || "");
      const jsonMatch = text.match(/\{[\s\S]+\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.intro) aiIntro = parsed.intro;
        if (parsed.stages?.length) aiStages = parsed.stages;
      }
    } catch (_) {
      // use defaults
    }

    const stages = (aiStages?.length ? aiStages : getDefaultStages(svcType)).slice(0, 3);

    // Folio: si continuamos un borrador, reusar su folio. Si no, PROP- para propuesta
    // o el folio del lead para cotizacion.
    let folio = existingCot?.folio || folioIn;
    if (!existingCot && isPropuesta) {
      const today = new Date().toISOString().slice(0, 10);
      const yy = (quote_date || today).slice(2, 4), mm = (quote_date || today).slice(5, 7);
      const prefix = `PROP-${yy}${mm}-`;
      const existing = await sr.entities.Cotizacion.list(1000).catch(() => []);
      const n = (existing || []).filter((c) => String(c.folio || '').startsWith(prefix)).length + 1;
      folio = `${prefix}${String(n).padStart(2, '0')}`;
    }

    // Cálculos financieros (necesarios antes del HTML).
    const ivaAmount = include_iva ? (Number(subtotal) || 0) * 0.16 : 0;
    const totalAmount = (Number(subtotal) || 0) + ivaAmount;

    // HTML + fileName: propuesta (Design System extenso) o cotizacion (plantilla corta).
    let html, fileName;
    if (isPropuesta) {
      html = buildPropuestaComercialHTML({
        folio, fecha: quote_date, vigenciaDays: 7, clientName: client_name,
        serviceLabel: serviceLabel(svcType), description,
        resumenEjecutivo: aiIntro, stages,
        subtotal: Number(subtotal) || 0, includeIva: !!include_iva,
        iva: ivaAmount, total: totalAmount, extraNotes: extra_notes || "",
      });
      fileName = propuestaComercialFileName(folio, client_name);
    } else {
      html = buildHTML({
        folio, clientName: client_name, clientPhone: client_phone,
        quoteDate: quote_date, serviceType: svcType, aiIntro, stages,
        subtotal: Number(subtotal) || 0,
        includeIva: !!include_iva,
        description,
        photosBase64: photos_base64 || [],
        extraNotes: extra_notes || "",
      });
      let tipoServicioSlug;
      if (svcType === "otro") {
        tipoServicioSlug = slugify((description || "").trim().split(/\s+/).slice(0, 2).join(" "));
      } else {
        tipoServicioSlug = slugify(serviceLabel(svcType));
      }
      fileName = `${slugify(client_name)}-${slugify(folio)}-${tipoServicioSlug}.pdf`;
    }

    // ── Persistir ──────────────────────────────────────────────────────────────
    // BORRADOR: el lead NO avanza a "cotizados" aquí. Solo al enviar (marcarEnviada).
    let cotizacionId = null;
    let token = existingCot?.token || "";

    if (existingCot) {
      // Actualizar el borrador existente (mismo folio + token), conservando su status.
      await sr.entities.Cotizacion.update(existingCot.id, {
        client_name: client_name || existingCot.client_name,
        client_email: client_email || existingCot.client_email,
        client_phone: client_phone || existingCot.client_phone,
        service_type: svcType,
        service_label: serviceLabel(svcType),
        description: description || "",
        quote_date: quote_date || existingCot.quote_date,
        subtotal: Number(subtotal) || 0,
        include_iva: !!include_iva,
        iva: ivaAmount,
        total: totalAmount,
        ai_intro: aiIntro,
        stages,
        photos: photos || [],
        extra_notes: extra_notes || "",
        html,
        file_name: fileName,
        format_type: isPropuesta ? "propuesta" : "cotizacion",
        ...(Array.isArray(conceptos) ? { voz_conceptos: conceptos } : {}),
      });
      cotizacionId = existingCot.id;
    } else {
      // NUEVO borrador.
      token = crypto.randomUUID();
      try {
        const cot = await sr.entities.Cotizacion.create({
          folio,
          lead_id: lead_id || "",
          client_name: client_name || "",
          client_email: client_email || "",
          client_phone: client_phone || "",
          service_type: svcType,
          service_label: serviceLabel(svcType),
          description: description || "",
          quote_date: quote_date || "",
          vigencia_days: 7,
          subtotal: Number(subtotal) || 0,
          include_iva: !!include_iva,
          iva: ivaAmount,
          total: totalAmount,
          ai_intro: aiIntro,
          stages,
          photos: photos || [],
          extra_notes: extra_notes || "",
          html,
          file_name: fileName,
          format_type: isPropuesta ? "propuesta" : "cotizacion",
          token,
          status: "borrador",
          voz_conceptos: Array.isArray(conceptos) ? conceptos : [],
        });
        cotizacionId = cot.id;

        // Marcar cotizaciones ACTIVAS previas del mismo lead como "reemplazada".
        if (lead_id) {
          try {
            const prev = await sr.entities.Cotizacion.filter({ lead_id }, "-created_date", 50);
            for (const c of prev || []) {
              if (c.id !== cot.id && c.status === "activa") {
                await sr.entities.Cotizacion.update(c.id, { status: "reemplazada", reemplazada_por_folio: folio });
              }
            }
          } catch (_) {}
        }
      } catch (_) { /* no bloquea la generación del PDF */ }
    }

    // Enviar correo (si se solicita) — plantilla mobile-first reutilizando los mismos datos.
    // Al enviar, el borrador pasa a "activa" y el lead avanza a "cotizados" (marcarEnviada).
    if (send_email && client_email && cotizacionId) {
      const svcLabelFull = serviceLabel(svcType);
      const base = APP_BASE_URL;
      const link = `${base}/cotizacion?token=${token}`;
      const appLink = base;
      const emailHTML = buildEmailHTML({
        folio,
        clientName: client_name,
        quoteDate: quote_date || "",
        vigenciaDays: 7,
        serviceLabelStr: svcLabelFull,
        aiIntro,
        stages,
        subtotal: Number(subtotal) || 0,
        includeIva: !!include_iva,
        iva: ivaAmount,
        total: totalAmount,
        extraNotes: extra_notes || "",
        link,
        appLink,
      });
      try {
        await sr.integrations.Core.SendEmail({
          to: client_email,
          subject: `Cotizacion BID - ${svcLabelFull} - ${folio}`,
          body: emailHTML,
        });
        const fresh = await sr.entities.Cotizacion.get(cotizacionId);
        await marcarEnviada(sr, fresh);
      } catch (_) { /* no bloquea */ }
    }

    return Response.json({ html, folio, file_name: fileName, cotizacion_id: cotizacionId, token });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
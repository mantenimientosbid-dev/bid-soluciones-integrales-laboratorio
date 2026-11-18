import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';
import { APP_BASE_URL } from '../../shared/appUrls.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { buildFichaHTML, buildFichaEmailHTML, SEGMENTO_LABELS } from '../../shared/fichaInformativaHTML.js';

const FROM_NAME = "BID Soluciones Integrales";
const REPLY_TO = "mantenimientosbid@gmail.com";

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const { lead_id, segmento, send_via, linea_membresia } = body;

    if (!lead_id || !segmento) {
      return Response.json({ error: 'lead_id y segmento son requeridos' }, { status: 400 });
    }

    // 1) Cargar el lead
    const lead = await base44.asServiceRole.entities.PipelineLead.get(lead_id);
    if (!lead) return Response.json({ error: 'Lead no encontrado' }, { status: 404 });

    // 2) Cargar la ficha del segmento
    const fichas = await base44.asServiceRole.entities.FichaInformativa.filter({ segmento });
    let ficha = Array.isArray(fichas) ? fichas[0] : null;
    if (!ficha) {
      return Response.json({
        error: `No hay ficha configurada para el segmento "${SEGMENTO_LABELS[segmento] || segmento}". Configúrala en Admin → Fichas informativas.`
      }, { status: 400 });
    }

    // 3) Generar folio FI-YYMM-NN
    const now = new Date();
    const yy = String(now.getFullYear()).slice(2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `FI-${yy}${mm}-`;
    const existing = await base44.asServiceRole.entities.FichaEnviada.filter({}, "-created_date", 100);
    const nums = (Array.isArray(existing) ? existing : []).filter(f => f.folio?.startsWith(prefix)).map(f => parseInt(f.folio.slice(prefix.length) || '0', 10)).filter(n => !isNaN(n));
    const next = nums.length ? Math.max(...nums) + 1 : 1;
    const folio = `${prefix}${String(next).padStart(2, '0')}`;

    // 4) Generar token
    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const publicUrl = `${APP_BASE_URL}/ficha?token=${token}`;

    // 5) Cargar planes de membresía y/o paquetes según el segmento
    let paquetes = [];

    // Segmentos que muestran planes de membresía
    const lineaPorSegmento = {
      airbnb_anfitrion: 'Airbnb',
      poliza_mantenimiento: 'Hogar',
    };
    if (lineaPorSegmento[segmento]) {
      const planes = await base44.asServiceRole.entities.MembresiaPlan.filter(
        { active: true, linea: lineaPorSegmento[segmento] }, 'order_index', 10
      );
      if (Array.isArray(planes) && planes.length) {
        ficha = { ...ficha, has_planes: true, planes: planes.map(p => ({
          nombre: p.name, precio: p.price,
          periodo: p.periodicity === 'anual' ? '/año' : '/mes',
          caracteristicas: p.benefits || [],
        })) };
      }
    }

    // Segmentos que muestran paquetes cerrados
    if (segmento === 'airbnb_anfitrion') {
      const pkgs = await base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'airbnb' }, 'order_index', 20);
      paquetes = Array.isArray(pkgs) ? pkgs : [];
    } else if (segmento === 'individual') {
      const [casaNueva, renovacion] = await Promise.all([
        base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'casa_nueva' }, 'order_index', 20),
        base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'renovacion_gradual' }, 'order_index', 20),
      ]);
      paquetes = [...(Array.isArray(casaNueva) ? casaNueva : []), ...(Array.isArray(renovacion) ? renovacion : [])];
    }

    // 6) Construir HTML
    const { html, subject, plainText } = buildFichaHTML(ficha, {
      clientName: lead.client_name || '',
      folio,
      paquetes,
    });

    // 6) Crear registro FichaEnviada
    const fichaEnviada = await base44.asServiceRole.entities.FichaEnviada.create({
      folio,
      token,
      lead_id,
      client_name: lead.client_name || '',
      client_email: lead.client_email || '',
      client_phone: lead.client_phone || '',
      segmento,
      ficha_id: ficha.id,
      ficha_titulo: ficha.titulo || '',
      sent_via: send_via || 'email',
      sent_at: now.toISOString(),
      sent_by_name: user.full_name || 'Admin',
      public_url: publicUrl,
      email_status: 'no_aplica',
    });

    // 7) Enviar correo si se solicita
    let emailResult = { sent: false, error: null, gmail_message_id: null };
    const shouldSendEmail = send_via === 'email' || send_via === 'ambos';
    if (shouldSendEmail && lead.client_email) {
      try {
        const emailHtml = buildFichaEmailHTML(html, lead.client_name, publicUrl);
        const resp = await sendGmail(base44, {
          to: lead.client_email,
          subject,
          html: emailHtml,
          plainText,
          fromName: FROM_NAME,
          replyTo: REPLY_TO,
        });
        emailResult.sent = true;
        emailResult.gmail_message_id = resp?.id || null;
      } catch (e) {
        emailResult.error = e?.message || String(e);
      }
      // Actualizar FichaEnviada con el resultado del correo
      await base44.asServiceRole.entities.FichaEnviada.update(fichaEnviada.id, {
        email_status: emailResult.sent ? 'enviado' : 'fallo',
        email_error: emailResult.error ? (emailResult.error).slice(0, 300) : null,
        gmail_message_id: emailResult.gmail_message_id,
      });
    }

    // 8) Actualizar el lead con la info de la ficha enviada
    await base44.asServiceRole.entities.PipelineLead.update(lead_id, {
      ficha_enviada_at: now.toISOString(),
      ficha_enviada_segmento: segmento,
      ficha_enviada_folio: folio,
    });

    // 9) Sincronizar segmento al maestro de Clientes (si existe)
    if (lead.client_email) {
      try {
        const clients = await base44.asServiceRole.entities.Client.filter({ email: lead.client_email });
        const client = Array.isArray(clients) ? clients[0] : null;
        if (client) {
          await base44.asServiceRole.entities.Client.update(client.id, { segmento });
        }
      } catch (_) {}
    }

    // 10) Construir WhatsApp URL para el frontend
    const shouldSendWhatsApp = send_via === 'whatsapp' || send_via === 'ambos';
    let whatsappUrl = null;
    // Link a la vitrina de membresías con la línea seleccionada
    const lineaSlug = linea_membresia === 'Airbnb' ? 'airbnb' : 'hogar';
    const membresiaUrl = `${APP_BASE_URL}/membresia?linea=${lineaSlug}`;
    if (shouldSendWhatsApp) {
      const phone = (lead.client_phone || '').replace(/\D/g, '');
      if (phone) {
        const msg = `Hola ${lead.client_name || ''}, aquí tienes la información de BID Soluciones Integrales:\n\n${ficha.titulo || ''}\n\nPuedes ver la ficha completa aquí:\n${publicUrl}\n\nTambién revisa nuestros planes de membresía (${linea_membresia || 'Hogar'}):\n${membresiaUrl}`;
        whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
      }
    }

    return Response.json({
      ok: true,
      ficha_enviada_id: fichaEnviada.id,
      folio,
      token,
      public_url: publicUrl,
      whatsapp_url: whatsappUrl,
      email_sent: emailResult.sent,
      email_error: emailResult.error,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error interno' }, { status: 500 });
  }
}

// buildFichaEmailHTML ahora se importa desde shared/fichaInformativaHTML.js
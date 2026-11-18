import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';
import { APP_BASE_URL } from '../../shared/appUrls.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { buildFichaHTML, buildFichaEmailHTML } from '../../shared/fichaInformativaHTML.js';

const FROM_NAME = "BID Soluciones Integrales";
const REPLY_TO = "mantenimientosbid@gmail.com";

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const { segmento, nombre, email, phone, send_via } = body;
    if (!segmento) return Response.json({ error: 'segmento es requerido' }, { status: 400 });

    // 1) Cargar la ficha del segmento
    const fichas = await base44.asServiceRole.entities.FichaInformativa.filter({ segmento });
    let ficha = Array.isArray(fichas) ? fichas[0] : null;
    if (!ficha) return Response.json({ error: `No hay ficha para el segmento "${segmento}"` }, { status: 400 });

    // 2) Para airbnb_anfitrion, cargar planes de membresía + paquetes
    let paquetes = [];
    if (segmento === 'airbnb_anfitrion') {
      const planes = await base44.asServiceRole.entities.MembresiaPlan.filter({ active: true, linea: 'Airbnb' }, 'order_index', 10);
      if (Array.isArray(planes) && planes.length) {
        ficha = { ...ficha, has_planes: true, planes: planes.map(p => ({
          nombre: p.name, precio: p.price,
          periodo: p.periodicity === 'anual' ? '/año' : '/mes',
          caracteristicas: p.benefits || [],
        })) };
      }
      const pkgs = await base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'airbnb' }, 'order_index', 20);
      paquetes = Array.isArray(pkgs) ? pkgs : [];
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
    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const publicUrl = `${APP_BASE_URL}/ficha?token=${token}`;

    // 4) Construir HTML
    const { html, subject, plainText } = buildFichaHTML(ficha, { clientName: nombre || '', folio, paquetes });

    // 5) Crear registro FichaEnviada (sin lead — compartición rápida)
    const fichaEnviada = await base44.asServiceRole.entities.FichaEnviada.create({
      folio,
      token,
      client_name: nombre || '',
      client_email: email || '',
      client_phone: phone || '',
      segmento,
      ficha_id: ficha.id,
      ficha_titulo: ficha.titulo || '',
      sent_via: send_via || 'copy',
      sent_at: now.toISOString(),
      sent_by_name: user.full_name || 'Admin',
      public_url: publicUrl,
      email_status: 'no_aplica',
    });

    // 6) Enviar correo si se solicita
    let emailResult = { sent: false, error: null };
    if (send_via === 'email' && email) {
      try {
        const emailHtml = buildFichaEmailHTML(html, nombre, publicUrl);
        const resp = await sendGmail(base44, {
          to: email, subject, html: emailHtml, plainText,
          fromName: FROM_NAME, replyTo: REPLY_TO,
        });
        emailResult.sent = true;
        await base44.asServiceRole.entities.FichaEnviada.update(fichaEnviada.id, {
          email_status: 'enviado',
          gmail_message_id: resp?.id || null,
        });
      } catch (e) {
        emailResult.error = e?.message || String(e);
        await base44.asServiceRole.entities.FichaEnviada.update(fichaEnviada.id, {
          email_status: 'fallo',
          email_error: (emailResult.error).slice(0, 300),
        });
      }
    }

    // 7) Construir WhatsApp URL
    let whatsappUrl = null;
    if (send_via === 'whatsapp' && phone) {
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone) {
        const greeting = nombre ? `Hola ${nombre}` : 'Hola';
        const msg = `${greeting}, te comparto el catálogo de BID Soluciones Integrales:\n\n${ficha.titulo || ''}\n\nMíralo aquí:\n${publicUrl}`;
        whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
      }
    }

    return Response.json({
      ok: true,
      folio,
      token,
      public_url: publicUrl,
      whatsapp_url: whatsappUrl,
      email_sent: emailResult.sent,
      email_error: emailResult.error,
      ficha_enviada_id: fichaEnviada.id,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error interno' }, { status: 500 });
  }
}
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const ADMIN_EMAIL = 'mantenimientosbid@gmail.com';
const APP_DOMAIN = APP_BASE_URL;

// Reenvía aviso al bider y alerta al admin/arquitecto cuando un trabajo asignado
// no ha sido visto/confirmado en X minutos (configurable en OpSettings.escalation_minutes).
// Idempotente: solo escala una vez por ventana (anti-spam).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44).catch(() => ({ canAccess: true }));

    // Umbral configurable (default 45 min).
    const settings = await base44.asServiceRole.entities.OpSettings.list().catch(() => []);
    const s = (settings || [])[0] || {};
    const thresholdMin = Number(s.escalation_minutes) > 0 ? Number(s.escalation_minutes) : 45;
    const thresholdMs = thresholdMin * 60 * 1000;
    const now = Date.now();

    const adminEmail = s.notify_admin_email || ADMIN_EMAIL;
    const arqEmail = s.notify_arquitecto_email || '';

    // Órdenes con bider asignado, activas (no iniciadas/canceladas/completadas), sin confirmar.
    const orders = await base44.asServiceRole.entities.ServiceOrder
      .filter({}, '-created_date', 500).catch(() => []);

    const active = orders.filter(o =>
      o.technician_id &&
      o.assignment_notified_at &&
      !o.assignment_confirmed_at &&
      ['solicitado', 'confirmado'].includes(o.status)
    );

    const escalated = [];
    for (const o of active) {
      const notifiedAt = new Date(o.assignment_notified_at).getTime();
      if (isNaN(notifiedAt)) continue;
      const sinceNotify = now - notifiedAt;
      if (sinceNotify < thresholdMs) continue; // aún dentro del plazo

      const lastEsc = o.assignment_escalated_at ? new Date(o.assignment_escalated_at).getTime() : 0;
      // Anti-spam: no re-escalar antes de que pase otra ventana desde el último escalamiento.
      if (lastEsc && (now - lastEsc) < thresholdMs) continue;

      // Resolver técnico.
      const techs = await base44.asServiceRole.entities.Technician.filter({ id: o.technician_id }).catch(() => []);
      const tech = techs?.[0] || null;

      // Folio desde la cotización ligada.
      let folio = '';
      try {
        const cots = await base44.asServiceRole.entities.Cotizacion.filter({ linked_order_id: o.id }).catch(() => []);
        folio = cots?.[0]?.folio || '';
      } catch (_) {}

      const orderRef = (folio || o.id.slice(-6)).toUpperCase();
      const servicesList = (o.services || []).map(s => `• ${s.service_name}`).join('\n');

      const channels = Array.isArray(o.assignment_channels) ? [...o.assignment_channels] : [];
      const attempt = (o.assignment_notify_count || 1) + 1;

      // 1) Reenviar correo al bider (canal con éxito/fallo).
      if (tech?.email) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: tech.email,
            from_name: 'BID Soluciones Integrales',
            subject: `🔔 Recordatorio: trabajo #${orderRef} sin confirmar | BID`,
            body: `Hola ${tech.name},\n\nTe recordamos que tienes un trabajo asignado AÚN SIN CONFIRMAR:\n\n` +
              `📋 Ref: #${orderRef}\n📅 ${o.service_date || 'Por confirmar'} ${o.service_time || ''}\n` +
              `Servicios:\n${servicesList}\n\n` +
              `➡️ Confirma que lo verás en tu app: ${APP_DOMAIN}/bider/dashboard\n\n` +
              `Si no puedes atenderlo, avísanos para reasignar.\n\nBID Soluciones Integrales`,
          });
          channels.push({ channel: 'email', status: 'success', sent_at: new Date().toISOString(), attempt });
        } catch (e) {
          channels.push({ channel: 'email', status: 'fallo', sent_at: new Date().toISOString(), attempt, error: (e?.message || String(e)).slice(0, 200) });
        }
      }

      // 2) Marcar escalamiento en la orden.
      await base44.asServiceRole.entities.ServiceOrder.update(o.id, {
        assignment_escalated_at: new Date().toISOString(),
        assignment_notify_count: attempt,
        assignment_channels: channels,
      });

      // 3) Alertar al admin/arquitecto (centro de notificaciones + correo).
      const alertMsg = `El bider ${tech?.name || 'N/A'} aún NO confirma el trabajo #${orderRef} (${o.client_name || ''}) tras ${thresholdMin} min.`;
      await base44.asServiceRole.entities.AdminNotification.create({
        title: `⚠️ Bider sin confirmar: ${tech?.name || 'N/A'}`,
        message: alertMsg,
        type: 'alert',
        order_id: o.id,
        client_name: o.client_name || '',
        folio,
        read: false,
      }).catch(() => {});

      const alertEmails = [adminEmail];
      if (arqEmail && arqEmail !== adminEmail) alertEmails.push(arqEmail);
      for (const em of alertEmails) {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: em,
          from_name: 'BID Soluciones Integrales',
          subject: `⚠️ Bider sin confirmar trabajo #${orderRef}`,
          body: alertMsg + `\n\nRevisa en el panel o reasigna el trabajo.`,
        }).catch(() => {});
      }

      escalated.push({ order_id: o.id, folio, tech: tech?.name || null });
    }

    return Response.json({ ok: true, threshold_minutes: thresholdMin, escalated_count: escalated.length, escalated });
  } catch (error) {
    console.error('escalateUnconfirmedAssignments error:', error);
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});
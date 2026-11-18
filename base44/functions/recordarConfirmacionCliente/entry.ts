import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { enviarRecordatorioCliente } from '../../shared/cierreCliente.js';

// RECORDATORIO AUTOMÁTICO A LAS 24 HORAS sin firma del cliente.
// Ejecutado por automatización programada (cada hora).
// Busca órdenes en "esperando_confirmacion" con más de 24h sin firma Y sin
// recordatorio previo, y les envía un correo de recordatorio.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;
    const now = Date.now();
    const HORAS_24 = 24 * 60 * 60 * 1000;

    const orders = await sr.entities.ServiceOrder.filter({ status: "esperando_confirmacion" }).catch(() => []);

    const reminded = [];
    for (const order of (orders || [])) {
      // Ya se envió recordatorio?
      if (order.client_reminder_sent_at) continue;

      // Base de tiempo: actual_end_time o synced_at del WorkProof
      let baseTime = order.actual_end_time;
      if (!baseTime) {
        try {
          const wps = await sr.entities.WorkProof.filter({ order_id: order.id });
          baseTime = wps?.[0]?.synced_at || wps?.[0]?.captured_at;
        } catch (_) {}
      }
      if (!baseTime) continue;

      const elapsed = now - new Date(baseTime).getTime();
      if (elapsed < HORAS_24) continue; // aún no han pasado 24h

      // Enviar recordatorio
      await enviarRecordatorioCliente(base44, order);

      // Marcar recordatorio enviado
      await sr.entities.ServiceOrder.update(order.id, {
        client_reminder_sent_at: new Date().toISOString(),
      });

      reminded.push({ order_id: order.id, client_name: order.client_name });
    }

    return Response.json({ ok: true, reminded_count: reminded.length, reminded });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { generatePostServicio } from '../../shared/postServicio.js';

// CIERRE AUTOMÁTICO A LAS 48 HORAS sin firma del cliente.
// Ejecutado por automatización programada (cada hora).
// Busca órdenes en "esperando_confirmacion" con más de 48h desde que el técnico
// cerró su parte (actual_end_time) y las cierra como "completado" con la nota
// "cerrado sin confirmación del cliente".
// El pago del bider ya se liberó cuando cerró su parte — esto NO lo afecta.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;
    const now = Date.now();
    const HORAS_48 = 48 * 60 * 60 * 1000;

    // Buscar órdenes en esperando_confirmacion
    const orders = await sr.entities.ServiceOrder.filter({ status: "esperando_confirmacion" }).catch(() => []);

    const closed = [];
    for (const order of (orders || [])) {
      // Base de tiempo: actual_end_time (cuando el técnico cerró) o captured_at del WorkProof
      let baseTime = order.actual_end_time;
      if (!baseTime) {
        try {
          const wps = await sr.entities.WorkProof.filter({ order_id: order.id });
          baseTime = wps?.[0]?.synced_at || wps?.[0]?.captured_at;
        } catch (_) {}
      }
      if (!baseTime) continue;

      const elapsed = now - new Date(baseTime).getTime();
      if (elapsed < HORAS_48) continue; // aún no han pasado 48h

      // Cerrar automáticamente
      const nowIso = new Date().toISOString();
      await sr.entities.ServiceOrder.update(order.id, {
        status: "completado",
        auto_closed: true,
        auto_closed_at: nowIso,
      });

      // Actualizar WorkProof
      try {
        const wps = await sr.entities.WorkProof.filter({ order_id: order.id });
        if (wps?.[0]) await sr.entities.WorkProof.update(wps[0].id, { client_confirmation_status: "cerrada_auto" });
      } catch (_) {}

      // Generar documento de cierre (sin firma remota del cliente)
      try {
        await generatePostServicio(base44, {
          order_id: order.id,
          generated_by_name: "Sistema (cierre automático 48h)",
        });
      } catch (e) {
        console.log("[cerrarSinConfirmacion] post-servicio error:", e?.message || e);
      }

      closed.push({ order_id: order.id, client_name: order.client_name, elapsed_hours: Math.round(elapsed / 3600000) });
    }

    return Response.json({ ok: true, closed_count: closed.length, closed });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
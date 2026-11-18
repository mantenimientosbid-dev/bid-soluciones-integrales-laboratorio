import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { generatePostServicio } from '../../shared/postServicio.js';
import { notificarClienteEsperandoConfirmacion } from '../../shared/cierreCliente.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();

    let workProof = payload.data;
    if (!workProof && payload.event?.entity_id) {
      workProof = await base44.asServiceRole.entities.WorkProof.get(payload.event.entity_id);
    }

    if (!workProof || !workProof.order_id) {
      return Response.json({ skipped: true, reason: 'no order_id' });
    }

    if (workProof.status === 'Completed') {
      // Cierre final explícito: cuando el técnico finaliza la evidencia (WorkProof Completed),
      // marcamos la orden como completada. La etapa se sigue leyendo de order.status (campo del Pipeline);
      // solo completamos si la orden sigue en_proceso, para respetar si el admin ya la movió desde el Pipeline.
      const now = new Date().toISOString();
      let order = null;
      try { order = await base44.asServiceRole.entities.ServiceOrder.get(workProof.order_id); } catch (_) {}
      if (order && (order.status === 'en_proceso' || order.status === 'esperando_confirmacion')) {
        let work_duration_minutes = null;
        if (order.actual_start_time) {
          work_duration_minutes = Math.round((new Date(now) - new Date(order.actual_start_time)) / 60000);
        }
        // CIERRE CON DOBLE FIRMA: el técnico cerró su parte → la orden pasa a
        // ESPERANDO CONFIRMACIÓN del cliente (NO a completado). El pago del bider
        // se libera aquí (biderEarnings cuenta esperando_confirmacion como pagable).
        // El mensaje post-servicio se genera cuando el cliente confirma, o al
        // cierre automático/forzado (con las dos firmas).
        await base44.asServiceRole.entities.ServiceOrder.update(workProof.order_id, {
          has_work_proof: true,
          status: 'esperando_confirmacion',
          actual_end_time: now,
          work_duration_minutes,
        });

        // Notificar al cliente que su servicio quedó listo y necesita su confirmación
        const updatedOrder = { ...order, status: 'esperando_confirmacion', actual_end_time: now };
        try {
          await notificarClienteEsperandoConfirmacion(base44, updatedOrder);
        } catch (e) { console.log("[syncWorkProofToOrder] notify client error:", e?.message || e); }
      } else {
        await base44.asServiceRole.entities.ServiceOrder.update(workProof.order_id, { has_work_proof: true });
      }

      return Response.json({ success: true, order_id: workProof.order_id, has_work_proof: true });
    }

    return Response.json({ skipped: true, reason: 'status not Completed' });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
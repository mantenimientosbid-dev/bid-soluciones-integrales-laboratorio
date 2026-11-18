import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { registrarPago } from '../../shared/pagoSource.js';

// ============================================================
// markOrderCobrado — el técnico marca una orden como cobrada
// (pago en efectivo). AHORA crea un Pago (metodo: efectivo,
// confirmado_por: tecnico, estado: confirmado) en la fuente
// única de verdad, y la derivación actualiza payment_status.
// CONSERVA el comportamiento: el técnico sigue marcando cobrado,
// pero el dinero pasa por la misma puerta (entidad Pago).
// ============================================================
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { order_id } = await req.json();
    if (!order_id) return Response.json({ error: 'order_id requerido' }, { status: 400 });

    const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id);
    if (!order) return Response.json({ error: 'Orden no encontrada' }, { status: 404 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length || techs[0].id !== order.technician_id) {
      return Response.json({ error: 'No autorizado' }, { status: 403 });
    }

    // Registrar el pago en la fuente única de verdad (efectivo, confirmado por técnico).
    // registrarPago llama internamente a derivarEstadoPago que actualiza payment_status.
    await registrarPago(base44, {
      order_id,
      client_email: order.client_email || '',
      concepto: 'pago_total',
      monto: Number(order.total_price) || 0,
      metodo: 'efectivo',
      referencia: `manual-tecnico-${order_id}-${Date.now()}`,
      estado: 'confirmado',
      confirmado_por: 'tecnico',
      fecha_pago: new Date().toISOString(),
      notas: 'Pago en efectivo marcado por técnico asignado',
    });

    return Response.json({ success: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
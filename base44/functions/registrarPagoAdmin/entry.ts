import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { registrarPago, normalizeEmail } from '../../shared/pagoSource.js';

// ============================================================
// registrarPagoAdmin — el ADMIN registra un pago recibido por
// transferencia/SPEI/efectivo. Crea un Pago confirmado
// (confirmado_por: admin) en la fuente única de verdad, para que
// TODO el dinero (tarjeta + transferencia) entre por la misma
// puerta. Dispara derivarEstadoPago para actualizar estados.
// ============================================================
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Solo el admin puede registrar pagos' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const { order_id, cotizacion_id, concepto, monto, metodo, referencia, notas } = body;

    if (!concepto || !monto || !metodo) {
      return Response.json({ error: 'concepto, monto y metodo son requeridos' }, { status: 400 });
    }
    if (!order_id && !cotizacion_id) {
      return Response.json({ error: 'order_id o cotizacion_id requerido' }, { status: 400 });
    }

    const sr = base44.asServiceRole;

    // Resolver client_email desde la orden o cotización
    let clientEmail = '';
    if (order_id) {
      const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
      if (order) clientEmail = order.client_email || '';
    }
    if (!clientEmail && cotizacion_id) {
      const cot = await sr.entities.Cotizacion.get(cotizacion_id).catch(() => null);
      if (cot) clientEmail = cot.client_email || '';
    }

    const result = await registrarPago(base44, {
      order_id: order_id || '',
      cotizacion_id: cotizacion_id || '',
      client_email: clientEmail,
      concepto,
      monto: Number(monto) || 0,
      metodo,
      referencia: referencia || `manual-admin-${Date.now()}`,
      estado: 'confirmado',
      confirmado_por: 'admin',
      fecha_pago: new Date().toISOString(),
      notas: notas || `Pago registrado por admin (${user.email})`,
    });

    return Response.json({ ok: true, ...result });
  } catch (error) {
    return Response.json({ error: error.message || 'Error al registrar pago' }, { status: 500 });
  }
});
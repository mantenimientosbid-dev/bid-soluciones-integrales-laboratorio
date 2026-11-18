import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { registrarPago } from '../../shared/pagoSource.js';

// ============================================================
// confirmarPagoGratis — cierra el ciclo de un pedido con cupón
// al 100% (sin cobro real de Stripe). El webhook de Stripe NUNCA
// dispara para estos casos (no hay PaymentIntent real), así que
// la orden quedaría "pendiente" para siempre sin esta función.
//
// CONTABILIDAD CORRECTA:
// - metodo = "cupon" (NO "tarjeta_stripe")
// - monto_recibido = 0 (NO entró dinero al banco)
// - monto_cubierto = total de la orden (lo que cubrió el cupón)
// - facturable = false (NO genera CFDI: no se timbra un cobro que no ocurrió)
// - es_prueba = true si el código empieza con TEST/PRUEBA
//
// El ledger (onOrderPaid) SOLO registra monto_recibido (> 0).
// Un cupón al 100% (monto_recibido=0) NO suma a ingresos.
// Una orden de prueba (es_prueba) NO entra al ledger ni notifica al admin.
//
// SEGURIDAD: valida que la orden pertenezca al usuario autenticado.
// ============================================================

// Cupones de prueba: códigos que empiezan con TEST o PRUEBA
function esCodigoPrueba(codigo) {
  if (!codigo) return false;
  const c = codigo.trim().toUpperCase();
  return c.startsWith("TEST") || c.startsWith("PRUEBA");
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) {
      return Response.json({ error: 'Autenticación requerida' }, { status: 401 });
    }

    const { order_id, referencia, cupon_codigo } = await req.json().catch(() => ({}));
    if (!order_id) {
      return Response.json({ error: 'order_id requerido' }, { status: 400 });
    }

    const sr = base44.asServiceRole;
    const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
    if (!order) {
      return Response.json({ error: 'Orden no encontrada' }, { status: 404 });
    }

    // Validar dueño (RLS ya lo hace, pero confirmamos por seguridad extra)
    const norm = (s) => (s || '').trim().toLowerCase();
    if (norm(order.client_email) !== norm(user.email)) {
      return Response.json({ error: 'No autorizado: no eres el dueño de esta orden' }, { status: 403 });
    }

    // Idempotencia: si ya está pagada, no duplicar
    if (order.payment_status === 'pagado') {
      return Response.json({ ok: true, already_paid: true });
    }

    const montoTotal = Number(order.total_price) || 0;
    const esPrueba = esCodigoPrueba(cupon_codigo);

    // Marcar la orden ANTES de disparar onOrderPaid (para que lo respete)
    const orderUpdate = { es_prueba: esPrueba };
    if (cupon_codigo) orderUpdate.cupon_codigo = cupon_codigo;
    await sr.entities.ServiceOrder.update(order_id, orderUpdate);

    // Registrar Pago por cupón: monto_recibido=0, monto_cubierto=total.
    // monto (saldo) = 0 + total = total → derivarEstadoPago marca "pagado".
    // onOrderPaid ve monto_recibido=0 → NO escribe ledger (no ingreso).
    await registrarPago(base44, {
      order_id,
      client_email: user.email,
      concepto: 'pago_total',
      monto: montoTotal,
      monto_recibido: 0,
      monto_cubierto: montoTotal,
      metodo: 'cupon',
      facturable: false,
      es_prueba: esPrueba,
      cupon_codigo: cupon_codigo || '',
      referencia: referencia || `cupon_100_${order_id}`,
      estado: 'confirmado',
      confirmado_por: 'cupon_100',
      fecha_pago: new Date().toISOString(),
      notas: esPrueba ? 'Cupón de PRUEBA al 100% — no contabiliza' : 'Cupón al 100% — sin cobro real',
    });

    return Response.json({ ok: true, es_prueba: esPrueba, monto_recibido: 0, monto_cubierto: montoTotal });
  } catch (error) {
    console.error('confirmarPagoGratis error:', error.message || error);
    return Response.json({ error: error.message || 'Error al confirmar pago gratis' }, { status: 500 });
  }
});
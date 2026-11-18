import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { registrarPago, normalizeEmail } from '../../shared/pagoSource.js';

// ============================================================
// registrarPagoCliente — el cliente registra un pago como
// PENDIENTE (nunca confirmado desde el cliente). El webhook de
// Stripe lo confirmará después. Idempotente por referencia.
// Usado por BookService después de crear la orden, para ligar
// el paymentIntentId con el order_id recién creado.
// ============================================================
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) {
      return Response.json({ error: "Autenticación requerida" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { order_id, cotizacion_id, referencia, concepto, monto, metodo } = body;
    if (!referencia) {
      return Response.json({ error: "Falta referencia (paymentIntentId)" }, { status: 400 });
    }

    // Verificar ownership de la orden
    if (order_id) {
      const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id).catch(() => null);
      if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
      const normOrder = normalizeEmail(order.client_email);
      const normUser = normalizeEmail(user.email);
      if (normOrder !== normUser) {
        return Response.json({ error: "No autorizado" }, { status: 403 });
      }
    }

    // Registrar como PENDIENTE — el webhook confirmará
    const result = await registrarPago(base44, {
      order_id: order_id || "",
      cotizacion_id: cotizacion_id || "",
      client_email: user.email,
      concepto: concepto || "pago_total",
      monto: monto || 0,
      metodo: metodo || "tarjeta_stripe",
      referencia,
      estado: "pendiente",
      confirmado_por: "",
      notas: "Registro desde cliente (pendiente confirmación webhook)",
    });

    return Response.json({ ok: true, ...result });
  } catch (error) {
    return Response.json({ error: error.message || "Error al registrar pago" }, { status: 500 });
  }
}
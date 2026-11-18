import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import Stripe from 'npm:stripe@14.21.0';
import { getSaldo, normalizeEmail } from '../../shared/pagoSource.js';

// ============================================================
// createPaymentIntent — crea un PaymentIntent de Stripe.
// REUSA el mismo mecanismo para todos los conceptos:
//   - pago_total (BookService): monto del carrito + order_id
//   - anticipo: 50% del total (calculado servidor)
//   - saldo/abono: total − pagado_confirmado (calculado servidor)
// METADATA obligatoria en todos: order_id, cotizacion_id,
// concepto, client_email (el webhook la necesita).
// SEGURIDAD: para anticipo/saldo/abono el monto lo calcula el
// servidor (nunca el navegador). Se valida dueño de la cotización.
// ============================================================
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    let user = null;
    try { user = await base44.auth.me(); } catch (_) {}

    const body = await req.json();
    const { amount, services, currency = 'mxn', order_id, cotizacion_id, concepto, client_email } = body;

    const sr = base44.asServiceRole;
    let finalAmount = Number(amount) || 0;
    let finalOrderId = order_id || '';
    let finalCotizacionId = cotizacion_id || '';
    let finalClientEmail = client_email || user?.email || '';

    // ── Anticipo / Saldo / Abono: monto calculado en servidor + validación de dueño ──
    if (cotizacion_id && (concepto === 'anticipo' || concepto === 'saldo' || concepto === 'abono')) {
      if (!user || !user.email) {
        return Response.json({ error: 'Autenticación requerida para pagar' }, { status: 401 });
      }

      const cot = await sr.entities.Cotizacion.get(cotizacion_id).catch(() => null);
      if (!cot) {
        return Response.json({ error: 'Cotización no encontrada' }, { status: 404 });
      }

      // Validar dueño: por accepted_by_user_id o por email
      const norm = (s) => (s || '').trim().toLowerCase();
      const owns = (user.id && cot.accepted_by_user_id && cot.accepted_by_user_id === user.id)
        || (norm(cot.client_email) === norm(user.email));
      if (!owns) {
        return Response.json({ error: 'No autorizado: no eres el dueño de esta cotización' }, { status: 403 });
      }

      // Calcular monto según concepto
      if (concepto === 'anticipo') {
        if (cot.anticipo_status === 'pagado') {
          return Response.json({ error: 'El anticipo ya está pagado' }, { status: 400 });
        }
        finalAmount = Math.round((Number(cot.total) || 0) * 0.5 * 100) / 100;
      } else {
        // saldo o abono: total − pagado_confirmado
        const saldo = await getSaldo(base44, { cotizacion_id });
        finalAmount = saldo.saldo_pendiente;
      }

      if (finalAmount <= 0) {
        return Response.json({ error: 'No hay monto pendiente por pagar' }, { status: 400 });
      }

      finalOrderId = cot.linked_order_id || order_id || '';
      finalCotizacionId = cotizacion_id;
      finalClientEmail = cot.client_email || user.email;
    } else if (!finalAmount || finalAmount <= 0) {
      // pago_total sin monto válido
      return Response.json({ error: 'Monto inválido' }, { status: 400 });
    }

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY"));

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(finalAmount * 100),
      currency,
      metadata: {
        user_email: user?.email || finalClientEmail || 'guest',
        client_email: finalClientEmail || user?.email || '',
        services_count: String(services?.length || 0),
        order_id: finalOrderId || '',
        cotizacion_id: finalCotizacionId || '',
        concepto: concepto || 'pago_total',
      },
      automatic_payment_methods: { enabled: true },
    });

    return Response.json({
      clientSecret: paymentIntent.client_secret,
      publishableKey: Deno.env.get("STRIPE_PUBLISHABLE_KEY"),
      paymentIntentId: paymentIntent.id,
      amount: finalAmount,
    });
  } catch (error) {
    console.error("Error createPaymentIntent:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
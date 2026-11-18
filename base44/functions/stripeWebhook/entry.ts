import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';
import Stripe from 'npm:stripe@14.21.0';
import { registrarPago, derivarEstadoPago } from '../../shared/pagoSource.js';

// ============================================================
// WEBHOOK DE STRIPE — fuente de verdad de pagos.
// Verifica la firma SIEMPRE. Si no hay secret configurado,
// rechaza (503) para nunca confiar en un webhook sin verificar.
// Escucha: payment_intent.succeeded (confirma Pago) y
// charge.refunded (marca reembolsado).
// ============================================================
export default async function(req) {
  try {
    // 1. Verificar que el secret esté configurado
    const webhookSecret = secrets.get("STRIPE_WEBHOOK_SECRET");
    if (!webhookSecret) {
      return Response.json(
        { error: "STRIPE_WEBHOOK_SECRET no configurado. Configúralo en Settings → Environment Variables." },
        { status: 503 }
      );
    }

    // 2. Validar headers
    const signature = req.headers.get("stripe-signature");
    if (!signature) {
      return Response.json({ error: "Falta el header stripe-signature" }, { status: 400 });
    }

    // 3. Leer el body crudo (necesario para verificar firma)
    const body = await req.text();

    // 4. Crear cliente base44 (necesario antes de validación de Stripe)
    const base44 = createClientFromRequest(req);

    // 5. Verificar la firma del webhook (async en Deno/Web Crypto)
    const stripeKey = secrets.get("STRIPE_SECRET_KEY");
    const stripe = new Stripe(stripeKey);
    let event;
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
    } catch (err) {
      return Response.json(
        { error: "Firma de webhook inválida: " + (err.message || err) },
        { status: 400 }
      );
    }

    // 6. Procesar el evento
    if (event.type === "payment_intent.succeeded") {
      const pi = event.data.object;
      const metadata = pi.metadata || {};
      const concepto = metadata.concepto || "pago_total";
      const order_id = metadata.order_id || "";
      const cotizacion_id = metadata.cotizacion_id || "";

      await registrarPago(base44, {
        order_id,
        cotizacion_id,
        client_email: metadata.user_email || metadata.client_email || "",
        concepto,
        monto: Number(pi.amount) / 100, // Stripe usa centavos
        metodo: "tarjeta_stripe",
        referencia: pi.id,
        estado: "confirmado",
        confirmado_por: "stripe_webhook",
        fecha_pago: new Date().toISOString(),
        notas: `Stripe PI ${pi.id} — ${event.type}`,
      });
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object;
      const piId = charge.payment_intent;
      const sr = base44.asServiceRole;
      const pagos = await sr.entities.Pago.filter({ referencia: piId }).catch(() => []);
      if (pagos?.length) {
        const p = pagos[0];
        await sr.entities.Pago.update(p.id, { estado: "reembolsado" });
        await derivarEstadoPago(base44, { order_id: p.order_id, cotizacion_id: p.cotizacion_id });
      }
    }

    return Response.json({ received: true, type: event.type });
  } catch (error) {
    return Response.json({ error: error.message || "Error en webhook" }, { status: 500 });
  }
}
// ============================================================
// PAGO — FUENTE ÚNICA DE VERDAD
// Lógica compartida para registrar pagos, derivar estados y
// calcular saldos. Usada por: stripeWebhook, markOrderCobrado,
// registrarPagoCliente, getSaldoOrden, backfill.
// ============================================================

// Normaliza email: trim + lowercase
export function normalizeEmail(email) {
  return (email || "").trim().toLowerCase();
}

// ------------------------------------------------------------
// registrarPago — crea o actualiza un Pago (idempotente por referencia)
// Si el Pago ya existe (por referencia), lo actualiza sin duplicar.
// Si estado pasa a "confirmado", dispara derivarEstadoPago.
// ------------------------------------------------------------
export async function registrarPago(base44, opts) {
  const sr = base44.asServiceRole;
  const {
    order_id = "",
    cotizacion_id = "",
    client_email = "",
    concepto,
    monto = 0,
    monto_recibido = null,
    monto_cubierto = 0,
    facturable = true,
    es_prueba = false,
    cupon_codigo = "",
    metodo,
    referencia = "",
    estado = "pendiente",
    confirmado_por = "",
    notas = "",
    fecha_pago = "",
  } = opts;

  // monto (saldo/derivación) = recibido + cubierto. Para pagos reales sin
  // cupón, monto_recibido default = monto (backwards compat con webhook).
  const montoRecibido = monto_recibido != null ? (Number(monto_recibido) || 0) : (Number(monto) || 0);
  const montoCubierto = Number(monto_cubierto) || 0;
  const montoTotal = montoRecibido + montoCubierto;

  const normEmail = normalizeEmail(client_email);

  // Buscar por referencia (idempotencia)
  let existing = null;
  if (referencia) {
    const found = await sr.entities.Pago.filter({ referencia }).catch(() => []);
    existing = found?.[0] || null;
  }

  const nowISO = new Date().toISOString();

  if (existing) {
    // ACTUALIZAR existente — no degradar estado
    const updates = {};
    if (order_id && !existing.order_id) updates.order_id = order_id;
    if (cotizacion_id && !existing.cotizacion_id) updates.cotizacion_id = cotizacion_id;
    if (normEmail && !existing.client_email) updates.client_email = normEmail;
    if (concepto && !existing.concepto) updates.concepto = concepto;
    if (monto != null && !existing.monto) updates.monto = Number(monto) || 0;
    if (metodo && !existing.metodo) updates.metodo = metodo;
    if (notas && !existing.notas) updates.notas = notas;
    if (monto_cubierto != null && !existing.monto_cubierto) updates.monto_cubierto = Number(monto_cubierto) || 0;
    if (monto_recibido != null && existing.monto_recibido == null) updates.monto_recibido = Number(monto_recibido) || 0;
    if (facturable === false && existing.facturable !== false) updates.facturable = false;
    if (es_prueba === true && existing.es_prueba !== true) updates.es_prueba = true;
    if (cupon_codigo && !existing.cupon_codigo) updates.cupon_codigo = cupon_codigo;

    const wasConfirmed = existing.estado === "confirmado";
    const isReembolsado = estado === "reembolsado";
    const isUpgrade = !wasConfirmed && estado === "confirmado";

    if (isReembolsado) {
      updates.estado = "reembolsado";
    } else if (isUpgrade) {
      updates.estado = "confirmado";
      updates.confirmado_por = confirmado_por || existing.confirmado_por || "";
      updates.fecha_pago = fecha_pago || existing.fecha_pago || nowISO;
    }

    if (Object.keys(updates).length > 0) {
      await sr.entities.Pago.update(existing.id, updates);
    }

    // Si pasó a confirmado o reembolsado, derivar
    // Re-derivar si: subió a confirmado, hubo reembolso, O si se acaba de
    // enlazar un order_id/cotizacion_id a un Pago que ya estaba confirmado
    // (caso: webhook confirma antes de que registrarPagoCliente enlace la orden).
    const needsDerive = isUpgrade || isReembolsado ||
      ((updates.order_id || updates.cotizacion_id) && wasConfirmed);
    if (needsDerive) {
      await derivarEstadoPago(base44, {
        order_id: updates.order_id || existing.order_id,
        cotizacion_id: updates.cotizacion_id || existing.cotizacion_id,
      });
    }
    return { pago_id: existing.id, created: false, updated: Object.keys(updates) };
  }

  // CREAR nuevo Pago
  const pago = await sr.entities.Pago.create({
    order_id,
    cotizacion_id,
    client_email: normEmail,
    concepto,
    monto: montoTotal,
    monto_recibido: montoRecibido,
    monto_cubierto: montoCubierto,
    facturable,
    es_prueba,
    cupon_codigo,
    metodo,
    referencia,
    estado,
    confirmado_por: estado === "confirmado" ? confirmado_por : "",
    notas,
    fecha_pago: fecha_pago || (estado === "confirmado" ? nowISO : ""),
  });

  if (estado === "confirmado") {
    await derivarEstadoPago(base44, { order_id, cotizacion_id });
  }
  return { pago_id: pago.id, created: true };
}

// ------------------------------------------------------------
// derivarEstadoPago — recalcula Cotizacion.anticipo_status y
// ServiceOrder.payment_status desde los Pagos confirmados.
// ADITIVO: solo upgrade (pagado), nunca downgrade salvo reembolso.
// Dispara onOrderPaid una sola vez (idempotente por LedgerEntry).
// ------------------------------------------------------------
export async function derivarEstadoPago(base44, { order_id, cotizacion_id }) {
  const sr = base44.asServiceRole;
  const results = { order: null, cotizacion: null, onOrderPaidTriggered: false };

  // ── Derivar ServiceOrder.payment_status ──
  if (order_id) {
    const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
    if (order) {
      const total = Number(order.total_price) || 0;
      const pagos = await sr.entities.Pago.filter({ order_id, estado: "confirmado" }).catch(() => []);
      const reembolsados = await sr.entities.Pago.filter({ order_id, estado: "reembolsado" }).catch(() => []);
      const sumConfirmado = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0);
      const hasReembolso = (reembolsados || []).length > 0;
      const currentStatus = order.payment_status;

      const shouldBePagado = total > 0 && sumConfirmado >= total;

      if (shouldBePagado && currentStatus !== "pagado") {
        // Upgrade a pagado
        await sr.entities.ServiceOrder.update(order_id, { payment_status: "pagado" });
        results.order = { from: currentStatus, to: "pagado" };
        // PRUEBA: órdenes de prueba (cupón TEST/PRUEBA) NO disparan onOrderPaid
        // (no ledger, no notificación al admin, no aprendizaje BIDAI).
        const esPrueba = !!order.es_prueba || (pagos || []).some(p => p.es_prueba);
        if (esPrueba) {
          results.skipped_prueba = true;
        } else {
          // Trigger onOrderPaid (idempotente: solo si no hay LedgerEntry ya)
          const existingLedger = await sr.entities.LedgerEntry.filter({ order_id }).catch(() => []);
          if (!existingLedger || existingLedger.length === 0) {
            try {
              await sr.functions.invoke("onOrderPaid", { event: { type: "payment.succeeded" }, data: order });
              results.onOrderPaidTriggered = true;
            } catch (e) { /* no bloqueante */ }
          }
        }
      } else if (!shouldBePagado && currentStatus === "pagado" && hasReembolso) {
        // Downgrade solo por reembolso explícito
        await sr.entities.ServiceOrder.update(order_id, { payment_status: "pendiente" });
        results.order = { from: "pagado", to: "pendiente", reason: "reembolso" };
      }
    }
  }

  // ── Derivar Cotizacion.anticipo_status ──
  if (cotizacion_id) {
    const cot = await sr.entities.Cotizacion.get(cotizacion_id).catch(() => null);
    if (cot) {
      const anticipoAmount = Number(cot.anticipo_amount) || 0;
      const pagosAnticipo = await sr.entities.Pago.filter({
        cotizacion_id, concepto: "anticipo", estado: "confirmado"
      }).catch(() => []);
      const sumAnticipo = pagosAnticipo.reduce((s, p) => s + (Number(p.monto) || 0), 0);

      if (anticipoAmount > 0 && sumAnticipo >= anticipoAmount && cot.anticipo_status !== "pagado") {
        await sr.entities.Cotizacion.update(cotizacion_id, { anticipo_status: "pagado" });
        results.cotizacion = { from: cot.anticipo_status, to: "pagado" };
      }
    }
  }

  return results;
}

// ------------------------------------------------------------
// getSaldo — calcula total, pagado confirmado y saldo pendiente
// para una orden o cotización. Devuelve también la lista de pagos.
// ------------------------------------------------------------
export async function getSaldo(base44, { order_id, cotizacion_id }) {
  const sr = base44.asServiceRole;
  let total = 0;
  let pagos = [];

  if (order_id) {
    const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
    if (order) {
      total = Number(order.total_price) || 0;
      pagos = await sr.entities.Pago.filter({ order_id }).catch(() => []);
    }
  } else if (cotizacion_id) {
    const cot = await sr.entities.Cotizacion.get(cotizacion_id).catch(() => null);
    if (cot) {
      total = Number(cot.total) || 0;
      pagos = await sr.entities.Pago.filter({ cotizacion_id }).catch(() => []);
    }
  }

  const pagado = (pagos || [])
    .filter(p => p.estado === "confirmado")
    .reduce((s, p) => s + (Number(p.monto) || 0), 0);

  return {
    total,
    pagado_confirmado: pagado,
    saldo_pendiente: Math.max(0, total - pagado),
    pagos: (pagos || []).map(p => ({
      id: p.id,
      concepto: p.concepto,
      monto: p.monto,
      monto_recibido: p.monto_recibido,
      monto_cubierto: p.monto_cubierto,
      metodo: p.metodo,
      facturable: p.facturable,
      es_prueba: p.es_prueba,
      cupon_codigo: p.cupon_codigo,
      estado: p.estado,
      fecha_pago: p.fecha_pago,
      referencia: p.referencia,
      confirmado_por: p.confirmado_por,
      notas: p.notas,
    })),
  };
}
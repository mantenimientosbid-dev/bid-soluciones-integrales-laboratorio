import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { getSaldo, normalizeEmail } from '../../shared/pagoSource.js';

// ============================================================
// getSaldoOrden — devuelve el saldo real de una orden o
// cotización: total, pagado confirmado, saldo pendiente, y
// la lista de pagos. Verifica ownership (cliente o admin).
// ============================================================
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) {
      return Response.json({ error: "Autenticación requerida" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { order_id, cotizacion_id } = body;
    if (!order_id && !cotizacion_id) {
      return Response.json({ error: "Falta order_id o cotizacion_id" }, { status: 400 });
    }

    // Verificar ownership
    if (order_id) {
      const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id).catch(() => null);
      if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
      const normOrder = normalizeEmail(order.client_email);
      const normUser = normalizeEmail(user.email);
      if (normOrder !== normUser && user.role !== "admin") {
        return Response.json({ error: "No autorizado" }, { status: 403 });
      }
    }
    if (cotizacion_id) {
      const cot = await base44.asServiceRole.entities.Cotizacion.get(cotizacion_id).catch(() => null);
      if (!cot) return Response.json({ error: "Cotización no encontrada" }, { status: 404 });
      const normCot = normalizeEmail(cot.client_email);
      const normUser = normalizeEmail(user.email);
      const owns = (cot.accepted_by_user_id && cot.accepted_by_user_id === user.id) || (normCot === normUser);
      if (!owns && user.role !== "admin") {
        return Response.json({ error: "No autorizado" }, { status: 403 });
      }
    }

    const saldo = await getSaldo(base44, { order_id, cotizacion_id });
    return Response.json(saldo);
  } catch (error) {
    return Response.json({ error: error.message || "Error al consultar saldo" }, { status: 500 });
  }
}
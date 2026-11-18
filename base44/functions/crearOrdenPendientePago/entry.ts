import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { normalizeEmail } from '../../shared/pagoSource.js';

// ============================================================
// crearOrdenPendientePago — crea la ServiceOrder ANTES de cobrar
// (VÍA A del requerimiento). La orden nace en estado "solicitado"
// con payment_status "pendiente". El order_id se pasa en la
// metadata del PaymentIntent, así el webhook SIEMPRE encuentra
// la orden y el Pago nunca queda huérfano.
// Si el pago nunca se completa, la orden queda como no pagada
// (se puede limpiar después). Al confirmarse el pago, el webhook
// (via derivarEstadoPago) sube payment_status a "pagado".
// ============================================================
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) {
      return Response.json({ error: 'Autenticación requerida' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const {
      client_phone, client_whatsapp, service_address, service_date, service_time,
      services, extra_materials_selected, total_tokens, total_price, notes, package_info,
    } = body;

    if (!service_address || !service_date) {
      return Response.json({ error: 'Dirección y fecha requeridas' }, { status: 400 });
    }
    if (!Array.isArray(services) || services.length === 0) {
      return Response.json({ error: 'Selecciona al menos un servicio' }, { status: 400 });
    }

    const sr = base44.asServiceRole;

    // Crear orden en estado pendiente de pago
    const order = await sr.entities.ServiceOrder.create({
      client_email: user.email,
      client_name: user.full_name || '',
      client_phone: client_phone || '',
      client_whatsapp: client_whatsapp || '',
      service_address,
      service_date,
      service_time: service_time || '',
      services,
      extra_materials_selected: extra_materials_selected || [],
      total_tokens: total_tokens || 0,
      total_price: Number(total_price) || 0,
      status: 'solicitado',
      payment_method: 'tarjeta',
      payment_status: 'pendiente',
      notes: notes || (package_info ? `Paquete: ${package_info}` : undefined),
    });

    // Notificar al técnico (no bloqueante)
    try {
      await sr.functions.invoke('notifyTechnicianOnOrder', { order });
    } catch (_) { /* no bloqueante */ }

    return Response.json({ order_id: order.id, payment_status: 'pendiente' });
  } catch (error) {
    return Response.json({ error: error.message || 'Error al crear orden' }, { status: 500 });
  }
});
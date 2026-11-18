import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const APP_DOMAIN = APP_BASE_URL;
const MAPS_KEY = Deno.env.get("GOOGLE_MAPS_API_KEY");

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

async function geocodeAddress(address) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${MAPS_KEY}`;
  const res = await fetch(url);
  const data = await res.json();
  const loc = data.results?.[0]?.geometry?.location;
  return loc ? { lat: loc.lat, lng: loc.lng } : null;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Support both entity automation payload { data } and direct call { order }
    const body = await req.json();
    const order = body.data || body.order;

    if (!order?.id) return Response.json({ error: "No order" }, { status: 400 });

    // 1. Geocode address if needed
    let serviceLat = order.service_lat;
    let serviceLng = order.service_lng;
    if (!serviceLat && order.service_address) {
      const coords = await geocodeAddress(order.service_address);
      if (coords) {
        serviceLat = coords.lat;
        serviceLng = coords.lng;
        await base44.asServiceRole.entities.ServiceOrder.update(order.id, {
          service_lat: coords.lat,
          service_lng: coords.lng,
        });
      }
    }

    // 2. Find matching technicians by specialty
    const serviceCategories = (order.services || []).map(s => (s.service_name || "").toLowerCase());
    const allTechs = await base44.asServiceRole.entities.Technician.filter({ active: true });

    let matchingTechs = allTechs.filter(t => {
      if (!t.specialties?.length) return true;
      return t.specialties.some(sp =>
        serviceCategories.some(cat => cat.includes(sp.toLowerCase()) || sp.toLowerCase().includes(cat))
      );
    });

    if (matchingTechs.length === 0) matchingTechs = allTechs;

    // 3. Sort by distance if coords available
    if (serviceLat && serviceLng) {
      const withLocation = matchingTechs.filter(t => t.lat && t.lng);
      if (withLocation.length > 0) {
        matchingTechs = withLocation.sort((a, b) =>
          haversineKm(serviceLat, serviceLng, a.lat, a.lng) -
          haversineKm(serviceLat, serviceLng, b.lat, b.lng)
        );
      }
    }

    // 4. Build notification content — NO client personal info
    const servicesList = (order.services || [])
      .map(s => `• ${s.service_name}`)
      .join("\n");
    const orderRef = order.id.slice(-6).toUpperCase();

    const emailBody = `
🔧 NUEVA ORDEN DISPONIBLE — BID Soluciones Integrales

📋 Referencia: #${orderRef}

Servicios solicitados:
${servicesList}

📅 Fecha: ${order.service_date || "Por confirmar"}
🕐 Horario: ${order.service_time || "Por confirmar"}
📍 Zona: ${order.city || "Ver en el panel"}

➡️ Ingresa a tu panel para ver los detalles completos y confirmar tu disponibilidad:
${APP_DOMAIN}/bider/dashboard

Este es un mensaje automático de BID Soluciones Integrales.
Comunícate con nosotros si tienes dudas.
    `.trim();

    // 5. Notify top 3 closest technicians
    const techsToNotify = matchingTechs.slice(0, 3);
    const notified = [];

    for (const tech of techsToNotify) {
      if (!tech.email) continue;

      // Email
      await base44.asServiceRole.integrations.Core.SendEmail({
        to: tech.email,
        subject: `🔧 Nueva orden disponible #${orderRef} — ${order.service_date || ""} | BID`,
        body: emailBody,
        from_name: "BID Soluciones Integrales",
      });

      // In-app notification
      await base44.asServiceRole.entities.AdminNotification.create({
        title: `🔧 Nueva orden para ti — #${orderRef}`,
        message: `Servicios: ${(order.services || []).map(s => s.service_name).join(", ")} | ${order.service_date || ""} ${order.service_time || ""} | Zona: ${order.city || "ver panel"}`,
        type: "new_order",
        order_id: order.id,
        amount: order.total_price || 0,
        client_name: `Técnico: ${tech.name}`,
        read: false,
      });

      // WhatsApp message to technician (if phone available)
      if (tech.phone) {
        const waPhone = tech.phone.replace(/\D/g, "");
        const waText = encodeURIComponent(
          `🔧 BID Soluciones Integrales\n\n¡Hay una nueva orden disponible para ti!\n\n📋 Ref: #${orderRef}\n📅 Fecha: ${order.service_date || "Por confirmar"}\n🕐 Hora: ${order.service_time || "Por confirmar"}\n\nServicios:\n${(order.services || []).map(s => `• ${s.service_name}`).join("\n")}\n\n➡️ Ingresa a tu panel para confirmar:\n${APP_DOMAIN}/bider/dashboard`
        );
        // Store WhatsApp link in notification for admin to forward if needed
        await base44.asServiceRole.entities.AdminNotification.create({
          title: `💬 WhatsApp pendiente para ${tech.name} — #${orderRef}`,
          message: `https://wa.me/${waPhone}?text=${waText}`,
          type: "alert",
          order_id: order.id,
          client_name: `Técnico: ${tech.name}`,
          read: false,
        });
      }

      notified.push(tech.name);
    }

    // 6. Mark order as notified
    await base44.asServiceRole.entities.ServiceOrder.update(order.id, {
      technician_notified: true,
    });

    return Response.json({ success: true, notified_technicians: notified });
  } catch (error) {
    console.error("notifyTechnicianOnOrder error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});
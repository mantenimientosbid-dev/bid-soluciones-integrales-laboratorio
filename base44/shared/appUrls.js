// URL BASE canónica de PRODUCCIÓN.
// Todos los links que la app genera en correos, WhatsApp y notificaciones
// (bider, cliente, admin, arquitecto) deben construirse a partir de esta base.
// NUNCA uses bid.base44.app ni URLs de sandbox/preview en esos links.
export const APP_BASE_URL = "https://solucionesintegralesbid.com.mx";

// Construye una URL absoluta sobre el dominio publicado.
// path debe empezar con "/" (si se pasa sin "/", se le añade).
export function appUrl(path = "") {
  const p = path && !path.startsWith("/") ? "/" + path : path;
  return `${APP_BASE_URL}${p}`;
}

// Helper ÚNICO para armar el link ABSOLUTO de seguimiento de una orden
// (OrderTracking). Se usa en CORREOS y WhatsApp que le llegan al cliente.
// La página OrderTracking lee `?id=` — NUNCA `?orderId=`.
// Usa siempre el dominio de producción (appUrl).
export function orderTrackingUrl(orderId) {
  return appUrl("/OrderTracking?id=" + orderId);
}
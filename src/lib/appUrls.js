// Copia del helper de dominio para el CLIENTE (el navegador no puede cargar
// módulos de base44/shared). Mantener en sincronía con base44/shared/appUrls.js.
export const APP_BASE_URL = "https://solucionesintegralesbid.com.mx";

export function appUrl(path = "") {
  const p = path && !path.startsWith("/") ? "/" + path : path;
  return `${APP_BASE_URL}${p}`;
}

export function orderTrackingUrl(orderId) {
  return appUrl("/OrderTracking?id=" + orderId);
}
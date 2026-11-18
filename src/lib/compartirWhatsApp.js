// Helper ÚNICO para compartir por WhatsApp desde la app.
// Todos los botones de "compartir cotización / documento / ficha" deben usarlo.
//
// REGLAS (no negociables en móvil):
//  1. window.open se ejecuta de forma SÍNCRONA dentro del gesto del tap.
//     Nada de await/fetch/guardado antes — el navegador pierde la "user activation".
//  2. El link se arma con appUrl() (dominio real de producción), NUNCA window.location.origin.
//  3. Devuelve true si WhatsApp se abrió, false si el navegador lo bloqueó.
//     El llamador NO debe marcar nada como enviado si devuelve false.
//
import { appUrl as _appUrl } from "../../base44/shared/appUrls.js";

// Re-exportamos para que toda la app use un solo helper de dominio.
export const appUrl = _appUrl;

// Abre WhatsApp con un mensaje pre-escrito, de forma síncrona.
// phone: número en formato nacional (sin +52, solo dígitos). Si viene vacío, abre wa.me sin destino (elige destinatario).
// mensaje: texto plano (se codifica con encodeURIComponent).
// Devuelve true si window.open abrió una ventana, false si el navegador lo bloqueó.
export function abrirWhatsApp(phone, mensaje) {
  const p = (phone || "").replace(/\D/g, "");
  const base = p ? `https://wa.me/52${p}` : `https://wa.me/`;
  const sep = base.includes("?") ? "&" : "?";
  const url = `${base}${sep}text=${encodeURIComponent(mensaje || "")}`;
  let opened = null;
  try { opened = window.open(url, "_blank"); } catch (_) { opened = null; }
  return opened !== null;
}

// Construye el link público de una cotización sobre el dominio real.
export function linkCotizacion(token) {
  return token ? appUrl(`/cotizacion?token=${token}`) : appUrl("/cotizacion");
}
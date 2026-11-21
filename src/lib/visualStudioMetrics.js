// Conteo de solicitudes por tipo de BID Visual Studio AI.
//
// Solo cuenta cuántas veces se pidió cada cosa (archivos, estados de plan) para
// poder detectar bucles de consulta desde la consola del navegador
// (`window.__bidVisualRequests`). No registra credenciales, rutas privadas ni
// URLs firmadas.
const counters = new Map();

export function countRequest(kind) {
  const next = (counters.get(kind) || 0) + 1;
  counters.set(kind, next);
  if (typeof window !== "undefined") {
    window.__bidVisualRequests = Object.fromEntries(counters);
  }
  return next;
}

export function readRequestCounts() {
  return Object.fromEntries(counters);
}
// Cálculo de pagos del cliente — fuente única de verdad.
// Usado por MisPagos.jsx y ClientHomeDashboard.jsx para que el "Saldo por pagar"
// coincida siempre entre ambas vistas (PASO 4 — coherencia).
//
// Entrada: array de cotizaciones de getMyCotizaciones (fail-closed, ya acotado al user).
// Solo se consideran aceptadas con orden viva (las canceladas no generan saldo).

export function calcularResumenPagos(cotizaciones) {
  const aceptadas = (Array.isArray(cotizaciones) ? cotizaciones : []).filter(
    c => c.status === "aceptada" && c.order_status !== "cancelado"
  );
  const totalContratado = aceptadas.reduce((s, c) => s + (Number(c.total) || 0), 0);
  const totalPagado = aceptadas.reduce(
    (s, c) => s + (c.anticipo_status === "pagado" ? (Number(c.anticipo_amount) || 0) : 0),
    0
  );
  const saldoPorPagar = Math.max(0, totalContratado - totalPagado);
  const conAnticipoPendiente = aceptadas.some(c => c.anticipo_status === "pendiente" && (Number(c.anticipo_amount) || 0) > 0);
  return {
    aceptadas,
    totalContratado,
    totalPagado,
    saldoPorPagar,
    conAnticipoPendiente,
  };
}

export function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}

// Datos de contacto para pago por transferencia/SPEI (cómo se cobra hoy).
export const PAGO_CONTACTO = {
  whatsapp: "524461067045",
  whatsappDisplay: "+52 446 106 7045",
  email: "mantenimientosbid@gmail.com",
};
export function createPageUrl(pageName: string) {
    return '/' + pageName.replace(/ /g, '-');
}

// Helper ÚNICO para armar el link de seguimiento de una orden (OrderTracking).
// La página OrderTracking lee `?id=`. NUNCA uses `?orderId=` ni otros nombres:
// si no coincide, la página llega sin dato y queda en blanco.
// Usa este helper en todos los <Link to> internos de la app.
export function orderTrackingUrl(orderId: string) {
    return '/OrderTracking?id=' + orderId;
}
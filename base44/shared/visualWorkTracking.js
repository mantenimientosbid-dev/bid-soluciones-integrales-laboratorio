const CONFIRMED_ORDER = new Set(["confirmado", "tecnico_en_camino", "en_proceso", "esperando_confirmacion", "con_observaciones", "completado"]);

export function canTrackVisualWork(approval, order, workOrder) {
  if (approval?.status !== "aprobada" || approval.is_deleted) return false;
  if (order) return CONFIRMED_ORDER.has(order.status);
  return !!(workOrder?.actual_start || workOrder?.actual_end);
}

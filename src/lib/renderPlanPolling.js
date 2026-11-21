import { base44 } from "@/api/base44Client";

// Consulta el estado de un RenderPlan hasta que el trabajo quede resuelto.
//
// Solo un estado terminal del backend cuenta como terminado: "procesando"
// nunca se anuncia como listo. Cuando la respuesta es "completado", el backend
// ya guardó la imagen privada y actualizó la etapa, el plan y el trabajo.
// No llama a ningún proveedor ni reserva cuota: es una consulta.

const TERMINAL = ["completado", "error", "cancelado"];
const INTERVAL_MS = 4000;
const MAX_ATTEMPTS = 30;

export async function pollPlanStatus(planId, {
  isAlive = () => true,
  onProgress,
  intervalMs = INTERVAL_MS,
  maxAttempts = MAX_ATTEMPTS,
} = {}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
    if (!isAlive()) return { status: "abandonado" };

    const res = await base44.functions.invoke("renderPlanExecute", { action: "status", plan_id: planId });
    const data = res?.data ?? res;
    if (data?.error) throw new Error(data.detail || data.error);
    if (TERMINAL.includes(data.status)) return data;

    onProgress?.(attempt);
  }

  return { status: "sin_confirmar" };
}
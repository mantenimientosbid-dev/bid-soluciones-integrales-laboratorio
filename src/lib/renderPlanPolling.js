import { base44 } from "@/api/base44Client";
import { retryAfterMs } from "@/lib/retryAfter";
import { countRequest } from "@/lib/visualStudioMetrics";

// Consulta el estado de un RenderPlan hasta que el trabajo quede resuelto.
//
// Solo un estado terminal del backend cuenta como terminado: "procesando"
// nunca se anuncia como listo. Cuando la respuesta es "completado", el backend
// ya guardó la imagen privada y actualizó la etapa, el plan y el trabajo.
// No llama a ningún proveedor ni reserva cuota: es una consulta.
//
// El intervalo crece con jitter y respeta el "Retry after" del servidor: una
// consulta por etapa cada pocos segundos, nunca un bucle de reintentos.

const TERMINAL = ["completado", "error", "cancelado"];
const BASE_MS = 4000;
const MAX_MS = 20000;
const MAX_ATTEMPTS = 24;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withJitter = (ms) => ms + Math.floor(Math.random() * 600);

export async function pollPlanStatus(planId, {
  isAlive = () => true,
  onProgress,
  onRateLimit,
  baseMs = BASE_MS,
  maxAttempts = MAX_ATTEMPTS,
} = {}) {
  let delay = baseMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    await sleep(withJitter(delay));
    if (!isAlive()) return { status: "abandonado" };

    try {
      countRequest("estado_plan");
      const res = await base44.functions.invoke("renderPlanExecute", { action: "status", plan_id: planId });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      if (TERMINAL.includes(data.status)) return data;
      onProgress?.(attempt);
    } catch (error) {
      const wait = retryAfterMs(error);
      if (!wait) throw error;
      // Límite de consultas: se espera lo indicado y se sigue, sin multiplicar
      // solicitudes. Si el llamador lo pide, se detiene el sondeo.
      onRateLimit?.(wait);
      if (onRateLimit) return { status: "pausado", retry_after_ms: wait };
      await sleep(wait);
    }

    delay = Math.min(Math.round(delay * 1.5), MAX_MS);
  }

  return { status: "sin_confirmar" };
}
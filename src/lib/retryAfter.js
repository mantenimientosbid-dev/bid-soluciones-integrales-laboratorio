// Espera pedida por el servidor cuando se agota un límite de consultas.
// Se respeta el "Retry after Ns" que devuelve el backend; si no viene, se usa
// un margen corto. Nunca se reintenta en bucle: el llamador decide qué hacer
// con la espera (pausar la secuencia o reprogramar una única consulta).
export function retryAfterMs(error) {
  const status = error?.response?.status ?? error?.status;
  const message = String(
    error?.response?.data?.detail || error?.response?.data?.error || error?.message || "",
  );
  const match = message.match(/retry after (\d+)\s*s/i);
  if (match) return Math.min(60000, Math.max(1000, Number(match[1]) * 1000));
  if (status === 429 || /rate limit/i.test(message)) return 15000;
  return 0;
}

export const isRateLimit = (error) => retryAfterMs(error) > 0;
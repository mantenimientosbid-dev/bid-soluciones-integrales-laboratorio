import { useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { retryAfterMs } from "@/lib/retryAfter";
import { countRequest } from "@/lib/visualStudioMetrics";

// Reanuda la consulta de las etapas que quedaron generándose en el motor.
//
// No envía nada ni reserva cuota: solo consulta el estado de planes ya
// enviados, una consulta a la vez y con espera entre ellas. Se detiene al llegar
// a un estado terminal, al desmontar el componente o al agotar el máximo de
// rondas. Así una etapa que sigue en el motor se resuelve sin recargar la
// página y sin repetir generaciones ya completadas.

const START_DELAY_MS = 4000;
const INTERVAL_MS = 8000;
const MAX_ROUNDS = 30;

export function useRenderResume({ plans, enabled, onSettled }) {
  const ids = (plans || [])
    .filter((plan) => plan?.in_flight || (plan?.execution_job_id && plan.execution_status === "ejecutando"))
    .map((plan) => plan.id);
  const signature = ids.join("|");

  const settled = useRef(onSettled);
  settled.current = onSettled;

  useEffect(() => {
    if (!enabled || !signature) return undefined;

    const queue = signature.split("|");
    let alive = true;
    let timer = null;
    let round = 0;

    const step = async (index) => {
      if (!alive || round >= MAX_ROUNDS) return;
      const planId = queue[index % queue.length];
      if (index % queue.length === 0) round += 1;

      try {
        countRequest("estado_plan");
        const res = await base44.functions.invoke("renderPlanExecute", {
          action: "status",
          plan_id: planId,
        });
        const data = res?.data ?? res;
        if (data?.status && !["procesando", "en_cola"].includes(data.status)) {
          settled.current?.();
          return;
        }
      } catch (error) {
        const wait = retryAfterMs(error);
        if (wait) {
          timer = setTimeout(() => step(index), wait);
          return;
        }
      }

      timer = setTimeout(() => step(index + 1), INTERVAL_MS);
    };

    timer = setTimeout(() => step(0), START_DELAY_MS);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [signature, enabled]);
}

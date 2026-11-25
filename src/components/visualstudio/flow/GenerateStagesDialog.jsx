import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pollPlanStatus } from "@/lib/renderPlanPolling";
import { retryAfterMs } from "@/lib/retryAfter";
import { executableVisualPlans } from "@/lib/visualProcess";

// Confirmación de generación de las etapas seleccionadas.
// Cada etapa se ejecuta con su RenderPlan ya compilado: el backend valida
// permisos, cuota y aprobación. Este diálogo no decide nada por su cuenta.
//
// Una etapa solo se anuncia como generada cuando el backend confirma que la
// imagen quedó guardada y vinculada. Mientras el trabajo sigue en el motor se
// consulta su estado; una etapa con problema no detiene a las demás.
export default function GenerateStagesDialog({ open, onClose, plans = [], onDone, onStageUpdate }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const alive = useRef(true);
  const running = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!open) {
      setAttempted(false);
      setError("");
    }
  }, [open]);

  const pending = executableVisualPlans(plans, plans.map((plan) => plan.stage_id));

  const run = async () => {
    if (running.current || attempted || !pending.length) return;
    running.current = true;
    setAttempted(true);
    setBusy(true);
    setError("");
    const summary = { total: pending.length, completed: 0, failed: 0, pending: 0, paused: false };

    for (let index = 0; index < pending.length; index += 1) {
      if (!alive.current) break;
      const plan = pending[index];
      setProgress(`Imagen ${index + 1} de ${pending.length} · ${plan.stage_name}`);

      let data = null;
      try {
        const res = await base44.functions.invoke("renderPlanExecute", {
          action: "execute",
          plan_id: plan.id,
        });
        data = res?.data ?? res;
        if (data?.error) throw new Error(data.detail || data.error);
      } catch (e) {
        const wait = retryAfterMs(e);
        if (wait) {
          // Límite de consultas: la secuencia se pausa en lugar de insistir.
          summary.paused = true;
          setError(
            `Límite de consultas alcanzado. La secuencia quedó pausada: espera ${Math.ceil(wait / 1000)} s y vuelve a generar. Las etapas ya completadas no se repiten.`,
          );
          onStageUpdate?.(plan.stage_id);
          break;
        }
        summary.failed += 1;
        setError("Algunas imágenes siguen pendientes. Puedes volver a intentarlo desde Etapas.");
        onStageUpdate?.(plan.stage_id);
        continue;
      }

      // La etapa ya quedó "generando" en el backend: se refleja de inmediato.
      onStageUpdate?.(plan.stage_id);

      if (["procesando", "en_cola", "ejecutando"].includes(data.status)) {
        try {
          data = await pollPlanStatus(plan.id, {
            isAlive: () => alive.current,
            // Un límite de consultas detiene el sondeo: no se insiste en bucle.
            onRateLimit: () => {},
          });
        } catch (e) {
          const wait = retryAfterMs(e);
          if (wait) {
            summary.paused = true;
            setError(
              `Límite de consultas al consultar el motor. La secuencia quedó pausada: espera ${Math.ceil(wait / 1000)} s y vuelve a consultar. No se reenvió ninguna inferencia.`,
            );
            onStageUpdate?.(plan.stage_id);
            break;
          }
          summary.failed += 1;
          setError("Algunas imágenes siguen pendientes. Puedes volver a intentarlo desde Etapas.");
          onStageUpdate?.(plan.stage_id);
          continue;
        }
      }

      if (data.status === "pausado") {
        summary.paused = true;
        setError(
          `Límite de consultas al consultar el motor. La secuencia quedó pausada: espera ${Math.ceil((data.retry_after_ms || 15000) / 1000)} s y vuelve a consultar. No se reenvió ninguna inferencia.`,
        );
        break;
      }

      if (data.status === "completado" && (data.image_uri || data.image_ready)) {
        summary.completed += 1;
      } else if (data.status === "sin_confirmar" || data.status === "abandonado") {
        summary.pending += 1;
        setError("Hay imágenes en proceso. Consulta su estado en Etapas.");
      } else {
        summary.failed += 1;
        setError("Algunas imágenes siguen pendientes. Puedes volver a intentarlo desde Etapas.");
      }

      onStageUpdate?.(plan.stage_id);
    }

    onDone?.(summary);
    running.current = false;
    setBusy(false);
    setProgress("");
    if (!summary.failed && !summary.pending && !summary.paused) onClose?.();
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && !running.current && onClose?.()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Generar imágenes de las etapas</DialogTitle>
          <DialogDescription>
            {pending.length === 1 ? "Se generará 1 imagen pendiente." : `Se generarán ${pending.length} imágenes pendientes.`}
            {" Cada imagen consume una generación."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm text-slate-700">
          {progress && <p role="status">{progress}</p>}
          {error && (
            <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-sm text-amber-900">{error}</div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="min-h-11 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-700 disabled:opacity-50"
            >
              {attempted ? "Cerrar" : "Cancelar"}
            </button>
            {!attempted && <button
              type="button"
              onClick={run}
              disabled={busy || !pending.length}
              className="flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "#013144" }}
            >
              {pending.length === 1 ? "Generar 1 imagen" : `Generar ${pending.length} imágenes`}
            </button>}
            {busy && <Loader2 className="size-4 animate-spin self-center" aria-hidden="true" />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

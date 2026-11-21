import React, { useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pollPlanStatus } from "@/lib/renderPlanPolling";
import { retryAfterMs } from "@/lib/retryAfter";
import { PROVIDER_LABELS } from "./labels";

// Confirmación de generación de las etapas seleccionadas.
// Cada etapa se ejecuta con su RenderPlan ya compilado: el backend valida
// permisos, cuota y aprobación. Este diálogo no decide nada por su cuenta.
//
// Una etapa solo se anuncia como generada cuando el backend confirma que la
// imagen quedó guardada y vinculada. Mientras el trabajo sigue en el motor se
// consulta su estado; una etapa con problema no detiene a las demás.
export default function GenerateStagesDialog({ open, onClose, plans = [], quota, onDone, onStageUpdate }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const pending = plans.filter((plan) => !plan.result_image_uri && plan.execution_status !== "completado");
  const providers = [...new Set(pending.map((plan) => plan.provider_id))]
    .map((provider) => PROVIDER_LABELS[provider] || provider)
    .join(", ");
  const estimated = pending.reduce((sum, plan) => sum + (Number(plan.estimated_cost) || 0), 0);

  const detailOf = (e) => e?.response?.data?.detail || e?.response?.data?.error
    || e?.message || "No se pudo generar la etapa.";

  const run = async () => {
    setBusy(true);
    setError("");
    const summary = { total: pending.length, completed: 0, failed: 0, pending: 0, paused: false };

    for (let index = 0; index < pending.length; index += 1) {
      if (!alive.current) break;
      const plan = pending[index];
      setProgress(`Etapa ${plan.stage_order}: ${plan.stage_name}`);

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
        setError(`${plan.stage_name}: ${detailOf(e)}`);
        onStageUpdate?.(plan.stage_id);
        continue;
      }

      // La etapa ya quedó "generando" en el backend: se refleja de inmediato.
      onStageUpdate?.(plan.stage_id);

      if (data.status === "procesando") {
        setProgress(`Etapa ${plan.stage_order}: generando en el motor…`);
        try {
          data = await pollPlanStatus(plan.id, {
            isAlive: () => alive.current,
            onProgress: (attempt) => setProgress(
              `Etapa ${plan.stage_order}: esperando al motor (consulta ${attempt})`,
            ),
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
          setError(`${plan.stage_name}: ${detailOf(e)}`);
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

      if (data.status === "completado" && data.image_uri) {
        summary.completed += 1;
      } else if (data.status === "sin_confirmar" || data.status === "abandonado") {
        summary.pending += 1;
        setError(`${plan.stage_name}: el trabajo sigue en el motor. Consulta el plan más tarde: no se reenviará solo.`);
      } else {
        summary.failed += 1;
        setError(`${plan.stage_name}: ${data.error || "la generación no terminó correctamente."}`);
      }

      onStageUpdate?.(plan.stage_id);
    }

    onDone?.(summary);
    setBusy(false);
    setProgress("");
    if (!summary.failed && !summary.pending && !summary.paused) onClose?.();
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && !busy && onClose?.()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Generar etapas</DialogTitle></DialogHeader>
        <div className="space-y-2 text-xs text-gray-700">
          <p>
            Se generarán <strong>{pending.length}</strong> etapa(s) con el plan ya calculado.
          </p>
          <p>Proveedor: {providers || "—"}</p>
          <p>
            Costo estimado: {estimated ? `${estimated.toFixed(4)} USD` : "no disponible"}
          </p>
          <p>
            Generaciones restantes: {quota?.available === null || quota?.available === undefined ? "sin tope" : quota.available}
          </p>
          <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Las etapas se generan una por una y cada una consume una generación. Las etapas existentes no se vuelven a generar.
          </p>
          {progress && <p className="text-[10px] text-gray-500">{progress}</p>}
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[11px] text-red-700">{error}</div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 text-gray-600 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={run}
              disabled={busy || !pending.length}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50"
              style={{ backgroundColor: "#013144" }}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Generar
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
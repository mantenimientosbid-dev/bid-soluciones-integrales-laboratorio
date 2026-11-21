import React, { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PROVIDER_LABELS } from "./labels";

// Confirmación de generación de las etapas seleccionadas.
// Cada etapa se ejecuta con su RenderPlan ya compilado: el backend valida
// permisos, cuota y aprobación. Este diálogo no decide nada por su cuenta.
export default function GenerateStagesDialog({ open, onClose, plans = [], quota, onDone }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const pending = plans.filter((plan) => !plan.result_image_uri && plan.execution_status !== "completado");
  const providers = [...new Set(pending.map((plan) => plan.provider_id))]
    .map((provider) => PROVIDER_LABELS[provider] || provider)
    .join(", ");
  const estimated = pending.reduce((sum, plan) => sum + (Number(plan.estimated_cost) || 0), 0);

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      for (let index = 0; index < pending.length; index += 1) {
        const plan = pending[index];
        setProgress(`Etapa ${plan.stage_order} de ${pending.length}: ${plan.stage_name}`);
        const res = await base44.functions.invoke("renderPlanExecute", {
          action: "execute",
          plan_id: plan.id,
        });
        const data = res?.data ?? res;
        if (data?.error) throw new Error(data.detail || data.error);
      }
      onDone?.();
      onClose?.();
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudieron generar las etapas.");
    } finally {
      setBusy(false);
      setProgress("");
    }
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
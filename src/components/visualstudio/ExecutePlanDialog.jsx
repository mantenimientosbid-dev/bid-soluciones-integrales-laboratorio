import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, Play, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Confirmación y progreso de la ejecución de UN RenderPlan (una etapa).
// Consume una unidad de la cuota global por cada generación enviada.

const PROVIDER_LABELS = {
  base44_native: "Motor Base44",
  replicate_api: "Replicate",
  comfyui_self_hosted: "ComfyUI",
};

const OPERATION_LABELS = {
  remove: "Eliminar",
  finish: "Acabados",
  construct: "Construir",
  repair: "Reparar",
};

const MAX_POLLS = 30;

export default function ExecutePlanDialog({ open, plan, quota, onClose, onDone }) {
  const [phase, setPhase] = useState("confirm");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const timer = useRef(null);
  const alive = useRef(true);

  useEffect(() => () => {
    alive.current = false;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (open) {
      setPhase("confirm");
      setError("");
      setProgress("");
    }
    if (timer.current) clearTimeout(timer.current);
  }, [open, plan?.id]);

  const poll = (planId, attempt = 0) => {
    timer.current = setTimeout(async () => {
      if (!alive.current) return;
      try {
        const res = await base44.functions.invoke("renderPlanExecute", { action: "status", plan_id: planId });
        const data = res?.data ?? res;
        if (data?.error) throw new Error(data.detail || data.error);
        if (data.status === "completado") {
          setPhase("done");
          setProgress("");
          onDone?.(data);
          return;
        }
        if (data.status === "error" || data.status === "cancelado") {
          setError(data.error || "La generación no terminó correctamente.");
          setPhase("error");
          return;
        }
        if (attempt + 1 >= MAX_POLLS) {
          setError("El trabajo sigue en el proveedor. Cierra esta ventana y consulta el plan más tarde: no se reenviará solo.");
          setPhase("error");
          return;
        }
        setProgress(`Trabajo en el proveedor · consulta ${attempt + 1}`);
        poll(planId, attempt + 1);
      } catch (e) {
        setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo consultar el trabajo.");
        setPhase("error");
      }
    }, 4000);
  };

  const run = async () => {
    if (!plan?.id) return;
    setPhase("running");
    setError("");
    setProgress("Reservando cuota y enviando al motor…");
    try {
      const res = await base44.functions.invoke("renderPlanExecute", { action: "execute", plan_id: plan.id });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      if (data.status === "procesando") {
        setProgress("Trabajo enviado. Consultando el resultado…");
        poll(plan.id);
        return;
      }
      if (data.status === "completado") {
        setPhase("done");
        setProgress("");
        onDone?.(data);
        return;
      }
      setPhase("done");
      onDone?.(data);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo ejecutar el plan.");
      setPhase("error");
    }
  };

  if (!plan) return null;

  const costKnown = typeof plan.estimated_cost === "number";
  const available = quota?.available;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose?.()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Ejecutar etapa</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 text-xs text-gray-700">
          <p className="font-bold text-gray-900">
            E{plan.stage_order} · {plan.stage_name}
          </p>
          <div className="rounded-lg bg-[#F8FAFC] border border-gray-200 p-2 space-y-1 text-[10px]">
            <p><strong>Operación:</strong> {OPERATION_LABELS[plan.operation] || plan.operation}</p>
            <p><strong>Proveedor:</strong> {PROVIDER_LABELS[plan.provider_id] || plan.provider_id}</p>
            <p><strong>Modelo:</strong> {plan.model_id || "automático"}</p>
            <p>
              <strong>Costo:</strong>{" "}
              {costKnown ? `${plan.estimated_cost} USD estimado` : "desconocido (el proveedor no declara precio)"}
            </p>
            <p>
              <strong>Cuota del mes:</strong>{" "}
              {quota
                ? `${quota.used} de ${quota.max}${available === null ? " · sin tope" : ` · ${available} disponible(s)`}`
                : "consultando…"}
            </p>
          </div>

          <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Se enviará una generación real y consumirá <strong>una unidad</strong> de la cuota global.
            La estimación no es un importe facturado.
          </p>

          {phase === "running" && (
            <div className="flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-200 p-2 text-[10px] text-blue-800">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{progress || "Generando…"}</span>
            </div>
          )}

          {phase === "done" && (
            <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2 text-[10px] text-emerald-800">
              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>Etapa generada. La imagen ya está vinculada al plan y aparece en el timeline.</span>
            </div>
          )}

          {phase === "error" && (
            <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-2 text-[10px] text-red-700">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 text-gray-600"
            >
              {phase === "done" ? "Cerrar" : "Cancelar"}
            </button>
            {phase !== "done" && (
              <button
                type="button"
                onClick={run}
                disabled={phase === "running"}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#013144" }}
              >
                {phase === "running"
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : phase === "error"
                    ? <X className="w-3.5 h-3.5" />
                    : <Play className="w-3.5 h-3.5" />}
                {phase === "running" ? "Generando…" : phase === "error" ? "Reintentar" : "Ejecutar etapa"}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ChevronDown, Loader2, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Propiedades de cada etapa de la secuencia: qué elementos están presentes,
// cuáles se ven y cuáles quedan ocultos. Permite reordenar solo cuando las
// dependencias obligatorias lo permiten y marcar etapas para regenerar (sin
// generar nada todavía).
export default function StageProperties({ sequence, stages = [], onChanged }) {
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const { data: states } = useQuery({
    queryKey: ["scene-states", sequence?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke("visualSceneEngine", { action: "states", sequence_id: sequence.id });
      return res?.data ?? res;
    },
    enabled: !!sequence?.id,
  });

  const stateByOrder = useMemo(() => {
    const map = new Map();
    (states?.stages || []).forEach((state) => map.set(Number(state.stage_order), state));
    return map;
  }, [states]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
    queryClient.invalidateQueries({ queryKey: ["scene-states"] });
    onChanged?.();
  };

  const reorder = async (stage, direction) => {
    setError("");
    setBusyId(stage.id);
    try {
      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "reorder_stage",
        stage_id: stage.id,
        direction,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      refresh();
    } catch (e) {
      const violations = e?.response?.data?.violations;
      setError(
        violations?.length
          ? violations.map((v) => v.message).join(" ")
          : e?.response?.data?.error || e?.message || "No se pudo reordenar la etapa.",
      );
    } finally {
      setBusyId("");
    }
  };

  const togglePending = async (stage) => {
    setError("");
    setBusyId(stage.id);
    try {
      await base44.entities.VisualStage.update(stage.id, { pending_render: !stage.pending_render });
      refresh();
    } catch (e) {
      setError(e?.message || "No se pudo marcar la etapa.");
    } finally {
      setBusyId("");
    }
  };

  if (!stages.length) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Editor de etapas</p>

      {stages.map((stage, index) => {
        const state = stateByOrder.get(Number(stage.stage_order));
        const open = openId === stage.id;
        const pending = !!stage.pending_render;
        return (
          <div key={stage.id} className="rounded-xl border border-gray-200 bg-white">
            <button
              type="button"
              onClick={() => setOpenId(open ? "" : stage.id)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left"
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-gray-400">{stage.stage_order}</span>
                  <span className="text-[11px] font-bold text-gray-800 truncate">{stage.stage_name}</span>
                </span>
                <span className="flex items-center gap-1 mt-0.5">
                  {stage.stale && (
                    <span className="px-1.5 py-0.5 rounded-full text-[8px] font-bold bg-amber-100 text-amber-800">Desactualizada</span>
                  )}
                  {pending && (
                    <span className="px-1.5 py-0.5 rounded-full text-[8px] font-bold bg-blue-100 text-blue-800">Para regenerar</span>
                  )}
                  {state && (
                    <span className="text-[9px] text-gray-500">
                      {state.visible?.length || 0} visibles · {state.hidden?.length || 0} ocultos
                    </span>
                  )}
                </span>
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-gray-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>

            {open && (
              <div className="px-2.5 pb-2.5 space-y-2 border-t border-gray-100 pt-2">
                {stage.stage_description && (
                  <p className="text-[10px] leading-snug text-gray-600">{stage.stage_description}</p>
                )}

                <p className="text-[9px] text-gray-400">
                  {sequence?.system_label} · v{sequence?.system_version || 1}
                  {stage.stage_key ? ` · ${stage.stage_key}` : ""}
                </p>

                {state && (
                  <div className="space-y-1">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">Presencia física ({state.present?.length || 0})</p>
                    <p className="text-[10px] text-gray-600 leading-snug">
                      {(state.present || []).map((e) => e.label).join(", ") || "Sin elementos registrados"}
                    </p>
                    {state.hidden?.length > 0 && (
                      <p className="text-[10px] text-gray-500 leading-snug">
                        Ocultos por otro componente: {state.hidden.map((e) => e.label).join(", ")}
                      </p>
                    )}
                    {state.retired?.length > 0 && (
                      <p className="text-[10px] text-red-700 leading-snug">Se retira: {state.retired.join(", ")}</p>
                    )}
                    {state.appearing?.length > 0 && (
                      <p className="text-[10px] text-green-700 leading-snug">Se incorpora: {state.appearing.join(", ")}</p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => reorder(stage, "up")}
                    disabled={index === 0 || busyId === stage.id}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 text-[10px] font-bold text-gray-600 disabled:opacity-40"
                  >
                    <ArrowUp className="w-3 h-3" /> Subir
                  </button>
                  <button
                    type="button"
                    onClick={() => reorder(stage, "down")}
                    disabled={index === stages.length - 1 || busyId === stage.id}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 text-[10px] font-bold text-gray-600 disabled:opacity-40"
                  >
                    <ArrowDown className="w-3 h-3" /> Bajar
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePending(stage)}
                    disabled={busyId === stage.id}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold disabled:opacity-40 ${pending ? "border-blue-200 bg-blue-50 text-blue-800" : "border-gray-200 text-gray-600"}`}
                  >
                    {busyId === stage.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                    {pending ? "Quitar marca" : "Marcar para regenerar"}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {error && <p className="text-[10px] text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{error}</p>}
    </div>
  );
}
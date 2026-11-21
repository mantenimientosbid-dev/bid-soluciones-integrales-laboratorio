import React from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import { PROVIDER_LABELS, STAGE_ORIGIN, stageOrigin } from "./labels";

// Selección de etapas + presupuesto de la selección.
// No genera nada: solo muestra qué se planificará y cuánto costaría.
export default function StageSelection({
  stages, plansByStage = {}, selected, onToggle, onSelectAll,
  preview, quota, busy, onCompile, onGenerate,
}) {
  const total = stages.length;
  const allSelected = total > 0 && selected.length === total;
  const budget = preview?.budget || null;
  const providers = Object.entries(budget?.by_provider || {})
    .map(([provider, count]) => `${PROVIDER_LABELS[provider] || provider} (${count})`)
    .join(" · ");

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Etapas</p>
        <button
          type="button"
          onClick={() => onSelectAll(!allSelected)}
          className="text-[10px] font-bold text-[#013144]"
        >
          {allSelected ? "Ninguna" : "Todas"}
        </button>
      </div>

      <div className="space-y-1">
        {stages.map((stage) => {
          const plan = plansByStage[stage.id];
          const origin = STAGE_ORIGIN[stageOrigin(stage, plan)];
          return (
            <label
              key={stage.id}
              className="flex items-center gap-2 rounded-lg border border-gray-200 px-2 py-1.5 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selected.includes(stage.id)}
                onChange={() => onToggle(stage.id)}
                className="w-3.5 h-3.5 accent-[#013144] shrink-0"
              />
              <span className="text-[10px] font-bold text-gray-700 shrink-0">E{stage.stage_order}</span>
              <span className="text-[10px] text-gray-700 truncate flex-1">{stage.stage_name}</span>
              <span
                className="px-1.5 py-0.5 rounded-full text-[8px] font-bold shrink-0"
                style={{ color: origin.color, backgroundColor: origin.bg }}
              >
                {origin.label}
              </span>
            </label>
          );
        })}
      </div>

      <p className="text-[9px] text-gray-500">
        {selected.length} de {total} etapa(s) seleccionadas. Planificar no genera imágenes.
      </p>

      {preview && (
        <div className="rounded-xl border border-gray-200 p-2.5 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Presupuesto</p>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] text-gray-700">
            <p>Planes válidos: <strong>{preview.compiled}</strong> de {preview.requested}</p>
            <p>Consumo previsto: <strong>{preview.compiled}</strong> generación(es)</p>
            <p className="col-span-2">Proveedor: {providers || "sin proveedor"}</p>
            <p>
              Restantes del mes:{" "}
              <strong>
                {quota?.available === null || quota?.available === undefined
                  ? (budget?.quota_remaining ?? "sin tope")
                  : quota.available}
              </strong>
            </p>
            <p>Costo estimado: {budget?.estimated_total ? `${budget.estimated_total} USD` : "no disponible"}</p>
          </div>
          {(budget?.warnings || []).map((warning, index) => (
            <p key={index} className="text-[9px] leading-snug text-amber-800">· {warning}</p>
          ))}
          {(preview.failures || []).map((failure) => (
            <div key={failure.stage_id} className="rounded-lg bg-red-50 border border-red-200 p-2">
              <p className="text-[10px] font-bold text-red-700">E{failure.stage_order} · {failure.stage_name}</p>
              {(failure.errors || []).map((issue, index) => (
                <p key={index} className="text-[9px] leading-snug text-red-700">· {issue.message}</p>
              ))}
            </div>
          ))}
          {preview.blocked && (
            <p className="text-[10px] font-bold text-red-700">
              {preview.blocked_reason || "La selección excede un límite configurado."}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={onCompile}
          disabled={!!busy || !selected.length}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-gray-200 text-[#013144] disabled:opacity-50"
        >
          {busy === "compile" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Calcular plan
        </button>
        <button
          type="button"
          onClick={onGenerate}
          disabled={!!busy || !selected.length || preview?.blocked}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          {busy === "generate" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          Generar seleccionadas
        </button>
      </div>
    </div>
  );
}
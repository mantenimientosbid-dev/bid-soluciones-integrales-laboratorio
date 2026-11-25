import React from "react";
import { Loader2, Image as ImageIcon, RotateCcw } from "lucide-react";
import { useVisualFiles, pickFile, visualKey } from "@/lib/visualStudioFiles";
import { visualPlanNeedsReview } from "@/lib/visualProcess";

const NEUTRAL = { color: "#6B7280", bg: "#F3F4F6" };
const BLUE = { color: "#1D4ED8", bg: "#DBEAFE" };
const GREEN = { color: "#047857", bg: "#D1FAE5" };
const RED = { color: "#B91C1C", bg: "#FEE2E2" };
const AMBER = { color: "#B45309", bg: "#FEF3C7" };

const PLAN_BADGES = {
  desactualizado: { label: "Desactualizado", ...AMBER },
  aprobada: { label: "Plan aprobado", ...GREEN },
  planificado: { label: "Plan listo", ...NEUTRAL },
};

// Estado real de una etapa. "Imagen lista" solo se muestra cuando la imagen
// privada ya se entregó: una etapa con archivo guardado pero sin URL firmada es
// una visualización en curso (o un error de visualización), nunca "lista".
// El estado describe la generación visual, no la ejecución ni la validación de
// la obra: "completado" significa que la etapa ya tiene su imagen.
function stageState(stage, plan, url, fileFailed) {
  if (visualPlanNeedsReview(plan)) return { label: "Imagen en revisión", ...AMBER };
  if (plan?.retryable || (plan?.execution_status === "error" && plan?.remote_state === "fallido")) return { label: "Imagen pendiente de reintento", ...RED };
  if (stage.status === "generando" || plan?.execution_status === "ejecutando") return { label: "Generando", ...BLUE };
  if (plan?.execution_status === "en_cola") return { label: "En cola", ...BLUE };
  if (stage.status === "error") return { label: "Error de generación", ...RED };
  if (stage.stale || plan?.execution_status === "desactualizado") return { label: "Imagen por actualizar", ...AMBER };
  if (url) return { label: "Imagen lista", ...GREEN };
  if (stage.status === "completado") {
    if (fileFailed) return { label: "Error de visualización", ...RED };
    if (stage.image_uri) return { label: "Cargando visualización", ...BLUE };
  }
  if (plan?.last_error && /rate limit|retry after/i.test(plan.last_error)) {
    return { label: "Límite de consultas", ...AMBER };
  }
  return { label: "Imagen pendiente", ...NEUTRAL };
}

// Timeline de etapas: se desplaza solo dentro de su contenedor, nunca la página.
export default function StageTimeline({ stages, currentId, onOpen, onCompareFinal, plansByStage = {}, showTechnical = true }) {
  // Solo se piden URLs firmadas de etapas que ya tienen archivo.
  const refs = (stages || [])
    .filter((stage) => stage.image_uri)
    .map((stage) => ({ kind: "stage", id: stage.id, version: stage.image_uri }));
  const { map, failedKeys, retry } = useVisualFiles(refs);

  if (!stages?.length) return null;

  return (
    <div className="space-y-1 min-w-0 max-w-full">
    <div className={showTechnical
      ? "grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex sm:overflow-x-auto sm:overscroll-x-contain sm:pb-1"
      : "grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3"}>
      {stages.map((stage) => {
        const url = pickFile(map, "stage", stage.id, stage.image_url, stage.image_uri);
        const fileFailed = !!stage.image_uri && !url
          && failedKeys.includes(visualKey("stage", stage.id, stage.image_uri));
        const fileLoading = !!stage.image_uri && !url && !fileFailed;
        const active = stage.id === currentId;
        const plan = plansByStage[stage.id];
        const state = stageState(stage, plan, url, fileFailed);
        const planBadge = plan?.execution_status === "desactualizado"
          ? PLAN_BADGES.desactualizado
          : plan?.approval_status === "aprobada"
            ? PLAN_BADGES.aprobada
            : plan?.execution_status === "planificado"
              ? PLAN_BADGES.planificado
              : null;

        return (
          <div
            key={stage.id}
            className={`min-w-0 w-full rounded-lg border overflow-hidden bg-white ${showTechnical ? "sm:w-36 sm:shrink-0" : ""} ${active ? "border-[#013144] ring-2 ring-[#013144]/20" : "border-slate-200"}`}
          >
            {(url || showTechnical) && (
            <button
              type="button"
              onClick={() => url && onOpen(stage, url)}
              disabled={!url}
              aria-label={url ? `Ver imagen de ${stage.stage_name}` : undefined}
              className="block w-full bg-[#e9eeef] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              {url ? (
                <img
                  src={url}
                  alt={stage.stage_name}
                  loading="lazy"
                  className={`w-full object-contain ${showTechnical ? "h-24" : "h-44"}`}
                />
              ) : (
                <div className="w-full h-24 flex items-center justify-center bg-[#F8FAFC] text-gray-400">
                  {stage.status === "generando" || fileLoading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <ImageIcon className="w-4 h-4" />}
                </div>
              )}
            </button>
            )}

            <div className={showTechnical ? "space-y-1 p-2" : "space-y-1.5 border-l-2 border-l-[#013144] p-3"}>
              <p className="text-[11px] font-semibold text-slate-600">Etapa {stage.stage_order}</p>
              <p className={`font-semibold leading-snug text-slate-900 ${showTechnical ? "text-xs" : "text-sm"}`}>{stage.stage_name}</p>
              {!showTechnical && stage.stage_description && <p className="text-xs leading-relaxed text-slate-600">{stage.stage_description}</p>}
              <span
                className="inline-block rounded px-1.5 py-0.5 text-[11px] font-medium"
                style={{ color: state.color, backgroundColor: state.bg }}
              >
                {state.label}
              </span>
              {showTechnical && planBadge && (
                <span
                  className="inline-block px-1.5 py-0.5 rounded-full text-[8px] font-bold"
                  style={{ color: planBadge.color, backgroundColor: planBadge.bg }}
                >
                  {planBadge.label}
                </span>
              )}
              {active && <p className="text-[9px] font-bold text-[#013144]">Etapa actual</p>}
              {url && (
                <button
                  type="button"
                  onClick={() => onCompareFinal(stage, url)}
                  className="block min-h-11 text-xs font-semibold text-[#013144] underline underline-offset-2"
                >
                  Comparar con final
                </button>
              )}
              {fileFailed && (
                <button
                  type="button"
                  onClick={retry}
                  className="flex items-center gap-1 text-[9px] font-bold text-red-600 underline"
                >
                  <RotateCcw className="w-3 h-3" /> Recuperar visualización
                </button>
              )}
              {showTechnical && stage.status === "error" && stage.error_message && (
                <p className="text-[9px] leading-tight text-red-600 line-clamp-3">{stage.error_message}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
    {showTechnical && <p className="text-[9px] leading-snug text-gray-500 px-1">
      Los estados describen la generación visual de cada etapa, no la ejecución ni la validación de la obra.
    </p>}
    </div>
  );
}

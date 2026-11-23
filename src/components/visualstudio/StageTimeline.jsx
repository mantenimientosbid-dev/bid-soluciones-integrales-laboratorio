import React from "react";
import { Loader2, Image as ImageIcon, RotateCcw } from "lucide-react";
import { useVisualFiles, pickFile, visualKey } from "@/lib/visualStudioFiles";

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
  if (stage.status === "completado") {
    if (url) return { label: "Imagen lista", ...GREEN };
    if (fileFailed) return { label: "Error de visualización", ...RED };
    return { label: "Cargando visualización", ...BLUE };
  }
  if (stage.status === "error") return { label: "Error de generación", ...RED };
  if (stage.status === "generando") return { label: "Generando", ...BLUE };
  if (plan?.execution_status === "en_cola") return { label: "En cola", ...BLUE };
  if (plan?.execution_status === "ejecutando") return { label: "Generando", ...BLUE };
  if (plan?.last_error && /rate limit|retry after/i.test(plan.last_error)) {
    return { label: "Límite de consultas", ...AMBER };
  }
  return { label: "Planificada", ...NEUTRAL };
}

// Timeline de etapas: se desplaza solo dentro de su contenedor, nunca la página.
export default function StageTimeline({ stages, currentId, onOpen, onCompareFinal, plansByStage = {} }) {
  // Solo se piden URLs firmadas de etapas que ya tienen archivo.
  const refs = (stages || [])
    .filter((stage) => stage.image_uri)
    .map((stage) => ({ kind: "stage", id: stage.id, version: stage.image_uri }));
  const { map, failedKeys, retry } = useVisualFiles(refs);

  if (!stages?.length) return null;

  return (
    <div className="space-y-1 min-w-0 max-w-full">
    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 w-full max-w-full min-w-0 sm:flex sm:gap-2 sm:overflow-x-auto sm:overscroll-x-contain sm:pb-1 sm:-mx-1 sm:px-1">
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
            className={`min-w-0 w-full sm:w-36 sm:shrink-0 rounded-xl border overflow-hidden bg-white ${active ? "border-[#013144] ring-2 ring-[#013144]/20" : "border-gray-200"}`}
          >
            <button
              type="button"
              onClick={() => url && onOpen(stage, url)}
              disabled={!url}
              className="block w-full"
            >
              {url ? (
                <img
                  src={url}
                  alt={stage.stage_name}
                  loading="lazy"
                  className="w-full h-24 object-cover"
                />
              ) : (
                <div className="w-full h-24 flex items-center justify-center bg-[#F8FAFC] text-gray-400">
                  {stage.status === "generando" || fileLoading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <ImageIcon className="w-4 h-4" />}
                </div>
              )}
            </button>

            <div className="p-2 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Etapa {stage.stage_order}</p>
              <p className="text-[11px] font-bold text-gray-800 leading-tight line-clamp-2">{stage.stage_name}</p>
              <span
                className="inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                style={{ color: state.color, backgroundColor: state.bg }}
              >
                {state.label}
              </span>
              {planBadge && (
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
                  className="block text-[9px] font-bold text-[#013144] underline"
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
              {stage.status === "error" && stage.error_message && (
                <p className="text-[9px] leading-tight text-red-600 line-clamp-3">{stage.error_message}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
    <p className="text-[9px] leading-snug text-gray-500 px-1">
      Los estados describen la generación visual de cada etapa, no la ejecución ni la validación de la obra.
    </p>
    </div>
  );
}
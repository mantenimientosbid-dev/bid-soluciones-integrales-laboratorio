import React from "react";
import { Loader2, Image as ImageIcon, RotateCcw } from "lucide-react";
import { useVisualFiles, pickFile, visualKey } from "@/lib/visualStudioFiles";

const STATUS = {
  pendiente: { label: "Pendiente", color: "#6B7280", bg: "#F3F4F6" },
  generando: { label: "Generando", color: "#1D4ED8", bg: "#DBEAFE" },
  completado: { label: "Lista", color: "#047857", bg: "#D1FAE5" },
  error: { label: "Error", color: "#B91C1C", bg: "#FEE2E2" },
};

// Timeline de etapas: se desplaza en horizontal y marca la etapa actual.
const PLAN_BADGES = {
  desactualizado: { label: "Desactualizado", color: "#B45309", bg: "#FEF3C7" },
  aprobada: { label: "Aprobado", color: "#047857", bg: "#D1FAE5" },
  planificado: { label: "Plan listo", color: "#374151", bg: "#E5E7EB" },
};

export default function StageTimeline({ stages, currentId, onOpen, onCompareFinal, plansByStage = {} }) {
  // Solo se piden URLs firmadas de etapas que ya tienen archivo. Pedirlas para
  // una etapa todavía pendiente la marcaba como fallida y, al generarse, su
  // miniatura no aparecía hasta recargar la página.
  const refs = (stages || [])
    .filter((stage) => stage.image_uri)
    .map((stage) => ({ kind: "stage", id: stage.id, version: stage.image_uri }));
  const { map, failedKeys, retry } = useVisualFiles(refs);

  if (!stages?.length) return null;

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
      {stages.map((stage) => {
        const st = STATUS[stage.status] || STATUS.pendiente;
        const url = pickFile(map, "stage", stage.id, stage.image_url, stage.image_uri);
        const fileFailed = !!stage.image_uri && !url
          && failedKeys.includes(visualKey("stage", stage.id, stage.image_uri));
        const fileLoading = !!stage.image_uri && !url && !fileFailed;
        const active = stage.id === currentId;
        const plan = plansByStage[stage.id];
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
            className={`shrink-0 w-36 rounded-xl border overflow-hidden bg-white ${active ? "border-[#013144] ring-2 ring-[#013144]/20" : "border-gray-200"}`}
          >
            <button
              type="button"
              onClick={() => url && onOpen(stage, url)}
              disabled={!url}
              className="block w-full"
            >
              {url ? (
                <img src={url} alt={stage.stage_name} className="w-full h-24 object-cover" />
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
                style={{ color: st.color, backgroundColor: st.bg }}
              >
                {st.label}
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
                  <RotateCcw className="w-3 h-3" /> Reintentar carga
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
  );
}
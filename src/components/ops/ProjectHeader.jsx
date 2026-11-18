import React from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { formatearFecha } from "./fechaUtils";

const STATUS_COLOR = {
  programado:      "#1E6F92",
  en_tiempo:       "#2E9E5B",
  riesgo:          "#FFCC16",
  retraso_menor:   "#F08C00",
  retraso_critico: "#E03131",
  espera_material: "#7048E8",
  finalizado:      "#868E96",
};
const STATUS_LABEL = {
  programado: "Programado", en_tiempo: "En tiempo", riesgo: "Riesgo",
  retraso_menor: "Retraso menor", retraso_critico: "Retraso crítico",
  espera_material: "Espera material", finalizado: "Finalizado",
};

export default function ProjectHeader({ project }) {
  const navigate = useNavigate();
  const bg = STATUS_COLOR[project.status] || "#868E96";
  const isLight = project.status === "riesgo";
  const pct = Math.min(100, Math.max(0, project.progress || 0));

  return (
    <div className="bg-white border-b border-gray-100 px-6 py-5 mb-0">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-3 transition-colors"
      >
        <ChevronLeft className="w-4 h-4" /> Volver
      </button>

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold truncate" style={{ color: "#013144" }}>
              {project.title || "Sin título"}
            </h1>
            <span
              className="px-2.5 py-0.5 rounded text-xs font-bold shrink-0"
              style={{ backgroundColor: bg, color: isLight ? "#013144" : "#fff" }}
            >{STATUS_LABEL[project.status] || project.status}</span>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 text-sm text-gray-500">
            {project.client_name  && <span>👤 {project.client_name}</span>}
            {project.city         && <span>📍 {project.city}</span>}
            {project.coordinator  && <span>🎯 {project.coordinator}</span>}
            {(project.start_date || project.end_date) && (
              <span>📅 {formatearFecha(project.start_date)} → {formatearFecha(project.end_date)}</span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-3 max-w-xs">
            <div className="flex-1 bg-gray-200 rounded-full h-2">
              <div className="h-2 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: "#013144" }} />
            </div>
            <span className="text-xs font-semibold text-gray-600">{pct}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
import React from "react";
import { User, AlertCircle } from "lucide-react";

const STATUS_COLORS = {
  pendiente: "#1E6F92",
  en_progreso: "#2E9E5B",
  bloqueada: "#E03131",
  completada: "#868E96",
};

const PRIORITY_STYLES = {
  baja: { bg: "#E9ECEF", color: "#6C7576" },
  media: { bg: "#FFF3CD", color: "#856404" },
  alta: { bg: "#FFE0E0", color: "#C0392B" },
  urgente: { bg: "#013144", color: "#FFCC16" },
};

export default function PlanningTaskCard({ task, onMove }) {
  const color = STATUS_COLORS[task.status] || "#868E96";
  const prStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.media;
  const progress = task.progress || 0;

  return (
    <div
      className="bg-white rounded-lg shadow-sm p-3 mb-2"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <p className="font-bold text-sm text-[#013144] leading-tight">{task.title}</p>

      {task.responsible_name && (
        <div className="flex items-center gap-1 mt-1.5 text-xs text-[#6C7576]">
          <User className="w-3 h-3" />
          {task.responsible_name}
        </div>
      )}

      <div className="flex items-center gap-2 mt-2">
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded uppercase"
          style={{ backgroundColor: prStyle.bg, color: prStyle.color }}
        >
          {task.priority || "media"}
        </span>
        {task.status === "bloqueada" && (
          <span className="flex items-center gap-1 text-[10px] text-[#E03131] font-semibold">
            <AlertCircle className="w-3 h-3" /> Bloqueada
          </span>
        )}
      </div>

      {/* Progress bar */}
      <div className="mt-2">
        <div className="w-full h-1.5 bg-[#E9ECEF] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progress}%`, backgroundColor: color }}
          />
        </div>
        <div className="flex justify-between items-center mt-1">
          <span className="text-[10px] text-[#6C7576]">{progress}%</span>
          {(task.checklist_total || 0) > 0 && (
            <span className="text-[10px] text-[#6C7576] font-medium">
              ☑ {task.checklist_done || 0}/{task.checklist_total}
            </span>
          )}
        </div>
      </div>

      {/* Quick move dropdown */}
      <select
        value={task.status}
        onChange={e => { e.stopPropagation(); onMove(task, e.target.value); }}
        className="mt-2 w-full text-[11px] border border-[#E9ECEF] rounded px-1.5 py-1 text-[#013144] bg-white cursor-pointer"
      >
        <option value="pendiente">Pendiente</option>
        <option value="en_progreso">En progreso</option>
        <option value="bloqueada">Bloqueada</option>
        <option value="completada">Completada</option>
      </select>
    </div>
  );
}
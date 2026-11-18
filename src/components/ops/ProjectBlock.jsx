import React from "react";
import { STATUS_COLOR } from "./opsCalendarUtils";

export default function ProjectBlock({ project, onClick, compact = false }) {
  const bg = STATUS_COLOR[project.status] || "#868E96";
  const isLight = project.status === "riesgo";

  function handleDragStart(e) {
    e.dataTransfer.setData("text/project-id", project.id);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragEnd(e) {
    e.currentTarget.style.opacity = "1";
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={() => onClick(project.id)}
      className="w-full text-left rounded px-1.5 py-0.5 truncate transition-opacity hover:opacity-80 cursor-grab active:cursor-grabbing"
      style={{
        backgroundColor: bg,
        color: isLight ? "#013144" : "#fff",
        fontSize: compact ? 11 : 12,
        fontWeight: 600,
        lineHeight: "1.4",
      }}
      title={`${project.title || "Sin título"} — arrastra para reagendar`}
    >
      {project.title || "Sin título"}
    </div>
  );
}
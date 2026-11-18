import React from "react";
import ProjectBlock from "./ProjectBlock";
import { projectsForDay, toDateStr } from "./opsCalendarUtils";
import { formatearFecha } from "./fechaUtils";

export default function CalendarDay({ current, projects, onProjectClick, onProjectDrop }) {
  const dateStr = toDateStr(current);
  const dayProjects = projectsForDay(projects, dateStr);

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
        <h2 className="font-bold text-base capitalize" style={{ color: "#013144" }}>
          {current.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </h2>
        <p className="text-sm text-gray-500 mt-0.5">{dayProjects.length} proyecto(s) activos este día</p>
      </div>
      <div
        className="p-6 flex flex-col gap-3 transition-colors"
        onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.backgroundColor = "#E6F0F7"; }}
        onDragLeave={(e) => { e.currentTarget.style.backgroundColor = ""; }}
        onDrop={(e) => {
          e.preventDefault();
          e.currentTarget.style.backgroundColor = "";
          const pid = e.dataTransfer.getData("text/project-id");
          if (pid && onProjectDrop) onProjectDrop(pid, dateStr);
        }}
      >
        {dayProjects.length === 0 ? (
          <p className="text-gray-400 text-sm">No hay proyectos para este día. Arrastra aquí para reagendar.</p>
        ) : (
          dayProjects.map(p => (
            <div key={p.id} className="flex items-center gap-3">
              <div className="flex-1">
                <ProjectBlock project={p} onClick={onProjectClick} />
              </div>
              <span className="text-xs text-gray-400 shrink-0">
                {formatearFecha(p.start_date)} → {formatearFecha(p.end_date)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
import React from "react";
import ProjectBlock from "./ProjectBlock";
import { projectsForDay, toDateStr } from "./opsCalendarUtils";

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export default function CalendarMonth({ current, projects, onProjectClick, onProjectDrop }) {
  const year  = current.getFullYear();
  const month = current.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStr = toDateStr(new Date());

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="grid grid-cols-7 bg-gray-50 border-b border-gray-100">
        {DAYS.map(d => (
          <div key={d} className="text-center text-xs font-semibold text-gray-500 py-2">{d}</div>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="min-h-[90px] bg-gray-50/40" />;
          const dateStr = `${year}-${String(month + 1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
          const dayProjects = projectsForDay(projects, dateStr);
          const isToday = dateStr === todayStr;
          return (
            <div
              key={dateStr}
              className="min-h-[90px] p-1.5 flex flex-col gap-1 transition-colors"
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.backgroundColor = "#E6F0F7"; }}
              onDragLeave={(e) => { e.currentTarget.style.backgroundColor = ""; }}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.style.backgroundColor = "";
                const pid = e.dataTransfer.getData("text/project-id");
                if (pid && onProjectDrop) onProjectDrop(pid, dateStr);
              }}
            >
              <span
                className="text-xs font-semibold self-start rounded-full w-6 h-6 flex items-center justify-center"
                style={isToday
                  ? { backgroundColor: "#013144", color: "#FFCC16" }
                  : { color: "#374151" }
                }
              >{day}</span>
              <div className="flex flex-col gap-0.5 flex-1">
                {dayProjects.slice(0, 3).map(p => (
                  <ProjectBlock key={p.id} project={p} onClick={onProjectClick} compact />
                ))}
                {dayProjects.length > 3 && (
                  <span className="text-xs text-gray-400 pl-1">+{dayProjects.length - 3} más</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
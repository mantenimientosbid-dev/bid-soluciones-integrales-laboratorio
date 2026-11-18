import React from "react";
import ProjectBlock from "./ProjectBlock";
import { projectsForDay, toDateStr, weekStart } from "./opsCalendarUtils";

const DAY_NAMES = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];

export default function CalendarWeek({ current, projects, onProjectClick, onProjectDrop }) {
  const start = weekStart(current);
  const todayStr = toDateStr(new Date());

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  });

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="grid grid-cols-7 divide-x divide-gray-100">
        {days.map(day => {
          const dateStr = toDateStr(day);
          const dayProjects = projectsForDay(projects, dateStr);
          const isToday = dateStr === todayStr;
          return (
            <div key={dateStr} className="flex flex-col">
              {/* Day header */}
              <div
                className="text-center py-3 border-b border-gray-100"
                style={isToday ? { backgroundColor: "#013144" } : { backgroundColor: "#F9FAFB" }}
              >
                <p className="text-xs font-semibold" style={{ color: isToday ? "#FFCC16" : "#6B7280" }}>
                  {DAY_NAMES[day.getDay()]}
                </p>
                <p className="text-lg font-bold" style={{ color: isToday ? "#FFCC16" : "#111827" }}>
                  {day.getDate()}
                </p>
              </div>
              {/* Events */}
              <div
                className="p-2 flex flex-col gap-1 min-h-[300px] transition-colors"
                onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.backgroundColor = "#E6F0F7"; }}
                onDragLeave={(e) => { e.currentTarget.style.backgroundColor = ""; }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.style.backgroundColor = "";
                  const pid = e.dataTransfer.getData("text/project-id");
                  if (pid && onProjectDrop) onProjectDrop(pid, dateStr);
                }}
              >
                {dayProjects.map(p => (
                  <ProjectBlock key={p.id} project={p} onClick={onProjectClick} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import PlanningTaskCard from "@/components/planning/PlanningTaskCard";
import NewTaskModal from "@/components/planning/NewTaskModal";
import { Button } from "@/components/ui/button";
import { Plus, CalendarDays, MapPin } from "lucide-react";

const COLUMNS = [
  { key: "pendiente", label: "Pendiente", color: "#1E6F92" },
  { key: "en_progreso", label: "En progreso", color: "#2E9E5B" },
  { key: "bloqueada", label: "Bloqueada", color: "#E03131" },
  { key: "completada", label: "Completada", color: "#868E96" },
];

function getWeekRange(dateStr) {
  const d = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = dt => dt.toISOString().slice(0, 10);
  return { start: fmt(monday), end: fmt(sunday) };
}

export default function PlanningBoard() {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState("");
  const [weekStart, setWeekStart] = useState(new Date().toISOString().slice(0, 10));
  const [cityFilter, setCityFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["OpProject-all"],
    queryFn: () => base44.entities.OpProject.list(),
  });

  const { data: cities = [] } = useQuery({
    queryKey: ["City-all"],
    queryFn: () => base44.entities.City.list(),
  });

  const week = useMemo(() => getWeekRange(weekStart), [weekStart]);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["PlanningTask", projectId, week.start, week.end],
    queryFn: () => base44.entities.PlanningTask.filter({ project_id: projectId }),
    enabled: !!projectId,
  });

  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      if (!t.date) return true;
      return t.date >= week.start && t.date <= week.end;
    }).filter(t => !cityFilter || t.city === cityFilter);
  }, [tasks, week, cityFilter]);

  const columns = useMemo(() => {
    const map = {};
    COLUMNS.forEach(c => { map[c.key] = []; });
    filteredTasks.forEach(t => {
      const k = t.status || "pendiente";
      if (map[k]) map[k].push(t);
    });
    return map;
  }, [filteredTasks]);

  const handleMove = async (task, newStatus) => {
    if (task.status === newStatus) return;
    await base44.entities.PlanningTask.update(task.id, { status: newStatus });
    queryClient.invalidateQueries({ queryKey: ["PlanningTask", projectId, week.start, week.end] });
  };

  const onDragEnd = result => {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    const newStatus = destination.droppableId;
    const task = columns[source.droppableId]?.find(t => t.id === draggableId);
    if (task) handleMove(task, newStatus);
  };

  return (
    <div className="min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="bg-white border-b border-[#E9ECEF] px-4 md:px-6 py-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-[#013144]">Planning Board</h1>
              <p className="text-xs text-[#6C7576] mt-0.5">Tablero de actividades por proyecto y semana</p>
            </div>
            <Button
              onClick={() => setModalOpen(true)}
              disabled={!projectId}
              style={{ backgroundColor: "#FFCC16", color: "#013144" }}
              className="font-bold"
            >
              <Plus className="w-4 h-4" /> Nueva actividad
            </Button>
          </div>

          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-3 mt-4">
            <div className="flex-1">
              <label className="text-[11px] font-semibold text-[#013144] uppercase tracking-wide">Proyecto</label>
              <select
                value={projectId}
                onChange={e => setProjectId(e.target.value)}
                className="w-full mt-1 border border-[#E9ECEF] rounded-lg px-3 py-2 text-sm text-[#013144] bg-white"
              >
                <option value="">— Selecciona un proyecto —</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[#013144] uppercase tracking-wide flex items-center gap-1">
                <CalendarDays className="w-3 h-3" /> Semana del
              </label>
              <input
                type="date"
                value={weekStart}
                onChange={e => setWeekStart(e.target.value)}
                className="mt-1 border border-[#E9ECEF] rounded-lg px-3 py-2 text-sm text-[#013144] bg-white"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-[#013144] uppercase tracking-wide flex items-center gap-1">
                <MapPin className="w-3 h-3" /> Ciudad
              </label>
              <select
                value={cityFilter}
                onChange={e => setCityFilter(e.target.value)}
                className="mt-1 border border-[#E9ECEF] rounded-lg px-3 py-2 text-sm text-[#013144] bg-white"
              >
                <option value="">Todas</option>
                {cities.map(c => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {projectId && (
            <p className="text-xs text-[#6C7576] mt-2">
              Semana: <strong>{week.start}</strong> a <strong>{week.end}</strong> · {filteredTasks.length} actividades
            </p>
          )}
        </div>

        {/* Board */}
        <div className="p-4 md:p-6">
          {!projectId ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <CalendarDays className="w-12 h-12 text-[#ADB5BD] mb-3" />
              <p className="text-[#6C7576] font-medium">Selecciona un proyecto para ver sus actividades</p>
            </div>
          ) : isLoading ? (
            <div className="flex justify-center py-20">
              <div className="w-8 h-8 border-4 border-[#E9ECEF] border-t-[#013144] rounded-full animate-spin" />
            </div>
          ) : (
            <DragDropContext onDragEnd={onDragEnd}>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {COLUMNS.map(col => (
                  <Droppable key={col.key} droppableId={col.key}>
                    {(provided) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className="rounded-xl bg-[#EDF0F2] flex flex-col"
                        style={{ minHeight: 300 }}
                      >
                        <div
                          className="px-3 py-2.5 rounded-t-xl font-bold text-sm flex items-center justify-between"
                          style={{ backgroundColor: col.color, color: "#fff" }}
                        >
                          {col.label}
                          <span className="text-xs bg-white/25 px-2 py-0.5 rounded-full">
                            {columns[col.key]?.length || 0}
                          </span>
                        </div>
                        <div className="p-2 flex-1">
                          {columns[col.key]?.map((task, idx) => (
                            <Draggable key={task.id} draggableId={task.id} index={idx}>
                              {(prov) => (
                                <div ref={prov.innerRef} {...prov.draggableProps} {...prov.dragHandleProps}>
                                  <PlanningTaskCard task={task} onMove={handleMove} />
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                          {(!columns[col.key] || columns[col.key].length === 0) && (
                            <p className="text-center text-xs text-[#ADB5BD] py-6">Sin actividades</p>
                          )}
                        </div>
                      </div>
                    )}
                  </Droppable>
                ))}
              </div>
            </DragDropContext>
          )}
        </div>
      </div>

      <NewTaskModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        projectId={projectId}
        onSaved={() => queryClient.invalidateQueries({ queryKey: ["PlanningTask", projectId, week.start, week.end] })}
      />
    </div>
  );
}
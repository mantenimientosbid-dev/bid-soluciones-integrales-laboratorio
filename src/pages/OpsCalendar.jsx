import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import CalendarMonth from "@/components/ops/CalendarMonth";
import CalendarWeek from "@/components/ops/CalendarWeek";
import CalendarDay from "@/components/ops/CalendarDay";
import NewProjectModal from "@/components/ops/NewProjectModal";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

const VIEWS = ["Mes", "Semana", "Día"];

export default function OpsCalendar() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [view, setView] = useState("Mes");
  const [current, setCurrent] = useState(new Date());
  const [cityFilter, setCityFilter] = useState("");
  const [coordFilter, setCoordFilter] = useState("");
  const [showModal, setShowModal] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["OpProject"],
    queryFn: () => base44.entities.OpProject.list(),
  });

  const cities = useMemo(() => {
    return Array.from(new Set(projects.map(p => p.city).filter(Boolean))).sort();
  }, [projects]);

  const coordinators = useMemo(() => {
    return Array.from(new Set(projects.map(p => p.coordinator).filter(Boolean))).sort();
  }, [projects]);

  const filtered = useMemo(() => {
    return projects.filter(p => {
      if (cityFilter && p.city !== cityFilter) return false;
      if (coordFilter && p.coordinator !== coordFilter) return false;
      return true;
    });
  }, [projects, cityFilter, coordFilter]);

  function navigate_period(dir) {
    const d = new Date(current);
    if (view === "Mes")    d.setMonth(d.getMonth() + dir);
    if (view === "Semana") d.setDate(d.getDate() + 7 * dir);
    if (view === "Día")    d.setDate(d.getDate() + dir);
    setCurrent(d);
  }

  function periodLabel() {
    const opts = { month: "long", year: "numeric" };
    if (view === "Mes") return current.toLocaleDateString("es-MX", opts);
    if (view === "Semana") {
      const start = weekStart(current);
      const end = new Date(start); end.setDate(end.getDate() + 6);
      return `${start.getDate()} – ${end.getDate()} ${end.toLocaleDateString("es-MX", { month: "long", year: "numeric" })}`;
    }
    return current.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  function onProjectClick(id) {
    navigate(`/OpsProjectDetail?id=${id}`);
  }

  async function handleCreate(data) {
    await base44.entities.OpProject.create({ ...data, is_manual: true, created_from: "manual" });
    queryClient.invalidateQueries(["OpProject"]);
    setShowModal(false);
  }

  async function handleProjectDrop(projectId, newStartDate) {
    try {
      await base44.functions.invoke("moveOpProject", {
        project_id: projectId,
        new_start_date: newStartDate,
      });
      queryClient.invalidateQueries(["OpProject"]);
      queryClient.invalidateQueries(["OpStage"]);
    } catch (e) {
      console.error("moveOpProject error", e);
    }
  }

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 px-6 py-4 bg-white border-b border-gray-100 shrink-0">
          <h1 className="text-xl font-bold mr-2" style={{ color: "#013144" }}>Calendario</h1>

          {/* Period nav */}
          <div className="flex items-center gap-1">
            <button onClick={() => navigate_period(-1)} className="p-1.5 rounded hover:bg-gray-100 transition-colors">
              <ChevronLeft className="w-4 h-4 text-gray-600" />
            </button>
            <span className="text-sm font-semibold text-gray-700 min-w-[180px] text-center capitalize">{periodLabel()}</span>
            <button onClick={() => navigate_period(1)} className="p-1.5 rounded hover:bg-gray-100 transition-colors">
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </button>
            <button
              onClick={() => setCurrent(new Date())}
              className="ml-1 text-xs px-2 py-1 rounded border border-gray-200 hover:bg-gray-50 transition-colors text-gray-600"
            >Hoy</button>
          </div>

          {/* View toggle */}
          <div className="flex rounded-lg border border-gray-200 overflow-hidden ml-2">
            {VIEWS.map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                className="px-3 py-1.5 text-sm font-medium transition-colors"
                style={{
                  backgroundColor: view === v ? "#013144" : "white",
                  color: view === v ? "white" : "#4B5563",
                }}
              >{v}</button>
            ))}
          </div>

          {/* Filters */}
          <select
            value={cityFilter}
            onChange={e => setCityFilter(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 outline-none"
          >
            <option value="">Todas las ciudades</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <select
            value={coordFilter}
            onChange={e => setCoordFilter(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 outline-none"
          >
            <option value="">Todos los coordinadores</option>
            {coordinators.map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <button
            onClick={() => setShowModal(true)}
            className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
            style={{ backgroundColor: "#FFCC16", color: "#013144" }}
          >
            <Plus className="w-4 h-4" />
            Nuevo evento
          </button>
        </div>

        {/* Calendar body */}
        <div className="flex-1 overflow-auto p-4">
          {view === "Mes" && (
            <CalendarMonth current={current} projects={filtered} onProjectClick={onProjectClick} onProjectDrop={handleProjectDrop} />
          )}
          {view === "Semana" && (
            <CalendarWeek current={current} projects={filtered} onProjectClick={onProjectClick} onProjectDrop={handleProjectDrop} />
          )}
          {view === "Día" && (
            <CalendarDay current={current} projects={filtered} onProjectClick={onProjectClick} onProjectDrop={handleProjectDrop} />
          )}
        </div>
      </main>

      {showModal && (
        <NewProjectModal onSave={handleCreate} onClose={() => setShowModal(false)} />
      )}
    </div>
  );
}

function weekStart(date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  return d;
}
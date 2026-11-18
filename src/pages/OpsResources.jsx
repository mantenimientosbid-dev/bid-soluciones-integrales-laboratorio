import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import {
  getWeekStart, formatDate, getRangeDays, getWorkingDays,
  calcUtilization, STATUS_COLOR, STATUS_LABEL, DOW_ES,
} from "@/components/ops/opsResourcesUtils";
import { formatearFecha } from "@/components/ops/fechaUtils";
import { ChevronLeft, ChevronRight, AlertTriangle, X, Calendar, Plus } from "lucide-react";
import CellAssignModal from "@/components/ops/CellAssignModal";

const RANGE_OPTIONS = [
  { label: "Semana", days: 7 },
  { label: "2 semanas", days: 14 },
  { label: "Mes", days: 30 },
];

export default function OpsResources() {
  const [rangeStart, setRangeStart] = useState(getWeekStart(new Date()));
  const [rangeDays, setRangeDays] = useState(7);
  const [city, setCity] = useState("");
  const [cellDetail, setCellDetail] = useState(null);

  const { data: technicians = [] } = useQuery({
    queryKey: ["Technician", "active"],
    queryFn: () => base44.entities.Technician.filter({ active: true }),
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ["OpAssignment"],
    queryFn: () => base44.entities.OpAssignment.filter({}),
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["OpProject"],
    queryFn: () => base44.entities.OpProject.filter({}),
  });

  const days = useMemo(() => getRangeDays(rangeStart, rangeDays), [rangeStart, rangeDays]);
  const workingDays = useMemo(() => getWorkingDays(days), [days]);

  // Map project_id -> project.status
  const projectStatusMap = useMemo(() => {
    const m = {};
    projects.forEach(p => { m[p.id] = p; });
    return m;
  }, [projects]);

  // Map technician_id+date -> [assignments]
  const assignMap = useMemo(() => {
    const m = {};
    assignments.forEach(a => {
      const key = `${a.technician_id}|${a.date}`;
      if (!m[key]) m[key] = [];
      m[key].push(a);
    });
    return m;
  }, [assignments]);

  const filteredTechs = useMemo(() =>
    technicians.filter(t => !city || (t.city || "").toLowerCase() === city.toLowerCase()),
    [technicians, city]);

  const cities = useMemo(() => {
    const set = new Set();
    technicians.forEach(t => t.city && set.add(t.city));
    return Array.from(set).sort();
  }, [technicians]);

  function shiftRange(dir) {
    const d = new Date(rangeStart);
    d.setDate(d.getDate() + dir * rangeDays);
    setRangeStart(d);
  }

  const rangeLabel = `${formatDate(days[0])} → ${formatDate(days[days.length - 1])}`;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto">
        {/* Header */}
        <div className="bg-white border-b border-gray-100 px-6 py-4">
          <h1 className="text-lg font-bold" style={{ color: "#013144" }}>Recursos · Matriz de asignaciones</h1>
          <p className="text-sm text-gray-500 mt-0.5">Cada celda muestra las asignaciones del técnico en ese día, coloreadas por status del proyecto.</p>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 flex flex-wrap items-center gap-3 bg-white border-b border-gray-100">
          <div className="flex items-center gap-1">
            <button onClick={() => shiftRange(-1)} className="p-1.5 rounded hover:bg-gray-100 transition-colors">
              <ChevronLeft className="w-4 h-4 text-gray-600" />
            </button>
            <span className="text-sm font-medium text-gray-700 px-2 min-w-[180px] text-center flex items-center gap-1.5 justify-center">
              <Calendar className="w-3.5 h-3.5 text-gray-400" />{rangeLabel}
            </span>
            <button onClick={() => shiftRange(1)} className="p-1.5 rounded hover:bg-gray-100 transition-colors">
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </button>
          </div>

          <button onClick={() => setRangeStart(getWeekStart(new Date()))}
            className="px-2.5 py-1 rounded text-xs font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors">
            Hoy
          </button>

          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
            {RANGE_OPTIONS.map(opt => (
              <button key={opt.days} onClick={() => setRangeDays(opt.days)}
                className="px-3 py-1 rounded text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: rangeDays === opt.days ? "#013144" : "transparent",
                  color: rangeDays === opt.days ? "#FFCC16" : "#6B7280",
                }}>
                {opt.label}
              </button>
            ))}
          </div>

          <select value={city} onChange={e => setCity(e.target.value)}
            className="ml-auto border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300">
            <option value="">Todas las ciudades</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        {/* Matrix */}
        <div className="px-6 py-4">
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="sticky left-0 z-10 bg-gray-50 text-left px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide min-w-[160px]">
                      Técnico
                    </th>
                    {days.map(d => {
                      const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                      return (
                        <th key={formatDate(d)} className="px-1 py-2 text-center min-w-[64px]">
                          <div className={`text-[10px] font-semibold ${isWeekend ? "text-gray-300" : "text-gray-400"}`}>
                            {DOW_ES[d.getDay()]}
                          </div>
                          <div className={`text-xs font-bold ${isWeekend ? "text-gray-300" : "text-gray-600"}`}>
                            {d.getDate()}
                          </div>
                        </th>
                      );
                    })}
                    <th className="sticky right-0 z-10 bg-gray-50 text-center px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide min-w-[110px]">
                      % Utilización
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTechs.length === 0 ? (
                    <tr>
                      <td colSpan={days.length + 2} className="text-center py-10 text-gray-400 text-sm">
                        Sin técnicos activos{city ? ` en ${city}` : ""}.
                      </td>
                    </tr>
                  ) : filteredTechs.map(tech => {
                    const techAssigns = assignments.filter(a => a.technician_id === tech.id);
                    const util = calcUtilization(techAssigns, workingDays);
                    const utilColor = util < 0.4 ? "#2E9E5B" : util > 1 ? "#E03131" : "#013144";
                    return (
                      <tr key={tech.id} className="border-t border-gray-50 hover:bg-gray-50/50 transition-colors">
                        <td className="sticky left-0 z-10 bg-white px-4 py-2 border-r border-gray-100">
                          <div className="font-semibold text-sm text-gray-800">{tech.name}</div>
                          {tech.city && <div className="text-[11px] text-gray-400">{tech.city}</div>}
                        </td>
                        {days.map(d => {
                          const key = `${tech.id}|${formatDate(d)}`;
                          const cellAssigns = assignMap[key] || [];
                          const hasConflict = cellAssigns.length >= 2;
                          const isWeekend = d.getDay() === 0 || d.getDay() === 6;
                          const isEmpty = cellAssigns.length === 0;
                          return (
                            <td key={key} className="px-1 py-1.5 align-top">
                              <button
                                onClick={() => setCellDetail({ tech, date: formatDate(d), assigns: cellAssigns, projectStatusMap })}
                                className={`w-full min-h-[40px] rounded flex flex-col gap-1 justify-center px-1 py-1 transition-all hover:shadow-md cursor-pointer group`}
                                style={{
                                  border: hasConflict ? "2px solid #E03131" : isEmpty ? "1px dashed #D1D5DB" : "1px solid #E5E7EB",
                                  backgroundColor: isEmpty ? (isWeekend ? "#F9FAFB" : "transparent") : "#FFFFFF",
                                }}
                              >
                                {cellAssigns.map((a, idx) => {
                                  const proj = projectStatusMap[a.project_id];
                                  const color = proj?.status ? STATUS_COLOR[proj.status] : "#868E96";
                                  return (
                                    <div key={idx}
                                      className="h-2.5 rounded-full"
                                      style={{ backgroundColor: color }}
                                      title={proj?.title ? `${proj.title} · ${proj.status || "?"}` : "Sin proyecto"}
                                    />
                                  );
                                })}
                                {isEmpty && (
                                  <div className="flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                    <Plus className="w-3.5 h-3.5 text-gray-300" />
                                  </div>
                                )}
                                {hasConflict && (
                                  <div className="flex items-center justify-center mt-0.5">
                                    <AlertTriangle className="w-3 h-3 text-red-500" />
                                  </div>
                                )}
                              </button>
                            </td>
                          );
                        })}
                        <td className="sticky right-0 z-10 bg-white px-4 py-2 border-l border-gray-100 text-center">
                          <span className="text-sm font-bold" style={{ color: utilColor }}>
                            {Math.round(util * 100)}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-gray-500">
            <span className="font-semibold text-gray-600">Status proyecto:</span>
            {Object.entries(STATUS_LABEL).map(([key, label]) => (
              <span key={key} className="flex items-center gap-1">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLOR[key] }} />
                {label}
              </span>
            ))}
            <span className="flex items-center gap-1 ml-2">
              <AlertTriangle className="w-3 h-3 text-red-500" /> Conflicto (2+ asignaciones)
            </span>
          </div>
        </div>
      </main>

      {cellDetail && (
        <CellAssignModal
          tech={cellDetail.tech}
          date={cellDetail.date}
          assigns={cellDetail.assigns}
          projectStatusMap={cellDetail.projectStatusMap}
          onClose={() => setCellDetail(null)}
        />
      )}
    </div>
  );
}
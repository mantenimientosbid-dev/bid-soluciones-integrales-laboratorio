import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2, Pencil, Check, X } from "lucide-react";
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
  programado:      "Programado",
  en_tiempo:       "En tiempo",
  riesgo:          "Riesgo",
  retraso_menor:   "Retraso menor",
  retraso_critico: "Retraso crítico",
  espera_material: "Espera material",
  finalizado:      "Finalizado",
};

function StatusBadge({ status }) {
  const bg = STATUS_COLOR[status] || "#868E96";
  const isLight = status === "riesgo";
  return (
    <span
      className="inline-block px-2 py-0.5 rounded text-xs font-semibold"
      style={{ backgroundColor: bg, color: isLight ? "#013144" : "#fff" }}
    >
      {STATUS_LABEL[status] || status}
    </span>
  );
}

function ProgressBar({ value }) {
  const pct = Math.min(100, Math.max(0, value || 0));
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-gray-200 rounded-full h-2">
        <div
          className="h-2 rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: "#013144" }}
        />
      </div>
      <span className="text-xs text-gray-500 w-8 text-right">{pct}%</span>
    </div>
  );
}

export default function OpsProjectTable({ projects, onDelete, onUpdateEndDate }) {
  const [cityFilter, setCityFilter] = useState("");
  const [editingEndId, setEditingEndId] = useState(null);
  const [endDateValue, setEndDateValue] = useState("");
  const navigate = useNavigate();

  const cities = useMemo(() => {
    const set = new Set(projects.map(p => p.city).filter(Boolean));
    return Array.from(set).sort();
  }, [projects]);

  const filtered = useMemo(() => {
    if (!cityFilter) return projects;
    return projects.filter(p => p.city === cityFilter);
  }, [projects, cityFilter]);

  const startEditEnd = (p) => {
    setEditingEndId(p.id);
    setEndDateValue(p.end_date || "");
  };
  const saveEditEnd = () => {
    if (editingEndId && onUpdateEndDate) onUpdateEndDate(editingEndId, endDateValue);
    setEditingEndId(null);
  };
  const handleDelete = (p) => {
    if (window.confirm(`¿Eliminar el proyecto "${p.title || p.id}"? Esta acción no se puede deshacer.`)) {
      if (onDelete) onDelete(p.id);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
        <h2 className="font-bold text-base" style={{ color: "#013144" }}>Proyectos</h2>
        <select
          value={cityFilter}
          onChange={e => setCityFilter(e.target.value)}
          className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 outline-none focus:ring-2"
          style={{ minWidth: 140 }}
        >
          <option value="">Todas las ciudades</option>
          {cities.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
              <th className="text-left px-5 py-3 font-semibold">Nombre</th>
              <th className="text-left px-5 py-3 font-semibold">Ciudad</th>
              <th className="text-left px-5 py-3 font-semibold">Inicio</th>
              <th className="text-left px-5 py-3 font-semibold">Fin</th>
              <th className="text-left px-5 py-3 font-semibold">Estado</th>
              <th className="text-left px-5 py-3 font-semibold w-40">Avance</th>
              <th className="text-left px-5 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-10 text-gray-400">
                  No hay proyectos
                </td>
              </tr>
            ) : (
              filtered.map(p => (
                <tr
                  key={p.id}
                  onClick={() => navigate(`/OpsProjectDetail?id=${p.id}`)}
                  className="border-t border-gray-50 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <td className="px-5 py-3 font-medium text-gray-800">{p.title || "—"}{p.service_type ? ` - ${p.service_type}` : ""}</td>
                  <td className="px-5 py-3 text-gray-500">{p.city || "—"}</td>
                  <td className="px-5 py-3 text-gray-500">{formatearFecha(p.start_date)}</td>
                  <td className="px-5 py-3 text-gray-500">
                    {editingEndId === p.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="date"
                          value={endDateValue}
                          onChange={e => setEndDateValue(e.target.value)}
                          className="text-xs border border-gray-200 rounded-lg px-2 py-1 outline-none focus:ring-1"
                        />
                        <button onClick={(e) => { e.stopPropagation(); saveEditEnd(); }} className="p-1 rounded-lg text-green-600 hover:bg-green-50"><Check className="w-3.5 h-3.5" /></button>
                        <button onClick={(e) => { e.stopPropagation(); setEditingEndId(null); }} className="p-1 rounded-lg text-gray-400 hover:bg-gray-100"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    ) : (
                      <span>{formatearFecha(p.end_date)}</span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={p.status} />
                    {p.status_reason && (
                      <p className={`text-xs mt-1 ${
                        p.status === "retraso_critico" ? "text-red-600 font-medium" :
                        p.status === "retraso_menor" ? "text-orange-600 font-medium" :
                        "text-gray-400"
                      }`}>{p.status_reason}</p>
                    )}
                  </td>
                  <td className="px-5 py-3"><ProgressBar value={p.progress} /></td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1">
                      {editingEndId !== p.id && (
                        <button
                          onClick={(e) => { e.stopPropagation(); startEditEnd(p); }}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
                          title="Editar fecha de fin"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={(e) => { e.stopPropagation(); handleDelete(p); }}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Eliminar proyecto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
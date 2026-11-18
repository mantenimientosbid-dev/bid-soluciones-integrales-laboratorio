import React, { useState } from "react";
import { Plus, AlertTriangle } from "lucide-react";
import AssignBiderModal from "./AssignBiderModal";
import { formatearFecha } from "./fechaUtils";

const SHIFT_LABEL = { media_jornada: "Media jornada", jornada_completa: "Jornada completa", dia_especial: "Día especial" };

const fmt = (n) => n != null ? `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "—";

export default function TabBiders({ assignments, project, onRefresh }) {
  const [showModal, setShowModal] = useState(false);

  const sorted = [...assignments].sort((a, b) => (a.date > b.date ? -1 : 1));
  const totalMO = assignments.reduce((s, a) => s + (a.cost_day || 0), 0);
  const budget = project.budget_labor || 0;
  const overBudget = budget > 0 && totalMO > budget;

  return (
    <div className="pb-8">
      {/* Summary + action */}
      <div className="flex flex-wrap items-start gap-4 mb-5">
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-3 flex flex-col gap-0.5"
          style={{ borderLeft: "4px solid #FFCC16" }}>
          <span className="text-xs text-gray-500 font-semibold uppercase tracking-wide">Costo MO real</span>
          <span className="text-2xl font-bold" style={{ color: "#013144" }}>{fmt(totalMO)}</span>
        </div>
        {budget > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-3 flex flex-col gap-0.5"
            style={{ borderLeft: `4px solid ${overBudget ? "#E03131" : "#2E9E5B"}` }}>
            <span className="text-xs text-gray-500 font-semibold uppercase tracking-wide">Presupuesto MO</span>
            <span className="text-2xl font-bold" style={{ color: overBudget ? "#E03131" : "#013144" }}>{fmt(budget)}</span>
          </div>
        )}
        <button
          onClick={() => setShowModal(true)}
          className="ml-auto flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
          style={{ backgroundColor: "#FFCC16", color: "#013144" }}
        >
          <Plus className="w-4 h-4" /> Asignar técnico
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <th className="text-left px-4 py-3 font-semibold">Técnico</th>
                <th className="text-left px-4 py-3 font-semibold">Fecha</th>
                <th className="text-left px-4 py-3 font-semibold">Turno</th>
                <th className="text-right px-4 py-3 font-semibold">Horas</th>
                <th className="text-right px-4 py-3 font-semibold">Costo día</th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-8 text-gray-400">Sin asignaciones</td></tr>
              ) : sorted.map(a => (
                <tr key={a.id} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-2.5 font-medium text-gray-800">
                    <span className="flex items-center gap-1.5">
                      {a.technician_name || a.technician_id || "—"}
                      {a.is_conflict && (
                        <span title="Conflicto: técnico con doble asignación" className="inline-flex items-center gap-0.5 text-amber-600">
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-gray-500">{formatearFecha(a.date)}</td>
                  <td className="px-4 py-2.5 text-gray-500">{SHIFT_LABEL[a.shift] || a.shift || "—"}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{a.hours ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right font-semibold" style={{ color: "#013144" }}>{fmt(a.cost_day)}</td>
                </tr>
              ))}
            </tbody>
            {sorted.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-gray-200 bg-gray-50">
                  <td colSpan={4} className="px-4 py-2.5 text-sm font-bold text-gray-600">Total</td>
                  <td className="px-4 py-2.5 text-right font-bold text-base" style={{ color: "#013144" }}>{fmt(totalMO)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {showModal && (
        <AssignBiderModal
          projectId={project.id}
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); onRefresh?.(); }}
        />
      )}
    </div>
  );
}
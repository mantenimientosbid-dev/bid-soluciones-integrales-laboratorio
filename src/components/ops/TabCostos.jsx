import React from "react";

const fmt = n => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

function CostRow({ label, value, sub, highlight }) {
  return (
    <div className={`flex justify-between items-center py-3 px-5 ${sub ? "pl-10 text-gray-500" : ""}`}
      style={highlight ? { backgroundColor: "#013144", borderRadius: 12, color: "#fff", marginTop: 8 } : {}}>
      <span className={`text-sm ${highlight ? "font-bold text-white" : sub ? "text-gray-500" : "font-semibold text-gray-700"}`}>{label}</span>
      <span className={`font-bold ${highlight ? "text-yellow-300 text-lg" : "text-gray-800"}`}>{fmt(value)}</span>
    </div>
  );
}

export default function TabCostos({ project, assignments, materials }) {
  const moReal      = assignments.reduce((s, a) => s + (a.cost_day || 0), 0);
  const matsReal    = materials.reduce((s, m) => s + (m.cost_real || 0), 0);
  const totalReal   = moReal + matsReal;
  const revenue     = project.revenue || 0;
  const rentabilidad = revenue - totalReal;
  const margin      = revenue > 0 ? ((rentabilidad / revenue) * 100).toFixed(1) : null;

  return (
    <div className="pb-8 max-w-lg">
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
        <div className="px-5 py-4 border-b border-gray-100 bg-gray-50">
          <h2 className="font-bold text-sm uppercase tracking-wide" style={{ color: "#013144" }}>Resumen de costos</h2>
        </div>
        <div className="divide-y divide-gray-50">
          <CostRow label="Mano de obra real (MO)"    value={moReal} />
          {project.budget_labor    > 0 && <CostRow label="Presupuesto MO"    value={project.budget_labor} sub />}
          <CostRow label="Materiales real"           value={matsReal} />
          {project.budget_materials > 0 && <CostRow label="Presupuesto materiales" value={project.budget_materials} sub />}

          <div className="flex justify-between items-center py-3 px-5 border-t border-gray-200 mt-2">
            <span className="text-sm font-bold text-gray-700">Total costos</span>
            <span className="font-bold text-gray-900 text-base">{fmt(totalReal)}</span>
          </div>

          <div className="flex justify-between items-center py-3 px-5">
            <span className="text-sm font-semibold text-gray-700">Ingresos (revenue)</span>
            <span className="font-semibold text-gray-700">{fmt(revenue)}</span>
          </div>
        </div>

        <div className="px-5 py-4">
          <CostRow
            label={`Rentabilidad${margin ? ` (${margin}%)` : ""}`}
            value={rentabilidad}
            highlight
          />
          {rentabilidad < 0 && (
            <p className="text-xs text-red-500 mt-2 px-1">⚠️ Los costos superan los ingresos del proyecto.</p>
          )}
        </div>
      </div>
    </div>
  );
}
import React, { useState } from "react";
import { CheckCircle, Clock, AlertTriangle, TrendingUp } from "lucide-react";

const PLANS = [
  {
    id: "1mes",
    label: "Plan 1 Mes",
    months: 1,
    subtitle: "Resolución inmediata",
    color: "text-red-600",
    bgColor: "bg-red-50",
    borderColor: "border-red-200",
    badge: "URGENTE",
    badgeColor: "bg-red-500",
    description: "Todos los servicios ejecutados en un solo mes",
  },
  {
    id: "3meses",
    label: "Plan 3 Meses",
    months: 3,
    subtitle: "Más popular",
    color: "text-blue-700",
    bgColor: "bg-blue-50",
    borderColor: "border-blue-200",
    badge: "POPULAR",
    badgeColor: "bg-blue-500",
    description: "Servicios distribuidos por prioridad en 3 etapas",
  },
  {
    id: "6meses",
    label: "Plan 6 Meses",
    months: 6,
    subtitle: "Mantenimiento preventivo",
    color: "text-emerald-700",
    bgColor: "bg-emerald-50",
    borderColor: "border-emerald-200",
    badge: "PREVENTIVO",
    badgeColor: "bg-emerald-500",
    description: "Programa mensual sostenido en 6 etapas",
  },
  {
    id: "1año",
    label: "Plan Anual",
    months: 12,
    subtitle: "Máxima planeación",
    color: "text-purple-700",
    bgColor: "bg-purple-50",
    borderColor: "border-purple-200",
    badge: "ANUAL",
    badgeColor: "bg-purple-500",
    description: "Visitas mensuales programadas durante todo el año",
  },
];

const PRIORITY_COLORS = {
  urgente: "bg-red-100 text-red-700",
  alta:    "bg-orange-100 text-orange-700",
  media:   "bg-blue-100 text-blue-700",
  baja:    "bg-gray-100 text-gray-500",
};

function distributePlan(issues, months) {
  const priorityOrder = { urgente: 0, alta: 1, media: 2, baja: 3 };
  const sorted = [...issues].sort((a, b) =>
    (priorityOrder[a.issue?.priority] ?? 2) - (priorityOrder[b.issue?.priority] ?? 2)
  );

  if (months === 1) return [{ month: 1, issues: sorted }];

  const batches = Array.from({ length: months }, (_, i) => ({ month: i + 1, issues: [] }));
  const groups = [
    sorted.filter(i => i.issue?.priority === "urgente"),
    sorted.filter(i => i.issue?.priority === "alta"),
    sorted.filter(i => i.issue?.priority === "media"),
    sorted.filter(i => i.issue?.priority === "baja"),
  ].filter(g => g.length > 0);

  const monthsPerGroup = Math.max(1, Math.floor(months / groups.length));
  let monthIdx = 0;

  groups.forEach((group, gi) => {
    const start = monthIdx;
    const end = gi === groups.length - 1 ? months : Math.min(start + monthsPerGroup, months);
    const numMonths = end - start;
    const perMonth = Math.ceil(group.length / numMonths);
    group.forEach((issue, i) => {
      const target = start + Math.floor(i / perMonth);
      batches[Math.min(target, months - 1)].issues.push(issue);
    });
    monthIdx = end;
  });

  return batches.filter(b => b.issues.length > 0);
}

export default function CondoMaintenancePlans({ issues }) {
  const [selected, setSelected] = useState("3meses");

  const plan = PLANS.find(p => p.id === selected);
  const batches = plan ? distributePlan(issues, plan.months) : [];
  const totalIssues = issues.length;
  const avgPerMonth = batches.length > 0 ? Math.round(totalIssues / batches.length * 10) / 10 : 0;

  return (
    <div>
      {/* Plan selector */}
      <div className="grid grid-cols-4 gap-1.5 mb-5 bg-gray-100 p-1 rounded-2xl">
        {PLANS.map(p => (
          <button
            key={p.id}
            onClick={() => setSelected(p.id)}
            className={`py-2 rounded-xl text-xs font-bold transition-all ${
              selected === p.id
                ? "bg-white text-[#0F2554] shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            {p.months === 12 ? "1 Año" : `${p.months} ${p.months === 1 ? "Mes" : "Meses"}`}
          </button>
        ))}
      </div>

      {/* Selected plan detail */}
      {plan && (
        <div className={`${plan.bgColor} border ${plan.borderColor} rounded-2xl p-5 mb-4`}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className={`font-black text-lg ${plan.color}`}>{plan.label}</h3>
                <span className={`${plan.badgeColor} text-white text-[10px] px-2 py-0.5 rounded-full font-bold`}>
                  {plan.badge}
                </span>
              </div>
              <p className="text-xs text-gray-500">{plan.description}</p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="bg-white/70 rounded-xl p-2.5 text-center">
              <p className={`text-2xl font-black ${plan.color}`}>{totalIssues}</p>
              <p className="text-[10px] text-gray-500 mt-0.5">servicios totales</p>
            </div>
            <div className="bg-white/70 rounded-xl p-2.5 text-center">
              <p className={`text-2xl font-black ${plan.color}`}>{batches.length}</p>
              <p className="text-[10px] text-gray-500 mt-0.5">meses activos</p>
            </div>
            <div className="bg-white/70 rounded-xl p-2.5 text-center">
              <p className={`text-2xl font-black ${plan.color}`}>{avgPerMonth}</p>
              <p className="text-[10px] text-gray-500 mt-0.5">servicios/mes</p>
            </div>
          </div>

          <div className={`h-px border-t ${plan.borderColor} mb-3`} />

          {/* Monthly schedule */}
          <p className="text-xs font-bold text-gray-600 mb-2 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Programa de servicios
          </p>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {batches.map(batch => (
              <div key={batch.month} className="bg-white/60 rounded-xl p-3">
                <p className={`text-xs font-bold ${plan.color} mb-2`}>
                  📅 Mes {batch.month} — {batch.issues.length} servicio{batch.issues.length > 1 ? "s" : ""}
                </p>
                <div className="space-y-1.5">
                  {batch.issues.map(photo => (
                    <div key={photo.id} className="flex items-center gap-2">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${PRIORITY_COLORS[photo.issue?.priority] || "bg-gray-100 text-gray-500"}`}>
                        {photo.issue?.priority || "—"}
                      </span>
                      <p className="text-xs text-gray-700 truncate">{photo.issue?.issue_title}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Comparison table */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5" /> Comparar planes
        </p>
        <div className="space-y-2">
          {PLANS.map(p => {
            const b = distributePlan(issues, p.months);
            const activeMonths = b.length;
            const max = b.reduce((m, batch) => Math.max(m, batch.issues.length), 0);
            return (
              <button
                key={p.id}
                onClick={() => setSelected(p.id)}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                  selected === p.id ? `${p.bgColor} ${p.borderColor}` : "border-transparent hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  {selected === p.id && <CheckCircle className={`w-4 h-4 ${p.color}`} />}
                  <span className={`text-sm font-semibold ${selected === p.id ? p.color : "text-gray-700"}`}>
                    {p.label}
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${p.badgeColor} text-white`}>
                    {p.badge}
                  </span>
                </div>
                <div className="text-right">
                  <p className={`text-sm font-black ${selected === p.id ? p.color : "text-gray-700"}`}>
                    {activeMonths} {activeMonths === 1 ? "mes" : "meses"}
                  </p>
                  <p className="text-[10px] text-gray-400">máx. {max} servicios/mes</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
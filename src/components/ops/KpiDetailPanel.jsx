import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { formatearFecha } from "./fechaUtils";

const STATUS_COLOR = {
  programado: "#1E6F92", en_tiempo: "#2E9E5B", riesgo: "#FFCC16",
  retraso_menor: "#F08C00", retraso_critico: "#E03131",
  espera_material: "#7048E8", finalizado: "#868E96",
};
const STATUS_LABEL = {
  programado: "Programado", en_tiempo: "En tiempo", riesgo: "Riesgo",
  retraso_menor: "Retraso menor", retraso_critico: "Retraso crítico",
  espera_material: "Espera material", finalizado: "Finalizado",
};
const SHIFT_LABEL = {
  media_jornada: "Media jornada",
  jornada_completa: "Jornada completa",
  dia_especial: "Día especial",
};

function StatusBadge({ status }) {
  const bg = STATUS_COLOR[status] || "#868E96";
  const isLight = status === "riesgo";
  return (
    <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: bg, color: isLight ? "#013144" : "#fff" }}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

function daysBetween(from, to) {
  const d1 = new Date(from + "T00:00:00");
  const d2 = new Date(to + "T00:00:00");
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

function ItemRow({ children, onClick }) {
  return (
    <div
      onClick={onClick}
      className="bg-white rounded-lg border border-gray-100 px-4 py-3 hover:border-[#FFCC16] hover:shadow-sm transition-all cursor-pointer"
    >
      {children}
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-gray-400 py-6 text-center">No hay elementos para mostrar.</p>;
}

export default function KpiDetailPanel({ kpiKey, kpiLabel, projects, assignments, alerts, today, onClose }) {
  const navigate = useNavigate();
  const go = (id) => navigate(`/OpsProjectDetail?id=${id}`);

  const content = useMemo(() => {
    switch (kpiKey) {
      case "active": {
        const items = projects.filter(p => p.status !== "finalizado");
        if (!items.length) return <Empty />;
        return items.map(p => (
          <ItemRow key={p.id} onClick={() => go(p.id)}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate" style={{ color: "#013144" }}>{p.title}</p>
                <p className="text-xs text-gray-400">{p.city || "Sin ciudad"} · {formatearFecha(p.start_date)} → {formatearFecha(p.end_date)}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={p.status} />
                <span className="text-xs font-medium text-gray-500">{p.progress || 0}%</span>
              </div>
            </div>
          </ItemRow>
        ));
      }
      case "upcoming": {
        const items = projects.filter(p => p.start_date && p.start_date > today)
          .sort((a, b) => a.start_date.localeCompare(b.start_date));
        if (!items.length) return <Empty />;
        return items.map(p => {
          const days = daysBetween(today, p.start_date);
          return (
            <ItemRow key={p.id} onClick={() => go(p.id)}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="font-semibold text-sm truncate" style={{ color: "#013144" }}>{p.title}</p>
                  <p className="text-xs text-gray-400">Inicia: {formatearFecha(p.start_date)}</p>
                </div>
                <span className="text-xs font-semibold px-2 py-1 rounded-lg" style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
                  en {days} {days === 1 ? "día" : "días"}
                </span>
              </div>
            </ItemRow>
          );
        });
      }
      case "finished": {
        const items = projects.filter(p => p.status === "finalizado");
        if (!items.length) return <Empty />;
        return items.map(p => (
          <ItemRow key={p.id} onClick={() => go(p.id)}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="font-semibold text-sm truncate" style={{ color: "#013144" }}>{p.title}</p>
              <span className="text-xs text-gray-400">Fin: {formatearFecha(p.end_date)}</span>
            </div>
          </ItemRow>
        ));
      }
      case "atRisk": {
        const items = projects.filter(p => ["riesgo", "retraso_menor", "retraso_critico", "espera_material"].includes(p.status));
        if (!items.length) return <Empty />;
        return items.map(p => {
          let motivo = "";
          if (p.status === "retraso_critico" || p.status === "retraso_menor") {
            const overdue = daysBetween(p.end_date, today);
            motivo = `Retrasado ${Math.abs(overdue)} días (venció el ${formatearFecha(p.end_date)})`;
          } else if (p.status === "riesgo") {
            const left = daysBetween(today, p.end_date);
            motivo = `Vence en ${Math.max(0, left)} días`;
          } else if (p.status === "espera_material") {
            motivo = "Detenido por material";
          }
          return (
            <ItemRow key={p.id} onClick={() => go(p.id)}>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                <p className="font-semibold text-sm truncate" style={{ color: "#013144" }}>{p.title}</p>
                <StatusBadge status={p.status} />
              </div>
              <p className="text-xs text-orange-600 font-medium">{motivo}</p>
            </ItemRow>
          );
        });
      }
      case "busyTechs": {
        const todays = assignments.filter(a => a.date === today);
        const byTech = {};
        todays.forEach(a => {
          if (!byTech[a.technician_id]) byTech[a.technician_id] = { name: a.technician_name || a.technician_id, projects: [] };
          const proj = projects.find(p => p.id === a.project_id);
          byTech[a.technician_id].projects.push(proj?.title || a.project_id);
        });
        const techs = Object.values(byTech);
        if (!techs.length) return <Empty />;
        return techs.map((b, i) => (
          <ItemRow key={i} onClick={null}>
            <p className="font-semibold text-sm" style={{ color: "#013144" }}>{b.name}</p>
            <p className="text-xs text-gray-400 mt-0.5">{b.projects.join(", ")}</p>
          </ItemRow>
        ));
      }
      case "conflicts": {
        const byTechDate = {};
        assignments.forEach(a => {
          if (!a.technician_id || !a.date) return;
          const k = `${a.technician_id}|${a.date}`;
          if (!byTechDate[k]) byTechDate[k] = { technician_name: a.technician_name || a.technician_id, date: a.date, items: [] };
          const proj = projects.find(p => p.id === a.project_id);
          byTechDate[k].items.push({
            project_id: a.project_id,
            project: proj?.title || a.project_id,
            shift: a.shift,
            hours: a.hours,
          });
        });
        const conflictGroups = Object.values(byTechDate).filter(g => g.items.length >= 2);
        if (!conflictGroups.length) return <Empty />;
        return conflictGroups.map((g, i) => (
          <ItemRow key={i} onClick={g.items[0]?.project_id ? () => go(g.items[0].project_id) : null}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="font-semibold text-sm" style={{ color: "#013144" }}>{g.technician_name}</p>
              <span className="text-xs text-gray-400">{formatearFecha(g.date)}</span>
            </div>
            <div className="space-y-1">
              {g.items.map((item, j) => (
                <div key={j} className="flex items-center justify-between text-xs">
                  <span className="text-gray-600 truncate">{item.project}</span>
                  <span className="text-gray-400 ml-2 whitespace-nowrap">
                    {SHIFT_LABEL[item.shift] || item.shift || "—"}
                    {item.hours ? ` · ${item.hours}h` : ""}
                  </span>
                </div>
              ))}
            </div>
          </ItemRow>
        ));
      }
      case "avgProgress": {
        const items = projects.filter(p => p.status !== "finalizado");
        if (!items.length) return <Empty />;
        return items.map(p => {
          const pct = Math.min(100, Math.max(0, p.progress || 0));
          return (
            <ItemRow key={p.id} onClick={() => go(p.id)}>
              <p className="font-semibold text-sm truncate mb-2" style={{ color: "#013144" }}>{p.title}</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-gray-200 rounded-full h-2">
                  <div className="h-2 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: "#013144" }} />
                </div>
                <span className="text-xs text-gray-500 w-8 text-right">{pct}%</span>
              </div>
            </ItemRow>
          );
        });
      }
      case "alerts": {
        if (!alerts.length) return <Empty />;
        return alerts.map(a => {
          const proj = projects.find(p => p.id === a.project_id);
          const isCritical = a.severity === "critical";
          return (
            <ItemRow key={a.id} onClick={a.project_id ? () => go(a.project_id) : null}>
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isCritical ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>
                  {isCritical ? "CRÍTICA" : "ALERTA"}
                </span>
                <p className="font-semibold text-sm" style={{ color: "#013144" }}>{a.title}</p>
              </div>
              {a.message && <p className="text-xs text-gray-500 mt-0.5">{a.message}</p>}
              {proj && <p className="text-xs text-gray-400 mt-1">Proyecto: {proj.title}</p>}
            </ItemRow>
          );
        });
      }
      default:
        return <Empty />;
    }
  }, [kpiKey, projects, assignments, alerts, today]);

  return (
    <div
      className="bg-[#F4F6F8] rounded-xl border-2 border-[#FFCC16] shadow-lg overflow-hidden mb-8"
      style={{ animation: "kpiSlideDown 0.25s ease-out" }}
    >
      <style>{`@keyframes kpiSlideDown { from { opacity: 0; transform: translateY(-12px); } to { opacity: 1; transform: translateY(0); } }`}</style>
      <div className="flex items-center justify-between px-5 py-3 border-b border-[#FFCC16]/30 bg-white">
        <h3 className="font-bold text-sm" style={{ color: "#013144" }}>Detalle: {kpiLabel}</h3>
        <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 transition-colors">
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>
      <div className="p-4 flex flex-col gap-2 max-h-[420px] overflow-y-auto">
        {content}
      </div>
    </div>
  );
}
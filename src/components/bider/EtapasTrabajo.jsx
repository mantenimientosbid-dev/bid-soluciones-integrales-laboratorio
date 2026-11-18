import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Loader2, ListChecks } from "lucide-react";

const BID_NAVY = "#013144";

function fmtDate(d) {
  if (!d) return "";
  try { return new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("es-MX", { day: "2-digit", month: "short" }); }
  catch { return d; }
}

// El técnico VE las etapas (OpStage) de su trabajo. Solo lectura (los cambios de estado
// se hacen desde "Mi día"). Doble ciego: sin costos. Reusa getMyJobStages (valida dueño).
export default function EtapasTrabajo({ order }) {
  const { data, isLoading } = useQuery({
    queryKey: ["my-job-stages", order.id],
    queryFn: async () => {
      const r = await base44.functions.invoke("getMyJobStages", { order_id: order.id });
      return r?.data ?? r;
    },
    staleTime: 30000,
    refetchInterval: 60000,
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-4 flex justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-gray-300" />
      </div>
    );
  }
  if (!data || data.error) return null;
  if (!data.has_project || !data.stages || data.stages.length === 0) return null;

  const stages = data.stages;

  return (
    <div className="bg-white rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-1">
        <ListChecks className="w-4 h-4" style={{ color: BID_NAVY }} />
        <p className="font-bold text-sm" style={{ color: BID_NAVY }}>Etapas del trabajo</p>
        {data.project_title && <span className="text-[10px] text-gray-400 truncate ml-auto">{data.project_title}</span>}
      </div>
      <p className="text-xs text-gray-500 mb-3">{data.hechas} de {data.total} completadas · {data.progress_pct}%</p>

      {/* Barra */}
      <div className="h-2 rounded-full bg-gray-100 overflow-hidden mb-4">
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${data.progress_pct}%`, background: `linear-gradient(90deg, ${BID_NAVY}, #2E9E5B)` }} />
      </div>

      {/* Lista compacta de etapas */}
      <div className="space-y-1.5">
        {stages.map((s, i) => {
          const done = s.client_status === "hecha";
          const prog = s.client_status === "en_progreso";
          const color = done ? "#16A34A" : prog ? "#2E9E5B" : "#1E6F92";
          const label = done ? "Hecha" : prog ? "En progreso" : "Pendiente";
          return (
            <div key={s.id || i} className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0"
                style={{ backgroundColor: color + "22", color }}>{i + 1}</span>
              <span className={`text-sm flex-1 truncate ${done ? "text-gray-400 line-through" : "text-gray-700 font-medium"}`}>{s.name}</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                style={{ backgroundColor: color + "22", color }}>{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Loader2, CheckCircle2, CircleDashed, Clock, Zap } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function fmtDate(d) {
  if (!d) return "";
  try {
    return new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
  } catch {
    return d;
  }
}

// Cronograma/avance del proyecto del cliente (etapas OpStage). Doble ciego: sin costos.
// Reusa getMyProjectStages (función backend segura por dueño). Mobile-first.
export default function CronogramaEtapas({ orderId }) {
  const { data, isLoading } = useQuery({
    queryKey: ["my-project-stages", orderId],
    queryFn: async () => {
      const r = await base44.functions.invoke("getMyProjectStages", { order_id: orderId });
      return r?.data ?? r;
    },
    enabled: !!orderId,
    staleTime: 30000,
    refetchInterval: 60000,
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 p-6 flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
      </div>
    );
  }
  if (!data || data.error) return null;
  if (!data.has_project || !data.stages || data.stages.length === 0) return null;

  const stages = data.stages;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-6">
      <h2 className="font-bold text-[#0A1628] mb-1">Cronograma de tu proyecto</h2>
      <p className="text-xs text-gray-500 mb-4">{data.summary}</p>

      {/* Barra de avance */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-semibold text-gray-600">Avance</span>
          <span className="text-xs font-bold" style={{ color: BID_NAVY }}>{data.progress_pct}%</span>
        </div>
        <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${data.progress_pct}%`, background: `linear-gradient(90deg, ${BID_NAVY}, ${BID_GOLD})` }}
          />
        </div>
      </div>

      {/* Timeline de etapas */}
      <div className="space-y-0">
        {stages.map((s, i) => {
          const isDone = s.client_status === "hecha";
          const isCurrent = s.client_status === "en_progreso";
          const isLast = i === stages.length - 1;
          return (
            <div key={i} className="flex gap-3">
              {/* Rail */}
              <div className="flex flex-col items-center">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2"
                  style={{
                    backgroundColor: isDone ? BID_NAVY : isCurrent ? BID_GOLD : "#fff",
                    borderColor: isDone ? BID_NAVY : isCurrent ? BID_GOLD : "#D1D5DB",
                  }}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-white" />
                  ) : isCurrent ? (
                    <Clock className="w-3.5 h-3.5" style={{ color: BID_NAVY }} />
                  ) : (
                    <CircleDashed className="w-3.5 h-3.5 text-gray-300" />
                  )}
                </div>
                {!isLast && (
                  <div className="w-0.5 flex-1" style={{ minHeight: 28, backgroundColor: isDone ? BID_NAVY : "#E5E7EB" }} />
                )}
              </div>
              {/* Contenido */}
              <div className={`flex-1 ${isLast ? "" : "pb-4"}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`text-sm font-semibold ${isDone ? "text-gray-500 line-through" : isCurrent ? "text-[#0A1628]" : "text-gray-700"}`}>
                    {s.name}
                  </p>
                  {isDone && s.adelantada && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "#FFF8E6", color: BID_NAVY }}>
                      <Zap className="w-2.5 h-2.5" /> Adelantada
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: isDone ? "#ECFDF5" : isCurrent ? "#EFF6FF" : "#F3F4F6",
                      color: isDone ? "#047857" : isCurrent ? "#1D4ED8" : "#6B7280",
                    }}
                  >
                    {isDone ? "Hecha" : isCurrent ? "En progreso" : "Pendiente"}
                  </span>
                  {(s.start_date || s.end_date) && (
                    <span className="text-[11px] text-gray-400">
                      {s.start_date ? fmtDate(s.start_date) : ""}{s.start_date && s.end_date ? " – " : ""}{s.end_date ? fmtDate(s.end_date) : ""}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
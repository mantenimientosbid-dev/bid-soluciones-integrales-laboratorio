import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Clock, MapPin } from "lucide-react";
import { getStage } from "@/lib/biderStages";

const BID_NAVY = "#013144";

// Sección "En curso" (proyectos de varios días, en servicio, no de hoy). Muestra avance
// de etapas y es accesible cualquier día mientras siga activo. Reusa getMyJobStages.
function EnCursoCard({ order, onOpen }) {
  const stage = getStage(order);
  const service = order.services?.map((s) => s.service_name).filter(Boolean).join(", ") || "Servicio";
  const addr = order.service_address || "";
  const shortAddr = addr ? addr.split(",").slice(0, 2).join(",").trim() : "—";

  const { data, isLoading } = useQuery({
    queryKey: ["my-job-stages", order.id],
    queryFn: async () => {
      const r = await base44.functions.invoke("getMyJobStages", { order_id: order.id });
      return r?.data ?? r;
    },
    staleTime: 60000,
  });

  const pct = data?.progress_pct ?? null;
  const hasStages = data?.has_project && data?.stages?.length > 0;

  return (
    <button onClick={() => onOpen(order)}
      className="w-full text-left bg-white rounded-2xl p-3.5 shadow-sm active:scale-[0.99] transition-transform"
      style={{ borderLeft: `4px solid ${stage.dot}` }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm truncate" style={{ color: BID_NAVY }}>{service}</p>
          <p className="text-xs text-gray-500 truncate">{order.client_name || order.client_email}</p>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
          style={{ backgroundColor: stage.bg, color: stage.color }}>{stage.label}</span>
      </div>
      <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-400">
        <span className="flex items-center gap-1 shrink-0"><Clock className="w-3 h-3" />{order.service_date || "—"}</span>
        <span className="flex items-center gap-1 truncate"><MapPin className="w-3 h-3" />{shortAddr}</span>
      </div>

      {/* Avance de etapas (punto 4 en vista En curso) */}
      {isLoading ? (
        <div className="flex justify-center mt-2"><Loader2 className="w-4 h-4 animate-spin text-gray-300" /></div>
      ) : hasStages ? (
        <div className="mt-2.5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold text-gray-500">{data.hechas}/{data.total} etapas</span>
            <span className="text-[10px] font-bold" style={{ color: BID_NAVY }}>{pct}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${BID_NAVY}, #2E9E5B)` }} />
          </div>
          {data.current_stage_name && (
            <p className="text-[10px] text-gray-500 mt-1 truncate">En curso: <b style={{ color: BID_NAVY }}>{data.current_stage_name}</b></p>
          )}
        </div>
      ) : (
        <p className="text-[10px] text-gray-400 mt-2">Proyecto activo · toca para ver detalle</p>
      )}
    </button>
  );
}

export default function EnCursoSection({ orders = [], onOpen }) {
  if (!orders.length) return null;
  return (
    <div className="px-4 mt-6 space-y-2.5">
      <p className="text-xs font-bold uppercase" style={{ color: BID_NAVY }}>● En curso (proyectos de varios días)</p>
      {orders.map((o) => (
        <EnCursoCard key={o.id} order={o} onOpen={onOpen} />
      ))}
    </div>
  );
}
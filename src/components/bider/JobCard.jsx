import React from "react";
import { Clock, MapPin } from "lucide-react";
import { getStage } from "@/lib/biderStages";

export default function JobCard({ order, onOpen, highlight }) {
  const stage = getStage(order);
  const service = order.services?.map(s => s.service_name).filter(Boolean).join(", ") || "Servicio";
  const addr = order.service_address || "";
  const shortAddr = addr ? addr.split(",").slice(0, 2).join(",").trim() : "—";

  return (
    <button
      onClick={() => onOpen(order)}
      className="w-full text-left bg-white rounded-2xl p-3.5 shadow-sm active:scale-[0.99] transition-transform"
      style={{ borderLeft: `4px solid ${stage.dot}` }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm truncate" style={{ color: "#013144" }}>{service}</p>
          <p className="text-xs text-gray-500 truncate">{order.client_name || order.client_email}</p>
        </div>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
          style={{ backgroundColor: stage.bg, color: stage.color }}>{stage.label}</span>
      </div>
      <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
        <span className="flex items-center gap-1 shrink-0"><Clock className="w-3 h-3" />{order.service_time || "—"}</span>
        <span className="flex items-center gap-1 truncate"><MapPin className="w-3 h-3" />{shortAddr}</span>
      </div>
      {highlight && <p className="text-[10px] font-bold mt-1.5" style={{ color: "#C2410C" }}>● En curso ahora</p>}
      {order.assignment_notified_at && !order.assignment_confirmed_at && ["solicitado", "confirmado"].includes(order.status) && (
        <p className="text-[10px] font-bold mt-1.5 flex items-center gap-1" style={{ color: "#B45309" }}>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" /> Nuevo trabajo asignado
        </p>
      )}
    </button>
  );
}
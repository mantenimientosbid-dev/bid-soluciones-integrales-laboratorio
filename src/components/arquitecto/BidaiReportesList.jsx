import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ChevronDown, FileText, Mic } from "lucide-react";

const BID_NAVY = "#013144";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

// Visor de reportes BIDAI para el ADMIN. Lista los reportes guardados en un
// trabajo (orden del Pipeline o proyecto de Operaciones): fecha, quién lo hizo,
// audio/transcripción y la planeación resultante (etapas, materiales, perfiles).
export default function BidaiReportesList({ projectId, orderId }) {
  const [open, setOpen] = useState(false);
  const filter = projectId ? { project_id: projectId } : orderId ? { order_id: orderId } : null;
  const { data: reportes = [] } = useQuery({
    queryKey: ["bidai-reportes", projectId || "", orderId || ""],
    queryFn: () => base44.entities.BidaiReporte.filter(filter, "-created_date", 50),
    enabled: !!filter,
  });
  if (!reportes || reportes.length === 0) return null;

  return (
    <div className="mb-2">
      <button onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold"
        style={{ backgroundColor: "#F4F6F8", color: BID_NAVY }}>
        <span className="flex items-center gap-2"><FileText className="w-3.5 h-3.5" /> Reportes BIDAI ({reportes.length})</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-2 mt-2">
          {reportes.map((r) => (
            <div key={r.id} className="rounded-xl border border-gray-100 p-3 bg-white">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold" style={{ color: BID_NAVY }}>{r.work_label || "Reporte"}</p>
                <span className="text-[10px] text-gray-400">{new Date(r.created_date).toLocaleString("es-MX")}</span>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {r.created_by_name || "—"} · costo total {money(r.total_cost)} · {r.estimated_hours_total || 0} h
              </p>
              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px]">
                {(r.stages || []).length > 0 && <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>{(r.stages || []).length} etapas</span>}
                {(r.materials || []).length > 0 && <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>{(r.materials || []).length} materiales</span>}
                {(r.crew || []).length > 0 && <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}>{(r.crew || []).length} perfiles</span>}
                {r.cotizacion_id && <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">cotización generada</span>}
              </div>
              {r.audio_url && <a href={r.audio_url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 inline-flex items-center gap-1 mt-1"><Mic className="w-3 h-3" /> Audio</a>}
              {r.transcription && (
                <div className="mt-1.5">
                  <p className="text-[10px] text-gray-400 flex items-center gap-1"><Mic className="w-3 h-3" /> Transcripción</p>
                  <p className="text-xs text-gray-600 whitespace-pre-wrap mt-0.5">{r.transcription}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ChevronDown, ClipboardList, MapPin, Mic, Camera, Clock } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";

const BID_NAVY = "#013144";

// Visor de REPORTES DE VISITA del Responsable de Obra (para ADMIN y el propio
// RO). Muestra hora de llegada, conceptos reportados (texto/voz + fotos) y el
// reporte BIDAI resultante. Reusa BidaiReporte ya existente para la propuesta.
export default function ReportesVisitaList({ projectId }) {
  const [open, setOpen] = useState(false);
  const { data: reportes = [] } = useQuery({
    queryKey: ["reportes-visita", projectId],
    queryFn: () => base44.entities.ReporteVisita.filter({ project_id: projectId }, "-created_date", 50),
    enabled: !!projectId,
  });
  if (!reportes || reportes.length === 0) return null;

  return (
    <div className="mb-2">
      <button onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold"
        style={{ backgroundColor: "#F4F6F8", color: BID_NAVY }}>
        <span className="flex items-center gap-2"><ClipboardList className="w-3.5 h-3.5" /> Reportes de visita ({reportes.length})</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-2 mt-2">
          {reportes.map((r) => (
            <div key={r.id} className="rounded-xl border border-gray-100 p-3 bg-white">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <p className="text-xs font-bold" style={{ color: BID_NAVY }}>{r.work_label || "Visita"}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: r.status === "finalizado" ? "#DCFCE7" : "#FFF3D0", color: r.status === "finalizado" ? "#15803D" : "#946800" }}>{r.status === "finalizado" ? "Finalizado" : "En curso"}</span>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1"><Clock className="w-3 h-3" /> Llegada: {r.arrival_at ? new Date(r.arrival_at).toLocaleString("es-MX") : "—"}</p>
              <p className="text-[11px] text-gray-400">{r.ro_name || "—"}</p>
              {(r.arrival_lat || r.arrival_lat === 0) && (
                <p className="text-[11px] text-gray-400 flex items-center gap-1"><MapPin className="w-3 h-3" /> {Number(r.arrival_lat).toFixed(5)}, {Number(r.arrival_lng).toFixed(5)}</p>
              )}

              <div className="mt-2 space-y-2">
                {(r.concepts || []).map((c, i) => (
                  <div key={i} className="rounded-lg p-2" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
                    <p className="text-xs text-gray-700 whitespace-pre-wrap">{c.description || "—"}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {(c.photos || []).map((p, j) => (
                        <a key={j} href={p} target="_blank" rel="noreferrer" className="block">
                          <img src={p} alt={`foto ${j + 1}`} className="w-12 h-12 object-cover rounded-md border border-gray-200" />
                        </a>
                      ))}
                      {c.audio_url && <a href={c.audio_url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 inline-flex items-center gap-1"><Mic className="w-3 h-3" /> Audio</a>}
                    </div>
                  </div>
                ))}
                {(!r.concepts || r.concepts.length === 0) && <p className="text-[11px] text-gray-400">Sin conceptos reportados.</p>}
              </div>

              {r.bidai_reporte_id && (
                <p className="text-[11px] text-blue-600 mt-1.5">Propuesta BIDAI vinculada (ver en Reportes BIDAI).</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
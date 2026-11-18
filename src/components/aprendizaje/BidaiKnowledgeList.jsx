import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ChevronDown, Brain, FileText } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import AnalisisDetailModal from "./AnalisisDetailModal";

const BID_NAVY = "#013144";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX")}`;

// Lista compacta de análisis BIDAI (BidaiKnowledge) para un trabajo específico
// (lead / proyecto / orden). Se incrusta en el detalle del lead o del proyecto.
export default function BidaiKnowledgeList({ leadId, projectId, orderId }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const filter = leadId ? { lead_id: leadId } : projectId ? { project_id: projectId } : orderId ? { order_id: orderId } : null;

  const { data, isLoading } = useQuery({
    queryKey: ["bidai-knowledge-list", leadId || "", projectId || "", orderId || ""],
    queryFn: async () => {
      const r = await base44.functions.invoke("getBibliotecaAnalisis", filter);
      return r?.data ?? r;
    },
    enabled: !!filter,
  });

  const lista = data?.lista || [];

  if (!filter || (!isLoading && lista.length === 0)) return null;

  return (
    <div className="mb-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold"
        style={{ backgroundColor: "#F4F6F8", color: BID_NAVY }}
      >
        <span className="flex items-center gap-2">
          <Brain className="w-3.5 h-3.5" /> Análisis de BIDAI ({lista.length})
        </span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-1.5 mt-2">
          {isLoading ? (
            <p className="text-xs text-gray-400 px-3 py-2">Cargando...</p>
          ) : (
            lista.map((k) => (
              <button
                key={k.id}
                onClick={() => setSelectedId(k.id)}
                className="w-full text-left rounded-xl border border-gray-100 p-3 bg-white hover:border-blue-200 transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold truncate" style={{ color: BID_NAVY }}>{k.work_label || "Análisis"}</p>
                  <span className="text-[10px] text-gray-400 shrink-0">{k.analysis_date ? formatearFecha(k.analysis_date) : ""}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1 text-[10px]">
                  {k.especialidad && <span className="px-1.5 py-0.5 rounded" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>{k.especialidad}</span>}
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">{money(k.estimated_total_cost)}</span>
                  <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">{k.estimated_hours_total}h</span>
                  {k.cotizacion_id && <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">cotizado</span>}
                  {k.has_real && <span className="px-1.5 py-0.5 rounded bg-green-100 text-green-700">cerrado</span>}
                </div>
              </button>
            ))
          )}
        </div>
      )}

      <AnalisisDetailModal analysisId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
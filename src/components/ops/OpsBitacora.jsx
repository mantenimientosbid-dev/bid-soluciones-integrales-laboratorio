import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ClipboardList, Lock } from "lucide-react";

const BID_NAVY = "#013144";

const CATS = {
  trabajo: { label: "Trabajo", color: "#013144" },
  material: { label: "Material", color: "#1D4ED8" },
  complicacion: { label: "Complicación", color: "#C2410C" },
  solucion: { label: "Solución", color: "#16A34A" },
  extra: { label: "Extra", color: "#7C3AED" },
};

function fmtTS(d) {
  if (!d) return "";
  try { return new Date(d).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
  catch { return d; }
}

// Bitácora del técnico, SOLO LECTURA para admin/arquitecto dentro del proyecto en Ops.
// Resuelve el ServiceOrder.id real desde OpProject.order_id (puede ser lead id).
export default function OpsBitacora({ project }) {
  const queryClient = useQueryClient();

  // Resolver order_id real (ServiceOrder.id)
  const { data: orderId, isLoading: resolving } = useQuery({
    queryKey: ["ops-bitacora-orderid", project?.id],
    queryFn: async () => {
      const raw = project?.order_id;
      if (!raw) return null;
      const so = await base44.entities.ServiceOrder.get(raw).catch(() => null);
      if (so) return raw;
      const lead = await base44.entities.PipelineLead.get(raw).catch(() => null);
      return lead?.linked_order_id || null;
    },
    enabled: !!project?.order_id,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["ops-work-log", orderId],
    queryFn: async () => {
      const r = await base44.functions.invoke("getWorkLogEntries", { order_id: orderId });
      return r?.data ?? r;
    },
    enabled: !!orderId,
  });

  if (!project?.order_id) {
    return <div className="p-6 text-center text-gray-400">Este proyecto no tiene una orden de servicio vinculada.</div>;
  }
  if (resolving || isLoading) {
    return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-gray-300" /></div>;
  }

  const entries = data?.entries || [];
  const readOnly = data?.readOnly !== false;

  return (
    <div className="pb-8 max-w-3xl">
      <div className="flex items-center gap-2 mb-4">
        <ClipboardList className="w-5 h-5" style={{ color: BID_NAVY }} />
        <h2 className="font-bold text-sm text-gray-500 uppercase tracking-wide">Bitácora del técnico</h2>
        {readOnly && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: "#F1F5F9", color: "#64748B" }}>
            <Lock className="w-3 h-3" /> Solo lectura
          </span>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-8 text-center">
          <ClipboardList className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="font-semibold text-gray-600">Sin entradas en la bitácora</p>
          <p className="text-sm text-gray-400">El técnico aún no ha registrado avance para este trabajo.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((e) => {
            const c = CATS[e.category] || CATS.trabajo;
            return (
              <div key={e.id} className="bg-white rounded-xl border border-gray-100 px-4 py-3 shadow-sm"
                style={{ borderLeft: `4px solid ${c.color}` }}>
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: c.color + "22", color: c.color }}>{c.label}</span>
                  <span className="text-[11px] text-gray-400">{fmtTS(e.created_date)}</span>
                  {e.technician_name && <span className="text-[11px] text-gray-500">· {e.technician_name}</span>}
                </div>
                {e.text && <p className="text-sm text-gray-700 whitespace-pre-wrap">{e.text}</p>}
                {e.audio_url && <audio src={e.audio_url} controls className="mt-2 w-full" style={{ height: 36 }} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
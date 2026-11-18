import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Camera, CheckCircle2, FileSignature, FileText, User, Calendar, ImageOff } from "lucide-react";
import ComprobanteServicio from "./ComprobanteServicio";

const fmtDate = (d) => d ? new Date(d).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" }) : "—";
const fmtDateTime = (d) => d ? new Date(d).toLocaleString("es-MX", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const PHOTO_LABELS = { BEFORE: "Antes", AFTER: "Después", DETAIL: "Detalle", PROBLEM: "Problema", EXTRA: "Extra" };

function PhotoGrid({ photos, label }) {
  if (!photos.length) return null;
  return (
    <div>
      <h4 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
        <Camera className="w-4 h-4" /> {label} ({photos.length})
      </h4>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {photos.map((p, i) => (
          <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border border-gray-200">
            <img src={p.thumbnail_url || p.url} alt={`${label} ${i + 1}`} className="w-full h-32 object-cover" />
          </a>
        ))}
      </div>
    </div>
  );
}

export default function ServiceExpediente({ orderId }) {
  const [showComprobante, setShowComprobante] = useState(false);

  // Resuelve el id real de ServiceOrder. project.order_id puede ser un PipelineLead.id
  // (los proyectos creados desde el pipeline guardan order_id = PipelineLead.id). El
  // WorkProof queda ligado al ServiceOrder.id (linked_order_id del lead). Hay que resolver
  // ese id para encontrar la evidencia.
  const { data: resolved, isLoading: resolving } = useQuery({
    queryKey: ["resolveOrderId", orderId],
    queryFn: async () => {
      if (!orderId) return null;
      try {
        const so = await base44.entities.ServiceOrder.get(orderId);
        if (so && so.id) return { realOrderId: orderId, order: so };
      } catch (_) {}
      try {
        const lead = await base44.entities.PipelineLead.get(orderId);
        if (lead?.linked_order_id) {
          try {
            const so = await base44.entities.ServiceOrder.get(lead.linked_order_id);
            return { realOrderId: lead.linked_order_id, order: so || null };
          } catch (_) {
            return { realOrderId: lead.linked_order_id, order: null };
          }
        }
      } catch (_) {}
      return { realOrderId: orderId, order: null };
    },
    enabled: !!orderId,
  });

  const realOrderId = resolved?.realOrderId || orderId;
  const order = resolved?.order || null;

  const { data: workProof, isLoading } = useQuery({
    queryKey: ["workproof", realOrderId],
    queryFn: () => base44.entities.WorkProof.filter({ order_id: realOrderId }).then(r => r[0] || null),
    enabled: !!realOrderId,
  });

  const wpId = workProof?.id;

  const { data: photos = [] } = useQuery({
    queryKey: ["wpphotos", wpId],
    queryFn: () => base44.entities.WorkProofPhoto.filter({ work_proof_id: wpId }),
    enabled: !!wpId,
  });

  const { data: checklist = [] } = useQuery({
    queryKey: ["wpchecklist", wpId],
    queryFn: () => base44.entities.WorkProofChecklistItem.filter({ work_proof_id: wpId }),
    enabled: !!wpId,
  });

  const { data: signatures = [] } = useQuery({
    queryKey: ["wpsignature", wpId],
    queryFn: () => base44.entities.WorkProofSignature.filter({ work_proof_id: wpId }),
    enabled: !!wpId,
  });

  if (resolving || isLoading) return <div className="p-6 text-gray-400">Cargando expediente…</div>;
  if (!workProof) {
    return (
      <div className="p-6 text-center">
        <ImageOff className="w-12 h-12 text-gray-300 mx-auto mb-3" />
        <p className="text-gray-500 font-medium">No hay evidencia registrada para este servicio.</p>
      </div>
    );
  }

  const before = photos.filter(p => p.type === "BEFORE");
  const after = photos.filter(p => p.type === "AFTER");
  const others = photos.filter(p => !["BEFORE", "AFTER"].includes(p.type));
  const signature = signatures[0];
  const serviceNames = order?.services?.map(s => s.service_name).filter(Boolean).join(", ") || "—";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#013144] flex items-center gap-2">
            <FileText className="w-5 h-5" /> Expediente de Servicio
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Registrado el {fmtDateTime(workProof.captured_at)}
            {workProof.synced_at && ` · Sincronizado ${fmtDateTime(workProof.synced_at)}`}
          </p>
        </div>
        <button
          onClick={() => setShowComprobante(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-[#013144] border-2 transition-all hover:opacity-80"
          style={{ borderColor: "#FFCC16", backgroundColor: "#FFCC16" }}
        >
          <FileText className="w-4 h-4" /> Ver comprobante de servicio
        </button>
      </div>

      {/* Datos del servicio */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
        <div>
          <p className="text-xs text-gray-400">Cliente</p>
          <p className="font-semibold text-gray-800">{order?.client_name || workProof.order_id}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400">Servicio</p>
          <p className="font-semibold text-gray-800">{serviceNames}</p>
        </div>
        <div>
          <p className="text-xs text-gray-400">Técnico</p>
          <p className="font-semibold text-gray-800 flex items-center gap-1">
            <User className="w-3.5 h-3.5 text-gray-400" /> {order?.technician_name || "—"}
          </p>
        </div>
      </div>

      {/* Fotos */}
      <div className="space-y-4">
        <PhotoGrid photos={before} label="Fotos Antes" />
        <PhotoGrid photos={after} label="Fotos Después" />
        {others.length > 0 && others.map(group => (
          <PhotoGrid key={group} photos={others.filter(p => p.type === group)} label={PHOTO_LABELS[group] || group} />
        ))}
        {photos.length === 0 && (
          <div className="text-center py-6 text-gray-400 text-sm">
            <Camera className="w-8 h-8 mx-auto mb-2 text-gray-300" /> Sin fotos registradas
          </div>
        )}
      </div>

      {/* Checklist */}
      {checklist.length > 0 && (
        <div>
          <h4 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> Checklist de Servicio
          </h4>
          <div className="space-y-2">
            {checklist.map((item, i) => (
              <div key={i} className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-gray-700">{item.question}</p>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                    item.answer === "Sí" ? "bg-green-100 text-green-700" :
                    item.answer === "No" ? "bg-red-100 text-red-700" :
                    "bg-gray-100 text-gray-600"
                  }`}>{item.answer || "—"}</span>
                </div>
                {item.comment && <p className="text-xs text-gray-500 mt-1">{item.comment}</p>}
                {item.photo_url && (
                  <a href={item.photo_url} target="_blank" rel="noopener noreferrer" className="mt-2 block">
                    <img src={item.photo_url} alt="Evidencia" className="w-24 h-24 object-cover rounded-lg border border-gray-200" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Firma */}
      {signature && (
        <div>
          <h4 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
            <FileSignature className="w-4 h-4" /> Firma del Cliente
          </h4>
          <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
            <img src={signature.signature_image_url} alt="Firma" className="h-20 w-auto border border-gray-100 rounded bg-white" />
            <div className="text-sm">
              <p className="font-semibold text-gray-800">{signature.name}</p>
              <p className="text-xs text-gray-500 flex items-center gap-1">
                <Calendar className="w-3 h-3" /> {fmtDateTime(signature.timestamp)}
              </p>
              <p className="text-xs text-green-600 font-medium mt-1">
                El cliente firmó y aceptó que el servicio quedó completado el {fmtDate(signature.timestamp)}.
              </p>
            </div>
          </div>
        </div>
      )}

      {showComprobante && (
        <ComprobanteServicio
          order={order}
          workProof={workProof}
          photos={photos}
          checklist={checklist}
          signature={signature}
          onClose={() => setShowComprobante(false)}
        />
      )}
    </div>
  );
}
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Camera, CheckCircle2, FileSignature, FileText, Loader2, Calendar, User, ImageOff } from "lucide-react";
import ComprobanteServicio from "./ComprobanteServicio";

const fmtDate = (d) => d ? new Date(d).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" }) : "—";
const fmtDateTime = (d) => d ? new Date(d).toLocaleString("es-MX", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const PHOTO_LABELS = { BEFORE: "Antes", AFTER: "Después", DETAIL: "Detalle", PROBLEM: "Problema", EXTRA: "Extra" };

export default function ClientEvidenceDialog({ orderId, onClose, initialComprobante = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showComprobante, setShowComprobante] = useState(false);

  React.useEffect(() => {
    if (!orderId) return;
    setLoading(true);
    base44.functions.invoke("getClientEvidence", { order_id: orderId })
      .then(res => {
        setData(res.data);
        if (initialComprobante && res.data?.workProof) setShowComprobante(true);
      })
      .catch(e => setError(e.response?.data?.error || e.message || "Error al cargar evidencia"))
      .finally(() => setLoading(false));
  }, [orderId]);

  const { order, workProof, photos = [], checklist = [], signature } = data || {};

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center overflow-auto p-4">
      <div className="bg-white w-full max-w-2xl rounded-2xl mt-8 mb-8 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-gray-200 rounded-t-2xl" style={{ backgroundColor: "#013144" }}>
          <h3 className="text-white font-bold text-sm flex items-center gap-2">
            <FileText className="w-4 h-4" /> Evidencia de Servicio
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5 max-h-[80vh] overflow-auto">
          {loading && (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="w-8 h-8 text-[#013144] animate-spin mb-3" />
              <p className="text-sm text-gray-500">Cargando evidencia…</p>
            </div>
          )}

          {error && (
            <div className="text-center py-12">
              <p className="text-red-500 text-sm">{error}</p>
            </div>
          )}

          {!loading && !error && !workProof && (
            <div className="text-center py-12">
              <ImageOff className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 font-medium">No hay evidencia registrada para este servicio.</p>
            </div>
          )}

          {!loading && !error && workProof && (
            <>
              {/* Comprobante button */}
              <button
                onClick={() => setShowComprobante(true)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-[#013144] border-2 transition-opacity hover:opacity-90"
                style={{ borderColor: "#FFCC16", backgroundColor: "#FFCC16" }}
              >
                <FileText className="w-4 h-4" /> Ver / descargar comprobante de servicio
              </button>

              {/* Datos */}
              <div className="bg-gray-50 rounded-xl p-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-gray-400">Servicio</p>
                  <p className="font-semibold text-gray-800">{order?.services?.map(s => s.service_name).filter(Boolean).join(", ") || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Fecha</p>
                  <p className="font-semibold text-gray-800">{fmtDate(order?.service_date)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Técnico</p>
                  <p className="font-semibold text-gray-800 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-gray-400" /> {order?.technician_name || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Registrado</p>
                  <p className="font-semibold text-gray-800">{fmtDateTime(workProof.captured_at)}</p>
                </div>
              </div>

              {/* Fotos */}
              {photos.length > 0 && (
                <div className="space-y-3">
                  {["BEFORE", "AFTER"].map(type => {
                    const group = photos.filter(p => p.type === type);
                    if (!group.length) return null;
                    return (
                      <div key={type}>
                        <h4 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
                          <Camera className="w-4 h-4" /> {PHOTO_LABELS[type]} ({group.length})
                        </h4>
                        <div className="grid grid-cols-3 gap-2">
                          {group.map((p, i) => (
                            <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border border-gray-200">
                              <img src={p.thumbnail_url || p.url} alt={`${PHOTO_LABELS[type]} ${i+1}`} className="w-full h-24 object-cover" />
                            </a>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Checklist */}
              {checklist.length > 0 && (
                <div>
                  <h4 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Checklist
                  </h4>
                  <div className="space-y-2">
                    {checklist.map((item, i) => (
                      <div key={i} className="bg-gray-50 rounded-lg p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-gray-700">{item.question}</p>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            item.answer === "Sí" ? "bg-green-100 text-green-700" :
                            item.answer === "No" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"
                          }`}>{item.answer || "—"}</span>
                        </div>
                        {item.comment && <p className="text-xs text-gray-500 mt-1">{item.comment}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Firma */}
              {signature && (
                <div>
                  <h4 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
                    <FileSignature className="w-4 h-4" /> Tu Firma
                  </h4>
                  <div className="bg-gray-50 rounded-xl p-4 flex items-center gap-4">
                    <img src={signature.signature_image_url} alt="Firma" className="h-16 w-40 object-contain border border-gray-200 rounded bg-white" />
                    <div className="text-sm">
                      <p className="font-semibold text-gray-800">{signature.name}</p>
                      <p className="text-xs text-gray-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {fmtDateTime(signature.timestamp)}
                      </p>
                      <p className="text-xs text-green-600 font-medium mt-1">
                        Firmaste y aceptaste que el servicio quedó completado el {fmtDate(signature.timestamp)}.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showComprobante && data?.workProof && (
        <ComprobanteServicio
          order={data.order}
          workProof={data.workProof}
          photos={data.photos || []}
          checklist={data.checklist || []}
          signature={data.signature}
          onClose={() => setShowComprobante(false)}
        />
      )}
    </div>
  );
}
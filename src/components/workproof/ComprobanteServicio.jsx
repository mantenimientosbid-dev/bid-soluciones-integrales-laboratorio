import React from "react";
import { X, Printer, Share2, CheckCircle2, FileDown, MessageCircle } from "lucide-react";
import { appUrl } from "@/lib/compartirWhatsApp";

const fmtDate = (d) => d ? new Date(d).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" }) : "—";
const fmtDateTime = (d) => d ? new Date(d).toLocaleString("es-MX", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export default function ComprobanteServicio({ order, workProof, photos, checklist, signature, onClose }) {
  const before = (photos || []).filter(p => p.type === "BEFORE");
  const after = (photos || []).filter(p => p.type === "AFTER");
  const serviceNames = order?.services?.map(s => s.service_name).filter(Boolean).join(", ") || "—";

  // Enlace al portal del cliente para ver la evidencia de su orden
  const clientPortalUrl = appUrl(`/OrderTracking?id=${order?.id || ""}`);

  function handlePrint() { window.print(); }

  async function handleShare() {
    const shareText = `Hola, aquí está el comprobante de tu servicio con BID: ${clientPortalUrl}`;
    // Si el dispositivo soporta compartir nativo, úsalo
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Comprobante de Servicio - BID",
          text: shareText,
          url: clientPortalUrl,
        });
        return;
      } catch (e) { /* el usuario canceló o falló; caer a WhatsApp */ }
    }
    // Fallback: abrir WhatsApp
    const phone = (order?.client_whatsapp || order?.client_phone || "").replace(/\D/g, "");
    const text = `*Comprobante de Servicio - BID*\n\nHola ${order?.client_name || ""}, aquí está el comprobante de tu servicio.\n\nServicio: ${serviceNames}\nFecha: ${fmtDate(order?.service_date)}\n\nPuedes ver la evidencia completa de tu servicio aquí:\n${clientPortalUrl}\n\n${signature ? `Firmaste y aceptaste que el servicio quedó completado el ${fmtDate(signature.timestamp)}.` : ""}`;
    const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank");
  }

  return (
    <div className="fixed inset-0 z-[100] bg-gray-900/50 flex items-start justify-center overflow-auto no-print-bg">
      {/* Botones de acción */}
      <div className="no-print sticky top-0 z-10 w-full max-w-3xl bg-[#013144] px-4 py-3 flex items-center justify-between rounded-t-xl">
        <h3 className="text-white font-bold text-sm">Comprobante de Servicio</h3>
        <div className="flex items-center gap-2">
          <button onClick={handlePrint} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-[#013144] transition-opacity hover:opacity-90" style={{ backgroundColor: "#FFCC16" }}>
            <FileDown className="w-4 h-4" /> Descargar PDF
          </button>
          <button onClick={handleShare} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-green-600 hover:bg-green-700 transition-colors">
            <MessageCircle className="w-4 h-4" /> Compartir por WhatsApp
          </button>
          <button onClick={onClose} className="p-2 rounded-lg text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Contenido imprimible */}
      <div className="printable-receipt bg-white w-full max-w-3xl p-8 shadow-xl min-h-[500px]">
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b-2 pb-4 mb-6" style={{ borderColor: "#013144" }}>
          <div>
            <img src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png" alt="BID" className="h-12 w-auto" style={{ filter: "invert(1)" }} />
            <p className="text-xs text-gray-500 mt-1">Soluciones Integrales</p>
          </div>
          <div className="text-right">
            <h1 className="text-xl font-bold" style={{ color: "#013144" }}>Comprobante de Servicio</h1>
            <p className="text-xs text-gray-500">Folio: {order?.id?.slice(-8).toUpperCase() || "—"}</p>
          </div>
        </div>

        {/* Datos del servicio */}
        <div className="grid grid-cols-2 gap-4 mb-6 text-sm">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase mb-1">Cliente</p>
            <p className="font-semibold text-gray-800">{order?.client_name || "—"}</p>
            {order?.client_phone && <p className="text-gray-600 text-xs">{order.client_phone}</p>}
            {order?.client_email && <p className="text-gray-600 text-xs">{order.client_email}</p>}
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase mb-1">Servicio</p>
            <p className="font-semibold text-gray-800">{serviceNames}</p>
            <p className="text-gray-600 text-xs">Fecha: {fmtDate(order?.service_date)}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase mb-1">Dirección</p>
            <p className="text-gray-700 text-xs">{order?.service_address || "—"}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase mb-1">Técnico</p>
            <p className="font-semibold text-gray-800 text-sm">{order?.technician_name || "—"}</p>
          </div>
        </div>

        {/* Fotos Antes */}
        {before.length > 0 && (
          <div className="mb-6">
            <h3 className="text-sm font-bold mb-2" style={{ color: "#013144" }}>Fotos Antes</h3>
            <div className="flex flex-wrap gap-2">
              {before.map((p, i) => <img key={i} src={p.url} alt={`Antes ${i+1}`} className="w-32 h-32 object-cover rounded-lg border border-gray-200" />)}
            </div>
          </div>
        )}

        {/* Fotos Después */}
        {after.length > 0 && (
          <div className="mb-6">
            <h3 className="text-sm font-bold mb-2" style={{ color: "#013144" }}>Fotos Después</h3>
            <div className="flex flex-wrap gap-2">
              {after.map((p, i) => <img key={i} src={p.url} alt={`Después ${i+1}`} className="w-32 h-32 object-cover rounded-lg border border-gray-200" />)}
            </div>
          </div>
        )}

        {/* Checklist */}
        {checklist && checklist.length > 0 && (
          <div className="mb-6">
            <h3 className="text-sm font-bold mb-2" style={{ color: "#013144" }}>Checklist de Servicio</h3>
            <div className="space-y-1">
              {checklist.map((item, i) => (
                <div key={i} className="flex items-start justify-between text-xs border-b border-gray-100 py-1.5">
                  <span className="text-gray-700">{item.question}</span>
                  <span className="font-bold ml-2" style={{ color: item.answer === "Sí" ? "#16a34a" : item.answer === "No" ? "#dc2626" : "#6B7280" }}>
                    {item.answer || "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Firma */}
        {signature && (
          <div className="mt-8 border-t-2 pt-4" style={{ borderColor: "#013144" }}>
            <h3 className="text-sm font-bold mb-3" style={{ color: "#013144" }}>Firma de Aceptación</h3>
            <div className="flex items-end gap-4">
              <div className="border-b border-gray-400 pb-1">
                <img src={signature.signature_image_url} alt="Firma del cliente" className="h-16 w-48 object-contain" />
              </div>
              <div className="text-xs text-gray-600 pb-1">
                <p className="font-bold">{signature.name}</p>
                <p>Fecha: {fmtDateTime(signature.timestamp)}</p>
              </div>
            </div>
            <div className="mt-4 p-3 rounded-lg flex items-start gap-2" style={{ backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0" }}>
              <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
              <p className="text-xs text-green-800 font-medium">
                El cliente firmó y aceptó que el servicio quedó completado el {fmtDate(signature.timestamp)}.
              </p>
            </div>
          </div>
        )}

        {/* Botones de acción al pie (no se imprimen) */}
        <div className="no-print mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button onClick={handlePrint} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-[#013144] transition-opacity hover:opacity-90" style={{ backgroundColor: "#FFCC16" }}>
            <FileDown className="w-5 h-5" /> Descargar PDF
          </button>
          <button onClick={handleShare} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 transition-colors">
            <MessageCircle className="w-5 h-5" /> Compartir por WhatsApp
          </button>
        </div>

        {/* Footer */}
        <div className="mt-6 pt-4 border-t border-gray-200 text-center">
          <p className="text-xs text-gray-400">BID Soluciones Integrales · Documento generado el {fmtDate(new Date().toISOString())}</p>
        </div>
      </div>
    </div>
  );
}
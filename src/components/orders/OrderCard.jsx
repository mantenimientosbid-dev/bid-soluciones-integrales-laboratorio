import React, { useState } from "react";
import { Link } from "react-router-dom";
import EditOrderModal from "./EditOrderModal";
import { createPageUrl, orderTrackingUrl } from "@/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { MapPin, Calendar, ChevronRight, Pencil, FileCheck } from "lucide-react";
import ClientEvidenceDialog from "../workproof/ClientEvidenceDialog";

const statusConfig = {
  solicitado: { label: "Solicitado", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  confirmado: { label: "Confirmado", color: "bg-blue-50 text-blue-700 border-blue-200" },
  tecnico_en_camino: { label: "Técnico en camino", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  en_proceso: { label: "En proceso", color: "bg-purple-50 text-purple-700 border-purple-200" },
  completado: { label: "Completado", color: "bg-green-50 text-green-700 border-green-200" },
  cancelado: { label: "Cancelado", color: "bg-red-50 text-red-700 border-red-200" },
};

export default function OrderCard({ order }) {
  const status = statusConfig[order.status] || statusConfig.solicitado;
  const [showEdit, setShowEdit] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
  const canModify = ["solicitado", "confirmado"].includes(order.status);

  return (
    <>
      <div className="relative">
        <Link
          to={orderTrackingUrl(order.id)}
          className="block bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-all"
        >
          <div className="flex items-start justify-between mb-3">
            <Badge className={`${status.color} border font-medium text-xs`}>
              {status.label}
            </Badge>
            <ChevronRight className="w-5 h-5 text-gray-300" />
          </div>

          <div className="space-y-1 mb-3">
            {order.services?.map((svc, i) => (
              <h3 key={i} className="font-semibold text-[#0A1628] text-sm">{svc.service_name}</h3>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs text-gray-500">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>{order.service_date} · {order.service_time}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              <span className="truncate max-w-[140px]">{order.service_address}</span>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between">
            <span className="text-sm font-bold text-[#0A1628]">${order.total_price?.toLocaleString()} MXN</span>
            {order.technician_name && (
              <span className="text-xs text-gray-500">Técnico: {order.technician_name}</span>
            )}
          </div>
        </Link>

        {canModify && (
          <button
            onClick={e => { e.preventDefault(); setShowEdit(true); }}
            className="absolute top-4 right-10 p-1.5 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 shadow-sm transition-all"
            title="Modificar orden"
          >
            <Pencil className="w-3.5 h-3.5 text-[#1E3A8A]" />
          </button>
        )}
      </div>

      {order.status === "completado" && (
        <button
          onClick={e => { e.preventDefault(); setShowEvidence(true); }}
          className="mt-2 w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: "#013144" }}
        >
          <FileCheck className="w-4 h-4" /> Ver evidencia del servicio
        </button>
      )}

      {showEdit && (
        <EditOrderModal order={order} onClose={() => setShowEdit(false)} />
      )}

      {showEvidence && (
        <ClientEvidenceDialog orderId={order.id} onClose={() => setShowEvidence(false)} />
      )}
    </>
  );
}
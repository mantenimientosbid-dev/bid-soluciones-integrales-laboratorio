import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { checkOrderCanComplete } from "@/lib/workProofGate";
import { MapPin, Play, CheckCircle, Loader2, Navigation, Camera } from "lucide-react";

export default function TechServiceControls({ order, technicianId, onStatusChange }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [lastGpsUpdate, setLastGpsUpdate] = useState(null);
  const [gateBlocked, setGateBlocked] = useState(false);

  const status = order?.status;

  const getGps = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject("No GPS disponible"); return; }
    navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), reject, { enableHighAccuracy: true, timeout: 10000 });
  });

  const updateGps = async () => {
    setGpsLoading(true);
    const pos = await getGps();
    await base44.functions.invoke("updateTechnicianLocation", { technician_id: technicianId, lat: pos.lat, lng: pos.lng });
    setLastGpsUpdate(new Date().toLocaleTimeString("es-MX"));
    setGpsLoading(false);
  };

  const doAction = async (action) => {
    if (action === "work_end") {
      const check = await checkOrderCanComplete(order.id);
      if (!check.allowed) {
        setGateBlocked(true);
        setLoading(false);
        return;
      }
    }
    setGateBlocked(false);
    setLoading(true);
    let pos = null;
    if (action === "travel_start") {
      pos = await getGps().catch(() => null);
      if (pos) await base44.functions.invoke("updateTechnicianLocation", { technician_id: technicianId, lat: pos.lat, lng: pos.lng });
    }
    await base44.functions.invoke("updateServiceTimes", { order_id: order.id, action, lat: pos?.lat, lng: pos?.lng });
    onStatusChange();
    setLoading(false);
  };

  if (!order) return null;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-bold text-sm text-[#0A1628]">Control de servicio</p>
        <button
          onClick={updateGps}
          disabled={gpsLoading}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 bg-blue-50 text-blue-700 rounded-lg font-medium hover:bg-blue-100 disabled:opacity-60"
        >
          {gpsLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Navigation className="w-3 h-3" />}
          {lastGpsUpdate ? `GPS: ${lastGpsUpdate}` : "Actualizar GPS"}
        </button>
      </div>

      {status === "confirmado" && (
        <button
          onClick={() => doAction("travel_start")}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-semibold text-sm disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />}
          Iniciar viaje al cliente
        </button>
      )}

      {status === "tecnico_en_camino" && (
        <button
          onClick={() => doAction("work_start")}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white py-3 rounded-xl font-semibold text-sm disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Llegué — Iniciar trabajo
        </button>
      )}

      {status === "en_proceso" && (
        <>
          <button
            onClick={() => navigate(`/WorkProofCapture?order_id=${order.id}`)}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-sm transition-all active:scale-95"
            style={{ minHeight: 56, backgroundColor: "#FFCC16", color: "#013144" }}
          >
            <Camera className="w-5 h-5" />
            Registrar evidencia y finalizar
          </button>
          <button
            onClick={() => doAction("work_end")}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white py-3 rounded-xl font-semibold text-sm disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
            Marcar trabajo completado
          </button>
        </>
      )}

      {status === "completado" && (
        <div className="text-center py-2">
          <CheckCircle className="w-6 h-6 text-green-500 mx-auto mb-1" />
          <p className="text-sm text-green-700 font-semibold">Servicio completado</p>
        </div>
      )}

      {gateBlocked && (
        <div className="rounded-xl p-3" style={{ backgroundColor: "#FFF3CD", border: "1px solid #FFCC16" }}>
          <p className="text-xs font-bold text-[#92400E] mb-2">
            ⚠️ Falta registrar la evidencia del servicio (fotos + firma)
          </p>
          <button
            onClick={() => navigate(`/WorkProofCapture?order_id=${order.id}`)}
            className="w-full py-2.5 rounded-lg font-bold text-xs"
            style={{ backgroundColor: "#013144", color: "#FFCC16", minHeight: 44 }}
          >
            Registrar evidencia ahora
          </button>
        </div>
      )}

      <p className="text-xs text-gray-400 text-center">
        {status === "confirmado" && "Presiona cuando salgas hacia el cliente"}
        {status === "tecnico_en_camino" && "Presiona al llegar a la dirección del cliente"}
        {status === "en_proceso" && "Presiona al terminar el trabajo"}
      </p>
    </div>
  );
}
import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Clock, Navigation, Wrench, HelpCircle, BadgeCheck, Star, MapPin } from "lucide-react";

const WHATSAPP_NUMBER = "524461067045";

// Formatea minutos como "1 h 25 min" / "25 min" / "2 h"
function formatElapsed(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest > 0 ? `${h} h ${rest} min` : `${h} h`;
}

// Tarjeta de SEGUIMIENTO EN VIVO que el cliente ve mientras el servicio está
// en proceso. Muestra estado en lenguaje claro, contador de tiempo desde la
// llegada del técnico, nombre/foto del técnico y botón de AYUDA por WhatsApp.
// DOBLE CIEGO: nunca muestra pago del técnico, costos ni margen.
export default function LiveTrackingCard({ order, technician }) {
  const [elapsedMin, setElapsedMin] = useState(null);

  const isActive = order?.status === "tecnico_en_camino" || order?.status === "en_proceso";
  const arrivalTime = order?.actual_start_time; // cuando el técnico registró "Llegué"

  // Contador en vivo desde la llegada del técnico
  useEffect(() => {
    if (!arrivalTime) { setElapsedMin(null); return; }
    const tick = () => {
      const ms = Date.now() - new Date(arrivalTime).getTime();
      setElapsedMin(ms / 60000);
    };
    tick();
    const id = setInterval(tick, 30000); // actualiza cada 30s
    return () => clearInterval(id);
  }, [arrivalTime]);

  if (!isActive) return null;

  // Estado en lenguaje claro
  const statusLabel = order.status === "tecnico_en_camino"
    ? "Tu técnico va en camino"
    : "Tu técnico está trabajando";

  const statusSubtext = order.status === "tecnico_en_camino"
    ? "Te avisaremos cuando llegue a tu domicilio."
    : arrivalTime
      ? "El técnico registró su llegada y está ejecutando el trabajo."
      : "El técnico está en tu domicilio.";

  // Folio para WhatsApp (referencia corta de la orden)
  const folioRef = `orden ${(order.id || "").slice(-6)}`;
  const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "mi servicio";
  const waText = encodeURIComponent(
    `Hola, tengo una duda sobre mi servicio de BID (${serviceNames}). Folio: ${folioRef}. ¿Pueden ayudarme?`
  );
  const waUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-gray-100 overflow-hidden"
    >
      {/* Banner de estado con color */}
      <div
        className="px-6 py-5"
        style={{ background: order.status === "tecnico_en_camino" ? "linear-gradient(135deg,#EFF6FF,#DBEAFE)" : "linear-gradient(135deg,#ECFDF5,#D1FAE5)" }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: order.status === "tecnico_en_camino" ? "#2563EB" : "#10B981" }}
          >
            {order.status === "tecnico_en_camino"
              ? <Navigation className="w-5 h-5 text-white" />
              : <Wrench className="w-5 h-5 text-white" />}
          </div>
          <div className="flex-1">
            <h2 className="font-bold text-lg" style={{ color: order.status === "tecnico_en_camino" ? "#1E40AF" : "#065F46" }}>
              {statusLabel}
            </h2>
            <p className="text-sm mt-0.5" style={{ color: order.status === "tecnico_en_camino" ? "#3B82F6" : "#059669" }}>
              {statusSubtext}
            </p>
          </div>
        </div>
      </div>

      <div className="px-6 py-5 space-y-4">
        {/* Contador de tiempo en el domicilio */}
        {order.status === "en_proceso" && arrivalTime && elapsedMin != null && (
          <div className="flex items-center gap-3 bg-amber-50 rounded-xl p-4 border border-amber-100">
            <Clock className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm font-bold text-amber-900">
                Lleva {formatElapsed(elapsedMin)} en tu domicilio
              </p>
              <p className="text-xs text-amber-700 mt-0.5">
                Desde que el técnico registró su llegada.
              </p>
            </div>
          </div>
        )}

        {/* Técnico asignado */}
        {technician && (
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={technician.photo_url}
                alt={technician.name}
                className="w-14 h-14 rounded-2xl object-cover"
              />
              {technician.identity_verified && (
                <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center border-2 border-white">
                  <BadgeCheck className="w-3 h-3 text-white" />
                </div>
              )}
            </div>
            <div className="flex-1">
              <p className="text-xs text-gray-400 font-medium">Tu técnico</p>
              <h3 className="font-bold text-[#0A1628]">{technician.name}</h3>
              <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                <div className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span className="font-semibold">{technician.average_rating || "—"}</span>
                </div>
                <span>{technician.total_jobs || 0} trabajos</span>
              </div>
            </div>
          </div>
        )}

        {/* Dirección recordatorio */}
        {order.service_address && (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <MapPin className="w-4 h-4 shrink-0" />
            <span className="truncate">{order.service_address}</span>
          </div>
        )}

        {/* Botón de AYUDA — WhatsApp con folio pre-escrito */}
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-base transition-all active:scale-95"
          style={{ backgroundColor: "#25D366", color: "#fff", minHeight: 56 }}
        >
          <HelpCircle className="w-5 h-5" />
          Ayuda por WhatsApp
        </a>
        <p className="text-[11px] text-center text-gray-400 -mt-2">
          Incluye el folio de tu servicio automáticamente.
        </p>
      </div>
    </motion.div>
  );
}
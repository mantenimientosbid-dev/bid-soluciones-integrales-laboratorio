import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Calendar, MapPin, ChevronRight, AlertCircle, Loader2, Home } from "lucide-react";
import { orderTrackingUrl } from "@/utils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Pantalla de confirmación tras completar un HomeScan (pago real o cupón 100%).
// Termina igual que la aceptación de una cotización: resumen + botón principal
// "Agendar mi servicio" (→ OrderTracking, donde elige/ajusta fecha y hora) y
// secundario "Ir a mi panel".
export default function HomeScanConfirm() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const orderId = urlParams.get("id");

  const { data: order, isLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => base44.entities.ServiceOrder.get(orderId),
    enabled: !!orderId,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: BID_NAVY }} />
      </div>
    );
  }

  if (!orderId || !order) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center max-w-sm">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="font-bold text-lg" style={{ color: BID_NAVY }}>No encontramos tu servicio</h2>
          <p className="text-sm text-gray-500 mt-1 mb-5">El link no corresponde a un servicio válido.</p>
          <button
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: BID_NAVY }}
          >
            <Home className="w-4 h-4" /> Ir a mi panel
          </button>
        </div>
      </div>
    );
  }

  const services = order.services || [];
  const esGratis = Number(order.total_price) === 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="max-w-md mx-auto px-4 py-8">
        {/* Confirmación */}
        <div className="text-center mb-6">
          <div className="w-20 h-20 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: "#DCFCE7" }}>
            <CheckCircle2 className="w-12 h-12 text-green-600" />
          </div>
          <h1 className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>¡Tu servicio quedó contratado!</h1>
          <p className="text-sm text-gray-500 mt-1">
            {esGratis
              ? "Aplicamos tu cupón al 100%. Ahora agenda la fecha de tu visita."
              : "Recibimos tu pago. Ahora agenda la fecha de tu visita."}
          </p>
        </div>

        {/* Resumen */}
        <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-5">
          <h2 className="font-bold text-sm mb-3" style={{ color: BID_NAVY }}>Resumen</h2>
          <div className="space-y-2">
            {services.map((s, i) => (
              <div key={i} className="flex justify-between text-sm">
                <span className="text-gray-600">{s.service_name}</span>
                <span className="font-semibold">${s.price?.toLocaleString()}</span>
              </div>
            ))}
            <div className="border-t border-gray-100 pt-2 mt-2 flex justify-between font-bold" style={{ color: BID_NAVY }}>
              <span>Total</span>
              <span>{esGratis ? "Cubierto por cupón" : `$${order.total_price?.toLocaleString()} MXN`}</span>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100 space-y-1.5 text-sm text-gray-600">
            {order.service_date && (
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-gray-400" />
                <span>{order.service_date}{order.service_time ? ` · ${order.service_time}` : ""}</span>
              </div>
            )}
            {order.service_address && (
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-gray-400" />
                <span>{order.service_address}</span>
              </div>
            )}
          </div>
        </div>

        {/* Botón principal: Agendar mi servicio */}
        <Link
          to={orderTrackingUrl(order.id)}
          className="w-full flex items-center justify-center gap-2 rounded-2xl font-bold text-base active:scale-[0.98] transition-transform"
          style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 56, padding: "16px 0" }}
        >
          <Calendar className="w-5 h-5" /> Agendar mi servicio <ChevronRight className="w-5 h-5" />
        </Link>

        {/* Secundario: Ir a mi panel */}
        <button
          onClick={() => navigate("/")}
          className="w-full mt-2 text-sm font-semibold text-gray-500 py-3 hover:text-gray-700 transition-colors"
        >
          Ir a mi panel
        </button>
      </div>
    </div>
  );
}
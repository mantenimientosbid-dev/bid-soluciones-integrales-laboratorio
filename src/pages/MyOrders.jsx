import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPageUrl, orderTrackingUrl } from "@/utils";
import { ClipboardList, Calendar, LogIn } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import AgendarCotizacionModal from "../components/cotizacion/AgendarCotizacionModal";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}

const STATUS_CFG = {
  solicitado: { label: "Solicitado", color: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  confirmado: { label: "Confirmado", color: "bg-blue-50 text-blue-700 border-blue-200" },
  tecnico_en_camino: { label: "Técnico en camino", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  en_proceso: { label: "En proceso", color: "bg-purple-50 text-purple-700 border-purple-200" },
  completado: { label: "Completado", color: "bg-green-50 text-green-700 border-green-200" },
  cancelado: { label: "Cancelado", color: "bg-red-50 text-red-700 border-red-200" },
};

// Reusa getMyCotizaciones (fail-closed, acotado al usuario autenticado).
async function fetchMyCotizaciones() {
  const r = await base44.functions.invoke("getMyCotizaciones", {});
  const d = r?.data ?? r;
  return Array.isArray(d) ? d : Array.isArray(r) ? r : [];
}

// Mis servicios: reconectado a los datos REALES del cliente vía getMyCotizaciones
// (cada aceptada tiene linked_order_id + order_status + schedule). Reusa el flujo de agendar existente.
export default function MyOrders() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [agendarFor, setAgendarFor] = useState(null);
  useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);

  const { data: cotizaciones = [], isLoading } = useQuery({
    queryKey: ["my-cotizaciones"],
    queryFn: fetchMyCotizaciones,
    enabled: !!user,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 60000,
  });

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center max-w-sm">
          <LogIn className="w-8 h-8 mx-auto mb-2 text-gray-400" />
          <p className="font-bold text-gray-800">Inicia sesión</p>
          <p className="text-xs text-gray-500 mt-1">Necesitas iniciar sesión para ver tus servicios.</p>
          <button
            onClick={() => base44.auth.redirectToLogin()}
            className="mt-4 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: BID_NAVY }}
          >
            Iniciar sesión
          </button>
        </div>
      </div>
    );
  }

  const aceptadas = cotizaciones.filter(c => c.status === "aceptada");
  const activas = aceptadas.filter(c => !["completado", "cancelado"].includes(c.order_status));
  const historial = aceptadas.filter(c => ["completado", "cancelado"].includes(c.order_status));

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-[#0A1628] mb-2">Mis servicios</h1>
      <p className="text-gray-500 mb-8">Seguimiento de tus servicios</p>

      {isLoading ? (
        <div className="space-y-4">
          {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
        </div>
      ) : aceptadas.length === 0 ? (
        <div className="text-center py-20">
          <ClipboardList className="w-14 h-14 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-1">Sin servicios aún</h3>
          <p className="text-gray-500">Tus servicios agendados aparecerán aquí</p>
        </div>
      ) : (
        <>
          {activas.length > 0 && (
            <div className="mb-8">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Activas</h2>
              <div className="space-y-4">
                {activas.map(c => (
                  <ServicioCard
                    key={c.id}
                    cot={c}
                    onAgendar={(cot) => setAgendarFor(cot)}
                  />
                ))}
              </div>
            </div>
          )}
          {historial.length > 0 && (
            <div>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Historial</h2>
              <div className="space-y-4">
                {historial.map(c => (
                  <ServicioCard key={c.id} cot={c} onAgendar={() => {}} />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {agendarFor && (
        <AgendarCotizacionModal
          cotizacion={agendarFor}
          onClose={() => { setAgendarFor(null); queryClient.invalidateQueries({ queryKey: ["my-cotizaciones"] }); }}
        />
      )}
    </div>
  );
}

function ServicioCard({ cot, onAgendar }) {
  const st = STATUS_CFG[cot.order_status] || STATUS_CFG.solicitado;
  const isActive = !["completado", "cancelado"].includes(cot.order_status);
  const needsAgendar =
    isActive && (!cot.scheduled_date || !cot.scheduled_time) && cot.linked_order_id;
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5">
      <div className="flex items-start justify-between mb-3">
        <Badge className={`${st.color} border font-medium text-xs`}>{st.label}</Badge>
        {cot.folio && <span className="text-xs text-gray-400">{cot.folio}</span>}
      </div>
      <h3 className="font-semibold text-[#0A1628] text-sm">{cot.service_label || "Servicio"}</h3>
      <div className="flex items-center gap-4 text-xs text-gray-500 mt-2">
        <div className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5" />
          <span>
            {cot.scheduled_date
              ? `${cot.scheduled_date}${cot.scheduled_time ? ` · ${cot.scheduled_time}` : ""}`
              : "Por agendar"}
          </span>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-gray-50 flex items-center justify-between">
        <span className="text-sm font-bold text-[#0A1628]">{formatMXN(cot.total)} MXN</span>
        {needsAgendar ? (
          <button
            onClick={() => onAgendar(cot)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold"
            style={{ background: BID_GOLD, color: BID_NAVY }}
          >
            Agendar
          </button>
        ) : cot.linked_order_id ? (
          <Link
            to={orderTrackingUrl(cot.linked_order_id)}
            className="text-xs font-bold"
            style={{ color: BID_NAVY }}
          >
            {cot.order_status === "completado" ? "Ver comprobante" : "Ver seguimiento"}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
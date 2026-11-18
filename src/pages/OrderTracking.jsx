import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { createPageUrl } from "@/utils";
import {
  ArrowLeft, MapPin, Calendar, Clock, Star,
  BadgeCheck, Phone, MessageSquare, Check, AlertCircle, Loader2
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import UpsellAfterOrder from "../components/UpsellAfterOrder";
import ServiceMap from "../components/ServiceMap";
import ClientEvidenceDialog from "../components/workproof/ClientEvidenceDialog";
import ScheduleServiceCard from "../components/orders/ScheduleServiceCard";
import CronogramaEtapas from "../components/client/CronogramaEtapas";
import LiveTrackingCard from "../components/client/LiveTrackingCard";
import ClientConfirmClose from "../components/client/ClientConfirmClose";
import { FileCheck, FileText, AlertTriangle } from "lucide-react";

const statusSteps = [
  { key: "solicitado", label: "Solicitado" },
  { key: "confirmado", label: "Confirmado" },
  { key: "tecnico_en_camino", label: "En camino" },
  { key: "en_proceso", label: "En proceso" },
  { key: "esperando_confirmacion", label: "Confirmación" },
  { key: "completado", label: "Completado" },
];

export default function OrderTracking() {
  const urlParams = new URLSearchParams(window.location.search);
  const orderId = urlParams.get("id");
  const queryClient = useQueryClient();

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [ratingError, setRatingError] = useState(null);
  const [evidenceMode, setEvidenceMode] = useState(null); // "evidencia" | "comprobante" | null

  const { data: order, isLoading } = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => base44.entities.ServiceOrder.get(orderId),
    enabled: !!orderId,
  });

  const { data: technicians = [] } = useQuery({
    queryKey: ["all-technicians"],
    queryFn: () => base44.entities.Technician.list("-average_rating", 50),
  });

  const technician = technicians.find(t => t.id === order?.technician_id);

  // Pasar rating/comment como argumento a mutate() (evita closure stale) y
  // mostrar el error real si falla (RLS, red, etc.) — nunca un botón mudo.
  const ratingMutation = useMutation({
    mutationFn: (vars) => base44.entities.ServiceOrder.update(orderId, {
      client_rating: vars.rating,
      rating_comment: vars.comment,
    }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["order", orderId] }); setRatingError(null); },
    onError: (e) => setRatingError(e?.response?.data?.error || e?.message || "No se pudo guardar tu calificación. Intenta de nuevo."),
  });

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8">
        <Skeleton className="h-8 w-48 mb-6" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!orderId || (!isLoading && !order)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center max-w-sm">
          <div className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center" style={{ background: "#FEE2E2" }}>
            <AlertCircle className="w-7 h-7 text-red-500" />
          </div>
          <h2 className="font-bold text-[#0A1628] text-lg">No encontramos ese servicio</h2>
          <p className="text-sm text-gray-500 mt-1 mb-5">
            El link no incluye un servicio válido o la orden ya no está disponible.
          </p>
          <Link to={createPageUrl("MyOrders")} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white" style={{ background: "#013144" }}>
            <ArrowLeft className="w-4 h-4" /> Ir a Mis servicios
          </Link>
        </div>
      </div>
    );
  }

  // con_observaciones se trata como esperando_confirmacion en la línea de tiempo
  const effectiveStatus = order.status === "con_observaciones" ? "esperando_confirmacion" : order.status;
  const currentStepIndex = statusSteps.findIndex(s => s.key === effectiveStatus);
  const isCancelled = order.status === "cancelado";
  const isCompleted = order.status === "completado";
  const isEsperandoConfirmacion = order.status === "esperando_confirmacion";
  const isConObservaciones = order.status === "con_observaciones";

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => window.history.back()} className="p-1">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <h1 className="font-bold text-[#0A1628]">Seguimiento</h1>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Status Timeline */}
        {!isCancelled && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl border border-gray-100 p-6"
          >
            <h2 className="font-bold text-[#0A1628] mb-5">Estado del servicio</h2>
            <div className="space-y-0">
              {statusSteps.map((step, i) => {
                const isActive = i <= currentStepIndex;
                const isCurrent = i === currentStepIndex;
                return (
                  <div key={step.key} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all ${
                        isCurrent
                          ? "bg-[#2563EB] border-[#2563EB] ring-4 ring-blue-100"
                          : isActive
                          ? "bg-[#2563EB] border-[#2563EB]"
                          : "bg-white border-gray-200"
                      }`}>
                        {isActive && <Check className="w-4 h-4 text-white" />}
                      </div>
                      {i < statusSteps.length - 1 && (
                        <div className={`w-0.5 h-8 ${isActive ? "bg-[#2563EB]" : "bg-gray-200"}`} />
                      )}
                    </div>
                    <div className="pb-4">
                      <p className={`text-sm font-semibold ${isCurrent ? "text-[#2563EB]" : isActive ? "text-[#0A1628]" : "text-gray-400"}`}>
                        {step.label}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {isCancelled && (
          <div className="bg-red-50 border border-red-100 rounded-2xl p-6 text-center">
            <Badge className="bg-red-100 text-red-700 border-red-200 mb-2">Cancelado</Badge>
            <p className="text-sm text-red-600">Este servicio fue cancelado</p>
          </div>
        )}

        {/* Seguimiento en vivo (técnico en camino / en proceso) */}
        <LiveTrackingCard order={order} technician={technician} />

        {/* Con observaciones — aviso al cliente de que su reporte fue enviado */}
        {isConObservaciones && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto mb-2" />
            <h2 className="font-bold text-amber-900">Tu observación fue enviada</h2>
            <p className="text-sm text-amber-700 mt-1">
              El equipo de BID revisará tu comentario y te contactará para resolverlo a la brevedad.
            </p>
          </div>
        )}

        {/* Confirmación del cierre por el cliente */}
        {isEsperandoConfirmacion && (
          <ClientConfirmClose
            order={order}
            onClose={() => {}}
            onDone={() => queryClient.invalidateQueries({ queryKey: ["order", orderId] })}
          />
        )}

        {/* Cronograma / etapas del proyecto (OpStage) */}
        <CronogramaEtapas orderId={order.id} />

        {/* Technician Info */}
        {technician && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white rounded-2xl border border-gray-100 p-6"
          >
            <h2 className="font-bold text-[#0A1628] mb-4">Tu técnico</h2>
            <div className="flex items-center gap-4">
              <div className="relative">
                <img src={technician.photo_url} alt={technician.name}
                  className="w-16 h-16 rounded-2xl object-cover" />
                {technician.identity_verified && (
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center border-2 border-white">
                    <BadgeCheck className="w-3 h-3 text-white" />
                  </div>
                )}
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-[#0A1628]">{technician.name}</h3>
                <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                  <div className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                    <span className="font-semibold">{technician.average_rating}</span>
                  </div>
                  <span>{technician.total_jobs} trabajos</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Map */}
        {order.service_address && (
          <ServiceMap
            address={order.service_address}
            status={order.status}
            technicianLat={technician?.lat}
            technicianLng={technician?.lng}
          />
        )}

        {/* Order Details */}
        <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-4">
          <h2 className="font-bold text-[#0A1628]">Detalles</h2>
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-sm">
              <Calendar className="w-4 h-4 text-gray-400" />
              <span className="text-gray-700">{order.service_date} · {order.service_time}</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <MapPin className="w-4 h-4 text-gray-400" />
              <span className="text-gray-700">{order.service_address}</span>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <h3 className="text-sm font-semibold text-gray-500 mb-2">Servicios</h3>
            {order.services?.map((svc, i) => (
              <div key={i} className="flex justify-between text-sm py-1">
                <span className="text-gray-600">{svc.service_name}</span>
                <span className="font-semibold">${svc.price?.toLocaleString()}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold text-[#0A1628] pt-2 border-t border-gray-100 mt-2">
              <span>Total</span>
              <span>${order.total_price?.toLocaleString()} MXN</span>
            </div>
          </div>
        </div>

        {/* Agendar inicio del servicio (cliente) */}
        <ScheduleServiceCard order={order} />

        {/* Evidencia + Comprobante (solo completado) */}
        {isCompleted && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl border border-gray-100 p-6 space-y-3"
          >
            <h2 className="font-bold text-[#0A1628]">Evidencia del servicio</h2>
            <p className="text-xs text-gray-500 -mt-1">
              Revisa las fotos antes/después, el checklist y tu firma de aceptación.
            </p>
            <button
              onClick={() => setEvidenceMode("evidencia")}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#013144" }}
            >
              <FileCheck className="w-4 h-4" /> Ver evidencia del servicio
            </button>
            <button
              onClick={() => setEvidenceMode("comprobante")}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-opacity hover:opacity-90"
              style={{ backgroundColor: "#FFCC16", color: "#013144" }}
            >
              <FileText className="w-4 h-4" /> Ver / descargar comprobante
            </button>
          </motion.div>
        )}

        {/* Upsell */}
        {!isCompleted && !isCancelled && (
          <UpsellAfterOrder order={order} />
        )}

        {/* Rating */}
        {isCompleted && !order.client_rating && (
          <div className="bg-white rounded-2xl border border-gray-100 p-6">
            <h2 className="font-bold text-[#0A1628] mb-4">Califica el servicio</h2>
            <div className="flex gap-2 mb-4">
              {[1, 2, 3, 4, 5].map(s => (
                <button key={s} onClick={() => setRating(s)} className="transition-transform hover:scale-110">
                  <Star className={`w-8 h-8 ${s <= rating ? "text-amber-400 fill-amber-400" : "text-gray-200"}`} />
                </button>
              ))}
            </div>
            <Textarea
              placeholder="Cuéntanos tu experiencia..."
              value={comment}
              onChange={e => setComment(e.target.value)}
              className="rounded-xl mb-4"
            />
            <Button
              onClick={() => ratingMutation.mutate({ rating, comment })}
              disabled={!rating || ratingMutation.isPending}
              className="w-full h-12 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-semibold"
            >
              {ratingMutation.isPending
                ? <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Enviando…</span>
                : "Enviar calificación"}
            </Button>
            {ratingError && (
              <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> {ratingError}
              </p>
            )}
          </div>
        )}

        {order.client_rating && (
          <div className="bg-green-50 border border-green-100 rounded-2xl p-5 text-center">
            <div className="flex items-center justify-center gap-1 mb-1">
              {Array(order.client_rating).fill(0).map((_, i) => (
                <Star key={i} className="w-5 h-5 text-amber-400 fill-amber-400" />
              ))}
            </div>
            <p className="text-sm text-green-700">¡Gracias por tu calificación!</p>
          </div>
        )}
      </div>

      {evidenceMode && (
        <ClientEvidenceDialog
          orderId={order.id}
          onClose={() => setEvidenceMode(null)}
          initialComprobante={evidenceMode === "comprobante"}
        />
      )}
    </div>
  );
}
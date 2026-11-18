import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  ChevronLeft, MapPin, Phone, MessageCircle, Navigation, Camera, CheckCircle2, Loader2, BellRing, CheckCheck, ClipboardList,
} from "lucide-react";
import { getStage } from "@/lib/biderStages";
import { dayPayForDate, shiftForDay, JORNADAS, dateForOrder } from "@/lib/biderEarnings";
import ClientEvidenceDialog from "../workproof/ClientEvidenceDialog";
import EtapasTrabajo from "./EtapasTrabajo";
import BitacoraSection from "./BitacoraSection";

export default function JobDetail({ order, onBack, onRefresh, technician, orders }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [showComprobante, setShowComprobante] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [loadingOT, setLoadingOT] = useState(false);
  const stage = getStage(order);
  const service = order.services?.map(s => s.service_name).filter(Boolean).join(", ") || "Servicio";

  // Doble ciego: el bider NO ve el precio al cliente. Solo ve lo que le toca por el DÍA
  // según su jornada (tarifa de día completo/medio día). Si ese día tiene varios trabajos,
  // el pago del día se cuenta una sola vez (no se suma por trabajo).
  const dayDate = dateForOrder(order);
  const dayJobs = (orders || []).filter(o => dateForOrder(o) === dayDate && o.status !== "cancelado");
  const dayPay = technician ? dayPayForDate(orders, technician, dayDate) : 0;
  const dayShift = technician ? shiftForDay(orders, dayDate) : "jornada_completa";
  const jornadaInfo = JORNADAS[dayShift] || JORNADAS.jornada_completa;

  // Acuse automático: marcar VISTO al abrir el trabajo (si fue notificado y no visto aún).
  const hasAssignment = !!order.assignment_notified_at && ["solicitado", "confirmado"].includes(order.status);
  const needsSeen = hasAssignment && !order.assignment_seen_at;
  useEffect(() => {
    if (!needsSeen) return;
    base44.functions.invoke("ackAssignment", { order_id: order.id, action: "seen" })
      .then(() => onRefresh && onRefresh())
      .catch(() => {});
    // solo una vez al abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id]);

  const confirmAssignment = async () => {
    setConfirming(true);
    try {
      await base44.functions.invoke("ackAssignment", { order_id: order.id, action: "confirm" });
      onRefresh && onRefresh();
    } finally { setConfirming(false); }
  };

  const getGps = () => new Promise((res, rej) =>
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), rej, { enableHighAccuracy: true, timeout: 10000 }));

  const openMaps = () => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.service_address || "")}`, "_blank");
  const callClient = () => { if (order.client_phone) window.location.href = `tel:${order.client_phone}`; };
  const whatsappClient = () => {
    const wa = (order.client_whatsapp || order.client_phone || "").replace(/[^0-9]/g, "");
    if (wa) window.open(`https://wa.me/${wa}`, "_blank");
  };

  const doTravelStart = async () => {
    setBusy(true);
    const pos = await getGps().catch(() => null);
    await base44.functions.invoke("updateServiceTimes", { order_id: order.id, action: "travel_start", lat: pos?.lat, lng: pos?.lng });
    setBusy(false); onRefresh();
  };
  const doWorkStart = async () => {
    setBusy(true);
    await base44.functions.invoke("updateServiceTimes", { order_id: order.id, action: "work_start" });
    setBusy(false);
    navigate(`/WorkProofCapture?order_id=${order.id}&mode=before&from=bider`);
  };
  const openEvidence = () => navigate(`/WorkProofCapture?order_id=${order.id}`);

  const verOrdenTrabajo = async () => {
    setLoadingOT(true);
    try {
      const r = await base44.functions.invoke("getOrdenTrabajoByOrder", { order_id: order.id });
      const d = r?.data ?? r;
      if (d?.error) { alert(d.error); return; }
      const w = window.open("", "_blank");
      if (!w) { alert("Permite pop-ups para ver el documento"); return; }
      const fname = (d.file_name || "orden-trabajo").replace(/\.pdf$/i, "");
      w.document.open();
      w.document.write(d.html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},400)}<\/script>`);
      w.document.close();
    } catch (e) {
      alert("No se pudo cargar la orden de trabajo: " + (e?.message || e));
    } finally { setLoadingOT(false); }
  };

  // La etapa del trabajo se lee SOLO de order.status (el mismo campo que usa y escribe el Pipeline).
  // La existencia de evidencia (has_work_proof) NO determina la etapa ni auto-completa la orden.
  // El cierre final lo hace syncWorkProofToOrder cuando el técnico finaliza explícitamente.
  const mainAction = () => {
    if (["solicitado", "confirmado"].includes(order.status)) return { label: "Voy en camino", onClick: doTravelStart, color: "#013144", icon: Navigation, dark: false };
    if (order.status === "tecnico_en_camino") return { label: "Llegué — Iniciar servicio", onClick: doWorkStart, color: "#FFCC16", icon: MapPin, dark: true };
    if (order.status === "en_proceso") return { label: "Registrar evidencia y finalizar", onClick: openEvidence, color: "#FFCC16", icon: Camera, dark: true };
    // El técnico NO cobra: su flujo termina en "Completado" (con evidencia). El cobro/pago lo maneja el sistema/cliente.
    return null;
  };
  const btn = mainAction();

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-10">
      <div className="sticky top-0 z-20 flex items-center gap-2 px-4 py-3 text-white" style={{ backgroundColor: "#013144" }}>
        <button onClick={onBack} className="p-2 -ml-2"><ChevronLeft className="w-6 h-6" /></button>
        <div className="flex-1">
          <p className="font-bold">Detalle del trabajo</p>
          <p className="text-xs text-white/70">{service}</p>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
        {/* Aviso destacado: nuevo trabajo asignado, hasta confirmar */}
        {hasAssignment && !order.assignment_confirmed_at && (
          <div className="rounded-2xl p-3.5 flex items-center gap-3" style={{ backgroundColor: "#FFFBEB", border: "2px solid #FDE68A" }}>
            <BellRing className="w-6 h-6 shrink-0" style={{ color: "#B45309" }} />
            <div className="min-w-0 flex-1">
              <p className="font-extrabold text-sm" style={{ color: "#92400E" }}>Nuevo trabajo asignado</p>
              <p className="text-xs text-amber-700">Confirma que verás este trabajo para avisar al coordinador.</p>
            </div>
          </div>
        )}

        {/* Cliente y servicio */}
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-semibold">Servicio</p>
          <p className="font-bold text-lg" style={{ color: "#013144" }}>{service}</p>
          <p className="text-sm text-gray-600 mt-1">{order.client_name || order.client_email}</p>
          <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
            <span>📅 {order.service_date}</span>
            <span>🕐 {order.service_time || "—"}</span>
          </div>
          <div className="mt-3 pt-3 border-t border-gray-100">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">Lo que te toca por el día</span>
              <span className="font-extrabold text-lg" style={{ color: "#013144" }}>${(dayPay || 0).toLocaleString("es-MX")}</span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {jornadaInfo.label} ({jornadaInfo.hours} h)
              {dayJobs.length > 1 && <span className="text-gray-500"> · {dayJobs.length} trabajos este día · pago del DÍA, no por trabajo</span>}
            </p>
          </div>
        </div>

        {/* Dirección + contacto */}
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-semibold mb-1">Dirección</p>
          <p className="text-sm text-gray-800">{order.service_address || "—"}</p>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button onClick={openMaps} className="flex items-center justify-center gap-2 rounded-xl font-bold text-sm text-white"
              style={{ backgroundColor: "#013144", minHeight: 56 }}>
              <Navigation className="w-5 h-5" /> Ir con GPS
            </button>
            <button onClick={whatsappClient} className="flex items-center justify-center gap-2 rounded-xl font-bold text-sm"
              style={{ backgroundColor: "#FFCC16", color: "#013144", minHeight: 56 }}>
              <MessageCircle className="w-5 h-5" /> WhatsApp
            </button>
          </div>
          {order.client_phone && (
            <button onClick={callClient} className="w-full flex items-center justify-center gap-2 py-3 mt-2 rounded-xl font-semibold text-sm border-2 border-gray-200"
              style={{ color: "#013144", minHeight: 48 }}>
              <Phone className="w-4 h-4" /> Llamar {order.client_phone}
            </button>
          )}
        </div>

        {/* Etapa actual */}
        <div className="flex items-center justify-center gap-2 py-1">
          <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ backgroundColor: stage.bg, color: stage.color }}>
            {stage.label}
          </span>
        </div>

        {/* Acción principal */}
        {btn && (
          <button onClick={btn.onClick} disabled={busy}
            className="w-full flex items-center justify-center gap-2 rounded-2xl font-extrabold text-base disabled:opacity-60 active:scale-[0.99] transition-transform"
            style={{ backgroundColor: btn.color, color: btn.dark ? "#013144" : "white", minHeight: 64 }}>
            {busy ? <Loader2 className="w-6 h-6 animate-spin" /> : <btn.icon className="w-6 h-6" />}
            {busy ? "Procesando..." : btn.label}
          </button>
        )}

        {/* Completado: ver comprobante */}
        {order.status === "completado" && (
          <button onClick={() => setShowComprobante(true)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl font-bold text-sm border-2"
            style={{ borderColor: "#013144", color: "#013144", minHeight: 56 }}>
            <CheckCircle2 className="w-5 h-5" /> Ver comprobante
          </button>
        )}

        {/* Confirmar acuse de recibo del trabajo asignado */}
        {hasAssignment && !order.assignment_confirmed_at && (
          <button onClick={confirmAssignment} disabled={confirming}
            className="w-full flex items-center justify-center gap-2 rounded-2xl font-extrabold text-base disabled:opacity-60 active:scale-[0.99] transition-transform"
            style={{ backgroundColor: "#10B981", color: "white", minHeight: 60 }}>
            {confirming ? <Loader2 className="w-6 h-6 animate-spin" /> : <CheckCheck className="w-6 h-6" />}
            {confirming ? "Confirmando..." : "Confirmar que veré este trabajo"}
          </button>
        )}
        {hasAssignment && order.assignment_confirmed_at && (
          <p className="text-center font-bold text-green-600 flex items-center justify-center gap-1.5">
            <CheckCheck className="w-4 h-4" /> Trabajo confirmado
          </p>
        )}

        {/* Ver orden de trabajo (documento generado al asignar) */}
        <button onClick={verOrdenTrabajo} disabled={loadingOT}
          className="w-full flex items-center justify-center gap-2 rounded-2xl font-bold text-sm border-2 disabled:opacity-60"
          style={{ borderColor: "#013144", color: "#013144", minHeight: 52 }}>
          {loadingOT ? <Loader2 className="w-5 h-5 animate-spin" /> : <ClipboardList className="w-5 h-5" />}
          {loadingOT ? "Cargando..." : "Ver orden de trabajo"}
        </button>

        {/* Etapas del trabajo (OpStage) — el técnico ve el avance del proyecto */}
        <EtapasTrabajo order={order} />

        {/* Bitácora de avance (texto + voz) — se habilita cuando el servicio está en curso */}
        <BitacoraSection order={order} enabled={["tecnico_en_camino", "en_proceso"].includes(order.status)} />

        {order.status === "cancelado" && <p className="text-center font-bold text-red-500">Trabajo cancelado</p>}
      </div>

      {showComprobante && <ClientEvidenceDialog orderId={order.id} onClose={() => setShowComprobante(false)} />}
    </div>
  );
}
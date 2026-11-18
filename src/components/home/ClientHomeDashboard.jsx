import React, { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPageUrl, orderTrackingUrl } from "@/utils";
import {
  Calendar, Camera, ChevronRight, FileText, CreditCard,
  Wrench, Sparkles, ArrowRight, Loader2, CheckCircle2
} from "lucide-react";
import AgendarCotizacionModal from "../cotizacion/AgendarCotizacionModal";
import { calcularResumenPagos, formatMXN } from "@/lib/pagosUtils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const STATUS_LABEL = {
  solicitado: "Solicitado",
  confirmado: "Confirmado",
  tecnico_en_camino: "Técnico en camino",
  en_proceso: "En proceso",
  completado: "Completado",
  cancelado: "Cancelado",
};
const LIVE_STEPS = new Set(["tecnico_en_camino", "en_proceso"]);

// Reusa getMyCotizaciones (fail-closed, acotado al usuario autenticado).
// Resuelve linked_order_id + scheduled_date/time + order_status + anticipo + total.
async function fetchMyCotizaciones() {
  const r = await base44.functions.invoke("getMyCotizaciones", {});
  const d = r?.data ?? r;
  return Array.isArray(d) ? d : Array.isArray(r) ? r : [];
}

// Dashboard app-style para el cliente logueado (Uber/Rappi/DiDi).
// Se reconecta a los datos REALES del cliente vía getMyCotizaciones (no recrea ni borra).
export default function ClientHomeDashboard({ user }) {
  const queryClient = useQueryClient();
  const [agendarFor, setAgendarFor] = useState(null);
  const firstName = (user?.full_name || "Hola").split(" ")[0] || "Hola";

  const { data: cotizaciones = [], isLoading } = useQuery({
    queryKey: ["my-cotizaciones"],
    queryFn: fetchMyCotizaciones,
    enabled: !!user,
  });

  // Cálculo de pagos compartido con MisPagos (misma fuente: getMyCotizaciones).
  const { aceptadas, saldoPorPagar: saldo, conAnticipoPendiente: anticipoPendiente } =
    calcularResumenPagos(cotizaciones);
  const enCamino = aceptadas.find(c => LIVE_STEPS.has(c.order_status));
  const porAgendar = aceptadas.find(c => !c.scheduled_date || !c.scheduled_time);
  const agendada = aceptadas.find(
    c => c.scheduled_date && c.scheduled_time && c.order_status !== "completado"
  );
  const pendingQuotes = cotizaciones.filter(c => c.status === "activa");

  const refreshCotizaciones = () =>
    queryClient.invalidateQueries({ queryKey: ["my-cotizaciones"] });

  let mainCard;
  if (isLoading) {
    mainCard = (
      <div className="rounded-3xl bg-gray-50 h-44 mb-5 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-gray-300" />
      </div>
    );
  } else if (enCamino) {
    mainCard = (
      <Link
        to={orderTrackingUrl(enCamino.linked_order_id)}
        className="block rounded-3xl shadow-lg mb-5 overflow-hidden"
        style={{ background: BID_NAVY }}
      >
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span
              className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
              style={{ background: BID_GOLD, color: BID_NAVY }}
            >
              {STATUS_LABEL[enCamino.order_status] || "En curso"}
            </span>
            <span className="text-[11px] text-white/60 font-medium">Dar seguimiento</span>
          </div>
          <p className="text-white font-extrabold text-lg leading-snug mb-1">
            {enCamino.service_label || "Servicio"}
          </p>
          <div className="space-y-1.5 mt-3">
            {enCamino.scheduled_date && (
              <div className="flex items-center gap-2 text-white/80 text-sm">
                <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} />
                <span>{enCamino.scheduled_date}{enCamino.scheduled_time ? ` · ${enCamino.scheduled_time}` : ""}</span>
              </div>
            )}
          </div>
          <div
            className="mt-4 flex items-center justify-center gap-2 rounded-2xl font-bold text-sm"
            style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52, padding: "12px 0" }}
          >
            Ver seguimiento en vivo <ArrowRight className="w-4 h-4" />
          </div>
        </div>
      </Link>
    );
  } else if (porAgendar) {
    // Siguiente paso: cotización firmada que aún falta de agendar → UN botón que abre el flujo existente.
    mainCard = (
      <div className="rounded-3xl bg-white shadow-lg border border-gray-50 p-5 mb-5">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ background: BID_GOLD }}>
            <CheckCircle2 className="w-5 h-5" style={{ color: BID_NAVY }} />
          </div>
          <h2 className="font-extrabold text-lg" style={{ color: BID_NAVY }}>Cotización firmada</h2>
        </div>
        <p className="text-sm text-gray-500 mb-1">
          Ya quedó aceptada <strong style={{ color: BID_NAVY }}>{porAgendar.folio}</strong>
          {porAgendar.service_label ? ` · ${porAgendar.service_label}` : ""}.
        </p>
        <p className="text-sm text-gray-500 mb-4">Elige fecha y hora para tu servicio.</p>
        <button
          onClick={() => setAgendarFor(porAgendar)}
          className="w-full flex items-center justify-center gap-2 rounded-2xl font-bold text-sm"
          style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 56, padding: "14px 0" }}
        >
          <Calendar className="w-5 h-5" /> Agendar servicio
        </button>
      </div>
    );
  } else if (agendada) {
    mainCard = (
      <Link
        to={orderTrackingUrl(agendada.linked_order_id)}
        className="block rounded-3xl shadow-lg mb-5 overflow-hidden"
        style={{ background: BID_NAVY }}
      >
        <div className="p-5">
          <div className="flex items-center justify-between mb-3">
            <span
              className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full"
              style={{ background: BID_GOLD, color: BID_NAVY }}
            >
              {STATUS_LABEL[agendada.order_status] || "Agendado"}
            </span>
            <span className="text-[11px] text-white/60 font-medium">Dar seguimiento</span>
          </div>
          <p className="text-white font-extrabold text-lg leading-snug mb-1">
            {agendada.service_label || "Servicio"}
          </p>
          <div className="space-y-1.5 mt-3">
            <div className="flex items-center gap-2 text-white/80 text-sm">
              <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} />
              <span>{agendada.scheduled_date}{agendada.scheduled_time ? ` · ${agendada.scheduled_time}` : ""}</span>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); setAgendarFor(agendada); }}
              className="flex items-center justify-center gap-2 rounded-2xl font-bold text-sm"
              style={{ background: "transparent", color: BID_GOLD, border: "1px solid rgba(255,204,22,0.5)", minHeight: 52, padding: "12px 0" }}
            >
              Reagendar
            </button>
            <div
              className="flex items-center justify-center gap-2 rounded-2xl font-bold text-sm"
              style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52, padding: "12px 0" }}
            >
              Dar seguimiento <ArrowRight className="w-4 h-4" />
            </div>
          </div>
        </div>
      </Link>
    );
  } else if (pendingQuotes.length > 0) {
    mainCard = (
      <div className="rounded-3xl bg-white shadow-lg border border-gray-50 p-5 mb-5">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ background: BID_GOLD }}>
            <FileText className="w-5 h-5" style={{ color: BID_NAVY }} />
          </div>
          <h2 className="font-extrabold text-lg" style={{ color: BID_NAVY }}>Tienes cotizaciones esperándote</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          {pendingQuotes.length} cotización{pendingQuotes.length === 1 ? "" : "es"} pendiente{pendingQuotes.length === 1 ? "" : "s"} de aceptar.
        </p>
        <Link
          to="/mis-cotizaciones"
          className="w-full flex items-center justify-center gap-2 rounded-2xl font-bold text-sm"
          style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 56, padding: "14px 0" }}
        >
          <FileText className="w-5 h-5" /> Ver mis cotizaciones
        </Link>
      </div>
    );
  } else {
    mainCard = (
      <div className="rounded-3xl bg-white shadow-lg border border-gray-50 p-5 mb-5">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-2xl flex items-center justify-center" style={{ background: BID_GOLD }}>
            <Sparkles className="w-5 h-5" style={{ color: BID_NAVY }} />
          </div>
          <h2 className="font-extrabold text-lg" style={{ color: BID_NAVY }}>¿Listo para tu servicio?</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4 leading-relaxed">
          Pide un servicio y nuestro equipo lo coordina contigo en minutos.
        </p>
        <Link
          to={createPageUrl("BookService")}
          className="w-full flex items-center justify-center gap-2 rounded-2xl font-bold text-sm"
          style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 56, padding: "14px 0" }}
        >
          <Calendar className="w-5 h-5" /> Agendar servicio
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 pt-5 pb-4">
      {/* Saludo */}
      <div className="mb-5">
        <p className="text-xs font-medium text-gray-400">Bienvenido</p>
        <h1 className="text-2xl font-extrabold leading-tight" style={{ color: BID_NAVY }}>
          Hola, {firstName}
        </h1>
      </div>

      {/* Tarjeta principal: siguiente paso / estado con datos reales */}
      {mainCard}

      {/* Accesos rápidos: Mis servicios + Home Scan (sin duplicar "Agendar") */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        <Link
          to={createPageUrl("MyOrders")}
          className="rounded-3xl bg-white shadow-sm border border-gray-50 p-4 flex flex-col gap-2 active:scale-[0.98] transition-transform"
        >
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: BID_NAVY }}>
            <Wrench className="w-6 h-6" style={{ color: BID_GOLD }} />
          </div>
          <div>
            <p className="font-bold text-sm" style={{ color: BID_NAVY }}>Mis servicios</p>
            <p className="text-[11px] text-gray-400">Tus órdenes y seguimiento</p>
          </div>
        </Link>
        <Link
          to="/HomeScanLanding"
          className="rounded-3xl bg-white shadow-sm border border-gray-50 p-4 flex flex-col gap-2 active:scale-[0.98] transition-transform"
        >
          <div className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: BID_GOLD }}>
            <Camera className="w-6 h-6" style={{ color: BID_NAVY }} />
          </div>
          <div>
            <p className="font-bold text-sm" style={{ color: BID_NAVY }}>Home Scan</p>
            <p className="text-[11px] text-gray-400">Escanea tu hogar</p>
          </div>
        </Link>
      </div>

      {/* Resumen discreto */}
      <div className="space-y-3">
        <Link
          to="/mis-cotizaciones"
          className="block rounded-2xl bg-white shadow-sm border border-gray-50 p-4 flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#FFF8E6" }}>
            <FileText className="w-5 h-5" style={{ color: BID_NAVY }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm" style={{ color: BID_NAVY }}>Cotizaciones</p>
            <p className="text-xs text-gray-400">
              {pendingQuotes.length > 0
                ? `${pendingQuotes.length} pendiente${pendingQuotes.length === 1 ? "" : "s"} de aceptar`
                : aceptadas.length > 0
                  ? `${aceptadas.length} aceptada${aceptadas.length === 1 ? "" : "s"}`
                  : "Sin cotizaciones pendientes"}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-300" />
        </Link>

        <Link
          to="/mis-pagos"
          className="block rounded-2xl bg-white shadow-sm border border-gray-50 p-4 flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "#FEE2E2" }}>
            <CreditCard className="w-5 h-5 text-red-500" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm" style={{ color: BID_NAVY }}>Saldo por pagar</p>
            <p className="text-xs text-gray-400">
              {saldo > 0
                ? `${formatMXN(saldo)} MXN pendiente`
                : anticipoPendiente
                  ? "Anticipo en revisión"
                  : "Todo al día"}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-300" />
        </Link>
      </div>

      {agendarFor && (
        <AgendarCotizacionModal
          cotizacion={agendarFor}
          onClose={() => { setAgendarFor(null); refreshCotizaciones(); }}
        />
      )}
    </div>
  );
}
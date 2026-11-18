import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { CreditCard, LogIn, CheckCircle2, Clock, Calendar, MessageCircle, Wallet, CreditCard as CardIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { calcularResumenPagos, formatMXN, PAGO_CONTACTO } from "@/lib/pagosUtils";
import { useQueryClient } from "@tanstack/react-query";
import PagoTarjetaModal from "@/components/cotizacion/PagoTarjetaModal";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Reusa getMyCotizaciones (fail-closed, acotado al usuario autenticado).
async function fetchMyCotizaciones() {
  const r = await base44.functions.invoke("getMyCotizaciones", {});
  const d = r?.data ?? r;
  return Array.isArray(d) ? d : Array.isArray(r) ? r : [];
}

// Vista de pagos del cliente: muestra todo lo que tenga que ver con su dinero.
// Cotizaciones aceptadas (aunque no tengan orden agendada) con total, anticipo y saldo.
// Instrucciones de pago: tarjeta desde la app, transferencia/SPEI o WhatsApp.
export default function MisPagos() {
  const [user, setUser] = useState(null);
  const [payModal, setPayModal] = useState(null); // { cot, concepto }
  useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);
  const queryClient = useQueryClient();

  const { data: cotizaciones = [], isLoading } = useQuery({
    queryKey: ["my-cotizaciones"],
    queryFn: fetchMyCotizaciones,
    enabled: !!user,
  });

  const refreshPagos = () => queryClient.invalidateQueries({ queryKey: ["my-cotizaciones"] });

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center max-w-sm">
          <LogIn className="w-8 h-8 mx-auto mb-2 text-gray-400" />
          <p className="font-bold text-gray-800">Inicia sesión</p>
          <p className="text-xs text-gray-500 mt-1">Necesitas iniciar sesión para ver tus pagos.</p>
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

  const { aceptadas, totalContratado, totalPagado, saldoPorPagar, conAnticipoPendiente } =
    calcularResumenPagos(cotizaciones);

  const pendientes = aceptadas.filter(c => c.anticipo_status === "pendiente");
  const pagados = aceptadas.filter(c => c.anticipo_status === "pagado");

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-24">
      <div className="max-w-md mx-auto px-4 pt-6">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: BID_NAVY }}>
            <CreditCard className="w-4 h-4" style={{ color: BID_GOLD }} />
          </div>
          <h1 className="text-xl font-extrabold" style={{ color: BID_NAVY }}>Mis pagos</h1>
        </div>
        <p className="text-xs text-gray-500 mb-4">Saldo y estado de pago de tus servicios.</p>

        {/* Resumen: total contratado, total pagado, saldo por pagar */}
        <div className="rounded-2xl p-5 mb-5" style={{ background: BID_NAVY }}>
          <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: BID_GOLD }}>Saldo por pagar</p>
          <p className="text-3xl font-extrabold text-white">{formatMXN(saldoPorPagar)} <span className="text-lg">MXN</span></p>
          <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-white/10">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Contratado</p>
              <p className="text-sm font-bold text-white">{formatMXN(totalContratado)} MXN</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Pagado</p>
              <p className="text-sm font-bold text-white">{formatMXN(totalPagado)} MXN</p>
            </div>
          </div>
          <p className="text-xs text-white/60 mt-3">
            {conAnticipoPendiente
              ? `${pendientes.length} servicio${pendientes.length === 1 ? "" : "s"} con anticipo pendiente`
              : saldoPorPagar > 0
                ? "Saldo restante de tus servicios"
                : "Todo al día"}
          </p>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array(3).fill(0).map((_, i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}
          </div>
        ) : aceptadas.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
            <Wallet className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-bold text-gray-700 text-sm">Aún no tienes pagos registrados</p>
            <p className="text-xs text-gray-400 mt-1">Cuando aceptes una cotización, aquí verás tu anticipo y saldo.</p>
            <Link
              to="/mis-cotizaciones"
              className="inline-block mt-4 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
              style={{ background: BID_NAVY }}
            >
              Ver mis cotizaciones
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {pendientes.length > 0 && (
              <div>
                <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Anticipo pendiente</h2>
                <div className="space-y-3">
                  {pendientes.map(c => (
                    <PagoCard key={c.id} cot={c} estado="pendiente" user={user} onPayTarjeta={(concepto) => setPayModal({ cot: c, concepto })} />
                  ))}
                </div>
              </div>
            )}
            {pagados.length > 0 && (
              <div>
                <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">Anticipo pagado</h2>
                <div className="space-y-3">
                  {pagados.map(c => (
                    <PagoCard key={c.id} cot={c} estado="pagado" user={user} onPayTarjeta={(concepto) => setPayModal({ cot: c, concepto })} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {payModal && (
        <PagoTarjetaModal
          cotizacion_id={payModal.cot.id}
          concepto={payModal.concepto}
          amountDisplay={payModal.concepto === "anticipo"
            ? (Number(payModal.cot.anticipo_amount) || 0)
            : Math.max(0, (Number(payModal.cot.total) || 0) - (Number(payModal.cot.anticipo_amount) || 0))}
          order_id={payModal.cot.linked_order_id || ""}
          clientEmail={user?.email || ""}
          folio={payModal.cot.folio}
          onClose={() => setPayModal(null)}
          onSuccess={refreshPagos}
        />
      )}
    </div>
  );
}

function PagoCard({ cot, estado, user, onPayTarjeta }) {
  const pendiente = estado === "pendiente";
  const total = Number(cot.total) || 0;
  const anticipo = Number(cot.anticipo_amount) || 0;
  const saldo = Math.max(0, total - (cot.anticipo_status === "pagado" ? anticipo : 0));
  const waMsg = encodeURIComponent(
    `Hola, soy ${cot.client_name || ""}. Quiero informar mi pago de la cotización ${cot.folio || ""} (${pendiente ? "anticipo" : "saldo"} ${formatMXN(pendiente ? anticipo : saldo)} MXN).`
  );
  const waLink = `https://wa.me/${PAGO_CONTACTO.whatsapp}?text=${waMsg}`;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <span className="text-xs font-bold block" style={{ color: BID_NAVY }}>{cot.service_label || "Servicio"}</span>
          <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
            <span>{cot.folio || ""}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {cot.scheduled_date ? `${cot.scheduled_date}${cot.scheduled_time ? ` · ${cot.scheduled_time}` : ""}` : "Por agendar"}
            </span>
          </div>
        </div>
        {pendiente ? (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 flex items-center gap-1 shrink-0">
            <Clock className="w-3 h-3" /> Pendiente
          </span>
        ) : (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700 flex items-center gap-1 shrink-0">
            <CheckCircle2 className="w-3 h-3" /> Pagado
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-gray-50 rounded-lg p-2">
          <p className="text-gray-400">Total</p>
          <p className="font-bold text-gray-700">{formatMXN(total)} MXN</p>
        </div>
        <div className="bg-gray-50 rounded-lg p-2">
          <p className="text-gray-400">Anticipo (50%)</p>
          <p className="font-bold" style={{ color: pendiente ? "#B45309" : "#15803D" }}>
            {formatMXN(anticipo)} MXN
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-1">
        <span className="text-gray-500">Saldo</span>
        <span className="font-bold" style={{ color: BID_NAVY }}>{formatMXN(saldo)} MXN</span>
      </div>

      {pendiente && (
        <div className="border-t border-gray-100 pt-3 space-y-2">
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Pagar anticipo</p>
          <button
            onClick={() => onPayTarjeta("anticipo")}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: BID_NAVY }}
          >
            <CardIcon className="w-4 h-4" style={{ color: BID_GOLD }} /> Pagar con tarjeta · {formatMXN(anticipo)} MXN
          </button>
          <div className="bg-[#FFF8E6] rounded-lg p-3 text-xs text-gray-600 space-y-1">
            <p><strong>Transferencia / SPEI:</strong> contáctanos para recibir los datos bancarios.</p>
            <p className="text-gray-400">Envía tu comprobante y folio por WhatsApp para confirmar tu pago.</p>
          </div>
          <a
            href={waLink}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: "#16A34A" }}
          >
            <MessageCircle className="w-4 h-4" /> Pagar por WhatsApp
          </a>
        </div>
      )}

      {!pendiente && saldo > 0 && (
        <div className="border-t border-gray-100 pt-3 space-y-2">
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Pagar saldo restante</p>
          <button
            onClick={() => onPayTarjeta("saldo")}
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: BID_NAVY }}
          >
            <CardIcon className="w-4 h-4" style={{ color: BID_GOLD }} /> Pagar con tarjeta · {formatMXN(saldo)} MXN
          </button>
          <a
            href={waLink}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: "#16A34A" }}
          >
            <MessageCircle className="w-4 h-4" /> Pagar saldo por WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
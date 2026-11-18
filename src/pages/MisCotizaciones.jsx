import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import AceptarCotizacionModal from "../components/cotizacion/AceptarCotizacionModal";
import AgendarCotizacionModal from "../components/cotizacion/AgendarCotizacionModal";
import { Loader2, Calendar, LogIn, FileText, CheckCircle2 } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}
function fmtDate(d) {
  return d ? new Date(d).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }) : "—";
}

export default function MisCotizaciones() {
  const queryClient = useQueryClient();
  const [acceptFor, setAcceptFor] = useState(null);
  const [agendarFor, setAgendarFor] = useState(null);

  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me().catch(() => null),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["my-cotizaciones"],
    queryFn: async () => {
      const r = await base44.functions.invoke("getMyCotizaciones", {});
      const d = r?.data ?? r;
      return Array.isArray(d) ? d : Array.isArray(r) ? r : [];
    },
    enabled: !!user,
  });

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center max-w-sm">
          <LogIn className="w-8 h-8 mx-auto mb-2 text-gray-400" />
          <p className="font-bold text-gray-800">Inicia sesión</p>
          <p className="text-xs text-gray-500 mt-1">Necesitas iniciar sesión para ver y aceptar tus cotizaciones.</p>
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

  const list = data || [];

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-24">
      <div className="max-w-md mx-auto px-4 pt-6">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="flex items-center justify-center rounded-xl" style={{ width: 36, height: 36, background: BID_NAVY }}>
            <FileText className="w-4 h-4" style={{ color: BID_GOLD }} />
          </div>
          <h1 className="text-xl font-extrabold" style={{ color: BID_NAVY }}>Mis cotizaciones</h1>
        </div>
        <p className="text-xs text-gray-500 mb-4">Revisa y acepta las cotizaciones que BID te ha enviado.</p>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
          </div>
        ) : list.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center text-sm text-gray-400">
            Aún no tienes cotizaciones.
          </div>
        ) : (
          <div className="space-y-3">
            {list.map((c) => {
              const activa = c.status === "activa";
              return (
                <div key={c.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold" style={{ color: BID_NAVY }}>{c.folio}</span>
                    {c.status === "aceptada" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700">Aceptada</span>
                    ) : c.status === "expirada" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">Vencida</span>
                    ) : c.status === "cancelada" ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-600">Cancelada</span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "#FFF8E6", color: BID_NAVY }}>Vigente</span>
                    )}
                  </div>

                  <p className="font-semibold text-sm text-gray-800">{c.service_label || "Servicio"}</p>
                  <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />{fmtDate(c.quote_date)}
                    </span>
                    <span className="font-bold" style={{ color: BID_NAVY }}>{formatMXN(c.total)}</span>
                  </div>

                  {c.status === "aceptada" && (
                    <div className="mt-3 pt-3 border-t border-gray-50 flex items-center gap-3">
                      {c.accepted_signature_url && (
                        <img src={c.accepted_signature_url} alt="firma" className="h-10 w-24 object-contain border border-gray-200 rounded bg-white" />
                      )}
                      <div className="text-xs text-gray-500">
                        <p className="font-semibold text-gray-700">{c.accepted_by || "—"}</p>
                        <p>{fmtDate(c.accepted_at)}</p>
                        {c.anticipo_amount != null && c.anticipo_amount > 0 && (
                          <p className="mt-0.5 font-semibold" style={{ color: "#b8960a" }}>Anticipo: {formatMXN(c.anticipo_amount)}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {c.status === "aceptada" && (
                    <div className="mt-3 pt-3 border-t border-gray-50">
                      {c.scheduled_date && c.scheduled_time ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-xs">
                            <CheckCircle2 className="w-4 h-4 text-green-600" />
                            <span className="text-green-700 font-semibold">Agendado: {c.scheduled_date} · {c.scheduled_time}</span>
                          </div>
                          <button
                            onClick={() => setAgendarFor(c)}
                            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold border-2"
                            style={{ borderColor: BID_NAVY, color: BID_NAVY, minHeight: 44 }}
                          >
                            <Calendar className="w-4 h-4" /> Reagendar servicio
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setAgendarFor(c)}
                          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold"
                          style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 44 }}
                        >
                          <Calendar className="w-4 h-4" /> Agendar servicio
                        </button>
                      )}
                    </div>
                  )}

                  <div className="mt-3 flex gap-2">
                    <Link
                      to={`/cotizacion?token=${c.token}`}
                      className="flex-1 text-center py-2.5 rounded-xl text-xs font-bold border-2"
                      style={{ borderColor: BID_NAVY, color: BID_NAVY }}
                    >
                      Ver cotización
                    </Link>
                    {activa && (
                      <button
                        onClick={() => setAcceptFor(c)}
                        className="flex-1 py-2.5 rounded-xl text-xs font-bold"
                        style={{ background: BID_GOLD, color: BID_NAVY }}
                      >
                        Aceptar y firmar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {acceptFor && (
        <AceptarCotizacionModal
          token={acceptFor.token}
          folio={acceptFor.folio}
          total={acceptFor.total}
          clientName={user?.full_name || ""}
          onClose={() => setAcceptFor(null)}
          onAccepted={() => queryClient.invalidateQueries({ queryKey: ["my-cotizaciones"] })}
        />
      )}

      {agendarFor && (
        <AgendarCotizacionModal
          cotizacion={agendarFor}
          onClose={() => setAgendarFor(null)}
        />
      )}
    </div>
  );
}
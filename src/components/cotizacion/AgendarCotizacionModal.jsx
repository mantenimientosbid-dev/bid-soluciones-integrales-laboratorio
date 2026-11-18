import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X, Calendar, CheckCircle2, Loader2, AlertCircle } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Modal reutilizable para AGENDAR el servicio de una cotización ACEPTADA/firmada.
// Reusa agendarInicioServicio (guarda fecha/hora en la orden ligada + notifica al
// bider). Crea/líga la orden si hace falta (idempotente). SIN gate de pago: el
// cliente puede agendar aunque el anticipo esté pendiente. Doble ciego.
export default function AgendarCotizacionModal({ cotizacion, onClose }) {
  const queryClient = useQueryClient();
  const today = new Date().toLocaleDateString("sv-SE");
  const [fecha, setFecha] = useState(cotizacion?.scheduled_date || "");
  const [hora, setHora] = useState(cotizacion?.scheduled_time || "");
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  const mutation = useMutation({
    mutationFn: () => base44.functions.invoke("agendarInicioServicio", {
      order_id: cotizacion?.linked_order_id || "",
      cotizacion_token: cotizacion?.token || "",
      service_date: fecha,
      service_time: hora,
    }),
    onSuccess: (r) => {
      const d = r?.data || r;
      if (d?.error) { setError(d.error); return; }
      setDone(true);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["my-cotizaciones"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-cotizaciones"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-orders"] });
    },
    onError: (e) => setError(e?.response?.data?.error || e?.message || "Error al agendar"),
  });

  const valid = fecha && hora;

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center overflow-auto p-3">
      <div className="bg-white w-full max-w-md rounded-2xl mt-6 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 rounded-t-2xl" style={{ background: BID_NAVY }}>
          <h3 className="text-white font-bold text-sm flex items-center gap-2">
            <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} /> Agendar servicio
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {cotizacion?.folio && (
            <p className="text-xs text-gray-500">
              Cotización <strong style={{ color: BID_NAVY }}>{cotizacion.folio}</strong>
              {cotizacion.service_label ? ` · ${cotizacion.service_label}` : ""}
            </p>
          )}

          {done ? (
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-green-700">Tu servicio quedó agendado para {fecha} · {hora}</p>
                <p className="text-xs text-gray-500 mt-1">Tu asesor de BID confirmará los detalles y te notificará al asignar tu bider.</p>
              </div>
            </div>
          ) : (
            <>
              <p className="text-xs text-gray-600">
                Elige la fecha y hora de inicio de tu servicio. No necesitas pagar el anticipo ahora.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 mb-1 block">Fecha</label>
                  <input
                    type="date"
                    min={today}
                    value={fecha}
                    onChange={e => setFecha(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 mb-1 block">Hora</label>
                  <input
                    type="time"
                    value={hora}
                    onChange={e => setHora(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm"
                  />
                </div>
              </div>
              {error && (
                <p className="text-xs text-red-500 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {error}
                </p>
              )}
              <button
                onClick={() => mutation.mutate()}
                disabled={!valid || mutation.isPending}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold disabled:opacity-40"
                style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52 }}
              >
                {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
                Confirmar agenda
              </button>
            </>
          )}

          {done && (
            <button
              onClick={onClose}
              className="w-full py-3 rounded-xl text-sm font-bold"
              style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 48 }}
            >
              Listo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
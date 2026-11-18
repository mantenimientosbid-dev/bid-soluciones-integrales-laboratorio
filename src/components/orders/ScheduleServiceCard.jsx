import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar, CheckCircle2, Loader2, AlertCircle } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Tarjeta para que el CLIENTE agende el inicio de su servicio (fecha + hora).
// Solo se muestra para órdenes agendables (solicitado/confirmado, no completadas/canceladas).
// Doble ciego: no muestra costo del técnico ni margen (la orden no los guarda).
export default function ScheduleServiceCard({ order }) {
  const queryClient = useQueryClient();
  const today = new Date().toLocaleDateString("sv-SE");
  const [fecha, setFecha] = useState(order?.service_date || "");
  const [hora, setHora] = useState(order?.service_time || "");
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  const mutation = useMutation({
    mutationFn: () => base44.functions.invoke("agendarInicioServicio", {
      order_id: order.id,
      service_date: fecha,
      service_time: hora,
    }),
    onSuccess: (r) => {
      const d = r?.data || r;
      if (d?.error) { setError(d.error); return; }
      setDone(true);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["order", order.id] });
    },
    onError: (e) => setError(e?.response?.data?.error || e?.message || "Error al agendar"),
  });

  // Solo órdenes agendables.
  if (!order || !["solicitado", "confirmado"].includes(order.status)) return null;

  const valid = fecha && hora;
  const alreadySet = order?.service_date && order?.service_time;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex items-center justify-center rounded-lg" style={{ width: 32, height: 32, background: BID_NAVY }}>
          <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} />
        </div>
        <h2 className="font-bold text-[#0A1628] text-sm">Agendar inicio del servicio</h2>
      </div>

      {done ? (
        <div className="space-y-3">
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-green-700">Tu servicio quedó agendado para {fecha} · {hora}</p>
              <p className="text-xs text-gray-500 mt-1">
                {order?.technician_id
                  ? "Tu bider fue notificado y lo verá en su app."
                  : "Tu asesor de BID confirmará los detalles y te notificará al asignar tu bider."}
              </p>
            </div>
          </div>
          <button
            onClick={() => setDone(false)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-opacity hover:opacity-90"
            style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 48 }}
          >
            <Calendar className="w-4 h-4" /> Reagendar
          </button>
        </div>
      ) : (
        <>
          {alreadySet && (
            <p className="text-xs text-gray-500">
              Fecha actual: {order.service_date} {order.service_time}. Puedes reagendar si lo necesitas.
            </p>
          )}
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
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40"
            style={{ background: BID_NAVY, minHeight: 48 }}
          >
            {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
            {alreadySet ? "Confirmar reagenda" : "Confirmar agenda"}
          </button>
        </>
      )}
    </div>
  );
}
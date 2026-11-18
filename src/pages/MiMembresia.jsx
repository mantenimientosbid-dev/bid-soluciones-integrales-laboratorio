import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Loader2, Crown, Check, Calendar, Clock } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

const STATUS_STYLE = {
  activa: { bg: "#DCFCE7", color: "#15803D", label: "Activa" },
  pendiente: { bg: "#FFF3D0", color: "#946800", label: "Pendiente" },
  vencida: { bg: "#FEE2E2", color: "#B91C1C", label: "Vencida" },
  cancelada: { bg: "#F1F5F9", color: "#64748B", label: "Cancelada" },
};

// Panel "Mi membresía" del cliente. Solo ve lo suyo (RLS por user_id).
export default function MiMembresia() {
  const { data: user } = useQuery({ queryKey: ["me"], queryFn: () => base44.auth.me().catch(() => null) });
  const { data: memRaw, isLoading } = useQuery({
    queryKey: ["mi-membresia"],
    queryFn: () => base44.entities.MembresiaCliente.filter({ user_id: user?.id }, "-created_date", 10),
    enabled: !!user?.id,
  });
  const mem = (memRaw || [])[0] || null;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex items-center justify-center w-12 h-12 rounded-2xl" style={{ backgroundColor: BID_NAVY }}>
          <Crown className="w-6 h-6" style={{ color: BID_GOLD }} />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>Mi membresía</h1>
          <p className="text-sm text-gray-500">Tu plan y beneficios.</p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} /></div>
      ) : !mem ? (
        <div className="bg-white rounded-2xl p-8 text-center border" style={{ borderColor: "#E5E7EB" }}>
          <Crown className="w-10 h-10 mx-auto mb-3 opacity-30" style={{ color: BID_NAVY }} />
          <p className="text-gray-600 font-semibold mb-1">Aún no tienes una membresía</p>
          <p className="text-sm text-gray-400 mb-5">Adquiere una y accede a beneficios exclusivos para tu hogar.</p>
          <Link to="/membresia" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold"
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            <Crown className="w-4 h-4" /> Adquirir membresía
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
          <div className="p-5" style={{ backgroundColor: BID_NAVY }}>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>Plan actual</p>
                <p className="text-xl font-extrabold" style={{ color: BID_GOLD }}>{mem.plan_name}</p>
              </div>
              {(() => { const s = STATUS_STYLE[mem.status] || STATUS_STYLE.pendiente; return (
                <span className="px-3 py-1 rounded-full text-xs font-bold" style={{ backgroundColor: s.bg, color: s.color }}>{s.label}</span>
              ); })()}
            </div>
            <p className="text-sm mt-2" style={{ color: "rgba(255,255,255,0.8)" }}>{money(mem.price)} / {mem.periodicity === "anual" ? "año" : "mes"}</p>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-xs text-gray-400 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Inicio</p>
                <p className="font-bold mt-1" style={{ color: BID_NAVY }}>{mem.start_date ? formatearFecha(mem.start_date) : "—"}</p>
              </div>
              <div className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Próxima renovación</p>
                <p className="font-bold mt-1" style={{ color: BID_NAVY }}>{mem.next_renewal_date ? formatearFecha(mem.next_renewal_date) : "—"}</p>
              </div>
            </div>

            <div>
              <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-2">Beneficios</p>
              <ul className="space-y-2">
                {(mem.benefits || []).map((b, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <span className="rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ width: 18, height: 18, backgroundColor: "#DCFCE7" }}>
                      <Check className="w-3 h-3" style={{ color: "#15803D" }} />
                    </span>{b}
                  </li>
                ))}
                {(!mem.benefits || mem.benefits.length === 0) && <li className="text-sm text-gray-400">Sin beneficios.</li>}
              </ul>
            </div>

            {mem.status === "pendiente" && (
              <div className="rounded-xl p-3 text-sm" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}>
                Tu solicitud está pendiente. El equipo te contactará para confirmar la activación.
              </div>
            )}
            {mem.status === "activa" && (
              <Link to="/membresia" className="text-xs font-semibold" style={{ color: BID_NAVY }}>Ver otros planes →</Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
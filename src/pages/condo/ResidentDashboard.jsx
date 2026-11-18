import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import {
  Camera, FileText, AlertCircle, CheckCircle, Clock, XCircle, Wrench,
  MapPin, Building2, ArrowLeft, Bell, Megaphone
} from "lucide-react";
import HomeButton from "../../components/HomeButton";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const STATUS = {
  pendiente:  { label: "Nuevo",      color: "bg-yellow-100 text-yellow-700", icon: Clock },
  aprobado:   { label: "Aprobado",   color: "bg-green-100 text-green-700",   icon: CheckCircle },
  rechazado:  { label: "Rechazado",  color: "bg-red-100 text-red-700",       icon: XCircle },
  en_proceso: { label: "En proceso", color: "bg-blue-100 text-blue-700",     icon: AlertCircle },
  resuelto:   { label: "Resuelto",   color: "bg-gray-100 text-gray-600",    icon: CheckCircle },
};
const AREA_LABELS = {
  jardin: "Jardín", pasillo: "Pasillo", alberca: "Alberca",
  estacionamiento: "Estacionamiento", seguridad: "Seguridad", otro: "Otro",
};
const AVISO_STYLE = {
  info: { bg: "#E6F4FA", color: "#0E6F8A", icon: Bell },
  mantenimiento: { bg: "#FFF8E1", color: "#8a6d00", icon: Wrench },
  urgente: { bg: "#FDE8E8", color: "#C0392B", icon: AlertCircle },
};

export default function ResidentDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const { data: resumen, isLoading: loadingResumen } = useQuery({
    queryKey: ["condo-resumen"],
    queryFn: async () => { const r = await base44.functions.invoke("getCondoResumen", {}); return r?.data ?? r; },
    enabled: !!user?.condo_id,
  });

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["condo-reports", user?.email],
    queryFn: () => base44.entities.CondoReport.filter({ reporter_email: user.email }, "-created_date", 30),
    enabled: !!user?.email,
  });

  const active = reports.filter(r => ["pendiente", "aprobado", "en_proceso"].includes(r.status));
  const resolved = reports.filter(r => r.status === "resuelto");
  const condo = resumen?.condo;
  const avisos = resumen?.avisos || [];
  const servicios = resumen?.servicios || [];

  return (
    <div className="min-h-screen bg-[#F4F6F8]">
      {/* Header */}
      <div className="px-5 pt-10 pb-6" style={{ backgroundColor: BID_NAVY }}>
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => navigate("/condo")} className="text-white/60 flex items-center gap-1 text-sm hover:text-white/80">
            <ArrowLeft className="w-4 h-4" /> Volver
          </button>
          <HomeButton variant="dark" />
        </div>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-white/10 rounded-xl flex items-center justify-center">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-white font-bold text-lg truncate">{condo?.name || "Mi Condominio"}</h1>
            <p className="text-white/60 text-sm truncate">{user?.full_name || "Residente"}{condo?.location ? ` · ${condo.location}` : ""}</p>
          </div>
        </div>
        {!user?.condo_id && (
          <div className="mt-4 bg-amber-500/20 border border-amber-500/30 rounded-xl px-4 py-3 flex items-center justify-between">
            <p className="text-amber-200 text-xs font-semibold">No estás vinculado a ningún condominio</p>
            <button onClick={() => navigate("/condo/landing")} className="text-xs bg-amber-500 text-white px-3 py-1.5 rounded-lg font-bold">Unirse</button>
          </div>
        )}
        {condo?.amenidades?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {condo.amenidades.map(a => (
              <span key={a} className="text-[11px] bg-white/10 text-white/80 px-2 py-0.5 rounded-full">{a}</span>
            ))}
          </div>
        )}
      </div>

      <div className="px-4 py-5 max-w-lg mx-auto">
        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <button onClick={() => navigate("/condo/report")}
            className="rounded-2xl p-5 flex flex-col items-center gap-2 text-white active:scale-95 transition-all"
            style={{ backgroundColor: BID_NAVY }}>
            <Camera className="w-7 h-7" style={{ color: BID_GOLD }} />
            <span className="text-sm font-bold">Reportar problema</span>
          </button>
          <button onClick={() => navigate("/BookService")}
            className="rounded-2xl p-5 flex flex-col items-center gap-2 active:scale-95 transition-all"
            style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
            <Wrench className="w-7 h-7" />
            <span className="text-sm font-bold">Servicio para mi unidad</span>
          </button>
        </div>

        {/* Aclaración común vs unidad */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-6 text-xs text-gray-500">
          <p><b style={{ color: BID_NAVY }}>Áreas comunes</b> (pasillos, jardín, alberca…): repórtalas arriba y las atiende el administrador del condominio.</p>
          <p className="mt-1.5"><b style={{ color: BID_NAVY }}>Tu unidad</b> (depto/casa): solicita un servicio particular a BID y queda ligado a ti.</p>
        </div>

        {/* Avisos del administrador */}
        {avisos.length > 0 && (
          <div className="mb-6">
            <p className="font-bold mb-2 flex items-center gap-2" style={{ color: BID_NAVY }}>
              <Megaphone className="w-4 h-4" /> Avisos del administrador
            </p>
            <div className="space-y-2">
              {avisos.map(a => {
                const st = AVISO_STYLE[a.type] || AVISO_STYLE.info;
                const Icon = st.icon;
                return (
                  <div key={a.id} className="rounded-2xl p-3 flex gap-3" style={{ backgroundColor: st.bg }}>
                    <Icon className="w-5 h-5 shrink-0 mt-0.5" style={{ color: st.color }} />
                    <div className="min-w-0">
                      <p className="font-bold text-sm" style={{ color: st.color }}>{a.title}</p>
                      <p className="text-xs text-gray-600 mt-0.5">{a.message}</p>
                      {a.author_name && <p className="text-[11px] text-gray-400 mt-1">— {a.author_name}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Servicios en curso del condominio */}
        <div className="mb-6">
          <p className="font-bold mb-2 flex items-center gap-2" style={{ color: BID_NAVY }}>
            <Wrench className="w-4 h-4" /> Servicios en el condominio
          </p>
          {loadingResumen ? (
            <div className="h-20 bg-white rounded-2xl animate-pulse" />
          ) : servicios.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-5 text-center text-gray-400 text-sm">
              No hay servicios programados o en curso en tu condominio.
            </div>
          ) : (
            <div className="space-y-2">
              {servicios.map(s => {
                const st = STATUS[s.status] || STATUS.en_proceso;
                return (
                  <div key={s.id} className="bg-white rounded-2xl border border-gray-100 p-3 flex gap-3 items-center">
                    {s.photo ? (
                      <img src={s.photo} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                        <Wrench className="w-6 h-6 text-gray-300" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate" style={{ color: BID_NAVY }}>{s.issue_title}</p>
                      <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        {AREA_LABELS[s.area] || s.area}{s.building ? ` · ${s.building}` : ""}{s.unit ? ` / ${s.unit}` : ""}
                      </div>
                      {s.scheduled_date && <p className="text-xs mt-0.5" style={{ color: BID_NAVY }}>Programado: {new Date(s.scheduled_date+"T00:00:00").toLocaleDateString("es-MX",{day:"numeric",month:"short"})}</p>}
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full font-semibold shrink-0 ${st.color}`}>{st.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Mis reportes */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="font-bold" style={{ color: BID_NAVY }}>Mis reportes</p>
            <div className="flex gap-3 text-xs text-gray-400">
              <span><b className="text-yellow-600">{active.length}</b> activos</span>
              <span><b className="text-green-600">{resolved.length}</b> resueltos</span>
            </div>
          </div>
          {isLoading ? (
            <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 bg-white rounded-2xl animate-pulse" />)}</div>
          ) : reports.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
              <Camera className="w-10 h-10 text-gray-200 mx-auto mb-3" />
              <p className="text-gray-500 text-sm font-medium">Aún no tienes reportes</p>
              <button onClick={() => navigate("/condo/report")} className="mt-4 text-white text-sm font-semibold px-5 py-2.5 rounded-xl" style={{ backgroundColor: BID_NAVY }}>
                Crear primer reporte
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {reports.map(report => {
                const s = STATUS[report.status] || STATUS.pendiente;
                const Icon = s.icon;
                const photo = (report.photos && report.photos[0]) || report.image_url;
                return (
                  <div key={report.id} className="bg-white rounded-2xl border border-gray-100 p-3 flex gap-3">
                    {photo ? (
                      <img src={photo} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                        <FileText className="w-6 h-6 text-gray-300" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <p className="font-semibold text-sm truncate" style={{ color: BID_NAVY }}>{report.issue_title || "Reporte"}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 shrink-0 ${s.color}`}>
                          <Icon className="w-3 h-3" />{s.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <MapPin className="w-3 h-3" />
                        {AREA_LABELS[report.area] || report.area}{report.building ? ` · ${report.building}` : ""}{report.unit ? ` / ${report.unit}` : ""}
                      </div>
                      {report.scheduled_date && <p className="text-xs mt-0.5" style={{ color: BID_NAVY }}>Programado: {new Date(report.scheduled_date+"T00:00:00").toLocaleDateString("es-MX",{day:"numeric",month:"short"})}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
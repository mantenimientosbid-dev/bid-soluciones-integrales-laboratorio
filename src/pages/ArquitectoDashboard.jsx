import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "@/components/AdminSidebar";
import { HardHat, Loader2, AlertTriangle, CalendarClock, Activity, ChevronRight, MapPin, ArrowLeft, PackageX, Users, ClipboardCheck, Mic } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import CotizacionVozModal from "@/components/cotizacion/CotizacionVozModal";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const STATUS_COLOR = {
  programado: "#1E6F92", en_tiempo: "#2E9E5B", riesgo: "#FFCC16",
  retraso_menor: "#F08C00", retraso_critico: "#E03131",
  espera_material: "#7048E8", finalizado: "#868E96",
};

function Card({ icon: Icon, label, value, color, children }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col" style={{ borderTop: `4px solid ${color}` }}>
      <div className="flex items-center gap-2 mb-1">
        <Icon className="w-5 h-5" style={{ color }} />
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</span>
      </div>
      <span className="text-3xl font-extrabold" style={{ color: BID_NAVY }}>{value}</span>
      {children}
    </div>
  );
}

export default function ArquitectoDashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [vozOpen, setVozOpen] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["arq-dashboard"],
    queryFn: async () => { const r = await base44.functions.invoke("getArquitectoDashboard", {}); return r?.data ?? r; },
  });

  const access = data?.access;
  const counts = data?.counts || { activos: 0, programados: 0, enRiesgo: 0 };
  const breakdown = data?.breakdown || {};
  const projects = data?.projects || [];

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 p-4 sm:p-6 overflow-auto">
        <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
          <div className="flex items-center gap-3">
            <HardHat className="w-7 h-7" style={{ color: BID_NAVY }} />
            <div>
              <h1 className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>Dashboard del responsable de obra</h1>
              <p className="text-sm text-gray-400">
                {access?.role === "arquitecto" ? "Arquitecto" : "Admin"}: {access?.name || ""}
              </p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 animate-spin text-gray-400" /></div>
        ) : data?.error ? (
          <div className="bg-white rounded-xl p-8 text-center text-red-500">{data.error}</div>
        ) : (
          <>
            {/* Resumen */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
              <Card icon={Activity} label="Proyectos activos" value={counts.activos} color="#1E6F92" />
              <Card icon={CalendarClock} label="Programados (a futuro)" value={counts.programados} color="#2E9E5B" />
              <Card icon={AlertTriangle} label="En riesgo" value={counts.enRiesgo} color="#E03131">
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {breakdown.material > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#7048E822", color: "#7048E8" }}><PackageX className="w-3 h-3 inline mr-0.5" />Retraso material {breakdown.material}</span>}
                  {breakdown.personal > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0313122", color: "#E03131" }}><Users className="w-3 h-3 inline mr-0.5" />Retraso personal {breakdown.personal}</span>}
                  {breakdown.faltaAsignar > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#F08C0022", color: "#F08C00" }}><ClipboardCheck className="w-3 h-3 inline mr-0.5" />Falta asignar {breakdown.faltaAsignar}</span>}
                  {breakdown.riesgo > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FFCC1622", color: "#946800" }}>Riesgo {breakdown.riesgo}</span>}
                  {breakdown.alertas > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#1E6F9222", color: "#1E6F92" }}>Alertas {breakdown.alertas}</span>}
                  {counts.enRiesgo === 0 && <span className="text-[11px] text-gray-400">Todo en tiempo</span>}
                </div>
              </Card>
            </div>

            {/* Lista de proyectos activos */}
            <h2 className="text-sm font-bold uppercase tracking-wide mb-3" style={{ color: BID_NAVY }}>Proyectos activos</h2>
            {projects.length === 0 ? (
              <div className="bg-white rounded-xl p-10 text-center text-gray-400">No hay proyectos activos.</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {projects.map(p => {
                  const bg = STATUS_COLOR[p.status] || "#868E96";
                  const pct = Math.min(100, Math.max(0, p.progress || 0));
                  return (
                    <button key={p.id} onClick={() => navigate(`/arquitecto/proyecto?id=${p.id}`)}
                      className="text-left bg-white rounded-xl border shadow-sm p-4 hover:shadow-md transition-all"
                      style={{ borderLeft: `4px solid ${p.enRiesgo ? "#E03131" : bg}` }}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold truncate" style={{ color: BID_NAVY }}>{p.title}</p>
                          <p className="text-xs text-gray-500 truncate">{p.client_name || "—"}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {p.enRiesgo && <AlertTriangle className="w-4 h-4 text-red-500" />}
                          <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: bg, color: p.status === "riesgo" ? BID_NAVY : "#fff" }}>{p.status}</span>
                          <ChevronRight className="w-4 h-4 text-gray-300" />
                        </div>
                      </div>
                      <div className="flex items-center gap-3 mt-2 text-xs text-gray-400 flex-wrap">
                        {p.city && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{p.city}</span>}
                        {p.start_date && <span>{formatearFecha(p.start_date)} → {formatearFecha(p.end_date)}</span>}
                        {!p.hasAssignments && <span className="text-amber-600 font-semibold">Sin bider asignado</span>}
                        {p.alertCount > 0 && <span className="text-red-500 font-semibold">{p.alertCount} alerta(s)</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-1.5"><div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: BID_NAVY }} /></div>
                        <span className="text-xs text-gray-500">{pct}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

      </main>
    </div>
  );
}
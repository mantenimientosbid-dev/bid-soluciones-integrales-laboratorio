import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle, CheckCircle, Clock, XCircle, Layers, FileText,
  Wrench, User, MapPin, Building2, Eye, ArrowLeft, DollarSign, Megaphone, Trash2, Calendar
} from "lucide-react";
import HomeButton from "../../components/HomeButton";

const STATUS = {
  pendiente:  { label: "Pendiente",  color: "bg-yellow-100 text-yellow-700" },
  aprobado:   { label: "Aprobado",   color: "bg-green-100 text-green-700" },
  rechazado:  { label: "Rechazado",  color: "bg-red-100 text-red-700" },
  en_proceso: { label: "En proceso", color: "bg-blue-100 text-blue-700" },
  resuelto:   { label: "Resuelto",   color: "bg-gray-100 text-gray-600" },
};

const PRIORITY = {
  baja:    "bg-gray-100 text-gray-600",
  media:   "bg-blue-100 text-blue-700",
  alta:    "bg-orange-100 text-orange-700",
  urgente: "bg-red-100 text-red-700",
};

const AREA_LABELS = {
  jardin: "Jardín", pasillo: "Pasillo", alberca: "Alberca",
  estacionamiento: "Estacionamiento", seguridad: "Seguridad", otro: "Otro",
};

export default function CondoAdminDashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState("feed");
  const [condo, setCondo] = useState(null);
  const [user, setUser] = useState(null);
  const [avisoForm, setAvisoForm] = useState({ title: "", message: "", type: "info" });
  const [scheduleFor, setScheduleFor] = useState(null); // report id being scheduled
  const [scheduleDate, setScheduleDate] = useState("");

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      if (u?.condo_id) {
        base44.entities.Condo.filter({ id: u.condo_id }).then(r => r[0] && setCondo(r[0])).catch(() => {});
      }
    }).catch(() => {});
  }, []);

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ["condo-admin-reports"],
    queryFn: () => base44.entities.CondoReport.list("-created_date", 100),
  });

  const { data: avisos = [], refetch: refetchAvisos } = useQuery({
    queryKey: ["condo-avisos", condo?.id],
    queryFn: () => base44.entities.CondoAviso.filter({ condo_id: condo.id }, "-created_date", 50),
    enabled: !!condo?.id,
  });

  const updateReport = useMutation({
    mutationFn: ({ id, data }) => base44.entities.CondoReport.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["condo-admin-reports"] }); qc.invalidateQueries({ queryKey: ["condo-resumen"] }); },
  });

  const saveAviso = useMutation({
    mutationFn: (data) => base44.entities.CondoAviso.create(data),
    onSuccess: () => { setAvisoForm({ title: "", message: "", type: "info" }); refetchAvisos(); qc.invalidateQueries({ queryKey: ["condo-resumen"] }); },
  });

  const deleteAviso = useMutation({
    mutationFn: (id) => base44.entities.CondoAviso.delete(id),
    onSuccess: () => { refetchAvisos(); qc.invalidateQueries({ queryKey: ["condo-resumen"] }); },
  });

  const doSchedule = (id) => {
    if (!scheduleDate) return;
    updateReport.mutate({ id, data: { status: "en_proceso", scheduled_date: scheduleDate } });
    setScheduleFor(null); setScheduleDate("");
  };

  const total    = reports.length;
  const urgent   = reports.filter(r => r.priority === "urgente").length;
  const pending  = reports.filter(r => r.status === "pendiente").length;
  const resolved = reports.filter(r => r.status === "resuelto").length;

  // Grouping engine: group by ai_category
  const groups = reports.reduce((acc, r) => {
    if (!r.ai_category || r.status === "resuelto") return acc;
    if (!acc[r.ai_category]) acc[r.ai_category] = [];
    acc[r.ai_category].push(r);
    return acc;
  }, {});

  const tabs = [
    { id: "feed",    label: "Reportes",   icon: FileText },
    { id: "avisos",  label: "Avisos",      icon: Megaphone },
    { id: "groups",  label: "Grupos",     icon: Layers },
    { id: "quote",   label: "Cotización", icon: DollarSign },
    { id: "history", label: "Historial",  icon: Clock },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header */}
      <div className="bg-[#0F2554] px-5 pt-10 pb-5">
        <div className="flex items-center justify-between mb-4">
          <button onClick={() => navigate("/condo")} className="text-white/60 flex items-center gap-1 text-sm hover:text-white/80">
            <ArrowLeft className="w-4 h-4" /> Volver
          </button>
          <HomeButton variant="dark" />
        </div>
        <div className="flex items-center gap-3 mb-3">
        <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
          <Building2 className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-white font-bold text-xl truncate">{condo?.name || "Panel de Administración"}</h1>
          <p className="text-white/60 text-sm">{condo?.location || "Condominio BID"}</p>
        </div>
        </div>
        {condo?.condo_code && (
        <div className="bg-white/10 rounded-xl px-4 py-2.5 mb-4 flex items-center justify-between">
          <div>
            <p className="text-white/50 text-xs">Código para residentes</p>
            <p className="text-white font-black font-mono tracking-widest text-lg">{condo.condo_code}</p>
          </div>
          <div className="text-right">
            {condo.total_units && <p className="text-white/70 text-xs">{condo.total_units} propiedades</p>}
            <button onClick={() => navigate("/condo/landing")} className="text-xs text-amber-300 font-semibold hover:underline">Editar</button>
          </div>
        </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: "Total",    value: total,    color: "text-white" },
            { label: "Urgentes", value: urgent,   color: "text-red-300" },
            { label: "Pend.",    value: pending,  color: "text-yellow-300" },
            { label: "Resuelt.", value: resolved, color: "text-green-300" },
          ].map(item => (
            <div key={item.label} className="bg-white/10 rounded-xl p-3 text-center">
              <div className={`text-xl font-extrabold ${item.color}`}>{item.value}</div>
              <div className="text-white/50 text-xs">{item.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex bg-white border-b border-gray-100 overflow-x-auto">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3.5 text-sm font-semibold whitespace-nowrap transition-all border-b-2 ${
                activeTab === tab.id
                  ? "border-[#1E3A8A] text-[#1E3A8A]"
                  : "border-transparent text-gray-400"
              }`}
            >
              <Icon className="w-4 h-4" />{tab.label}
            </button>
          );
        })}
      </div>

      <div className="px-4 py-5 max-w-lg mx-auto">
        {/* FEED */}
        {activeTab === "feed" && (
          <div className="space-y-3">
            {isLoading ? (
              Array(3).fill(0).map((_, i) => <div key={i} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />)
            ) : reports.filter(r => r.status !== "resuelto").length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <CheckCircle className="w-10 h-10 mx-auto mb-3 text-green-300" />
                <p className="font-medium">Todo en orden</p>
              </div>
            ) : (
              reports.filter(r => r.status !== "resuelto").map(report => {
                const s = STATUS[report.status] || STATUS.pendiente;
                const p = PRIORITY[report.priority] || PRIORITY.media;
                return (
                  <div key={report.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                    <div className="flex gap-3 mb-3">
                      {report.image_url && (
                        <img src={report.image_url} alt="" className="w-16 h-16 rounded-xl object-cover shrink-0" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <p className="font-semibold text-[#0F2554] text-sm leading-snug">{report.issue_title || "Problema reportado"}</p>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-bold shrink-0 ${p}`}>{report.priority}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-1">
                          <MapPin className="w-3 h-3" />{AREA_LABELS[report.area] || report.area}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-400">
                          <User className="w-3 h-3" />{report.reporter_name || report.reporter_email}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${s.color}`}>{s.label}</span>
                      <div className="ml-auto flex gap-2">
                        {report.status === "pendiente" && (
                          <>
                            <button
                              onClick={() => updateReport.mutate({ id: report.id, data: { status: "aprobado" } })}
                              className="h-8 px-3 bg-green-50 text-green-700 text-xs font-bold rounded-lg flex items-center gap-1 hover:bg-green-100"
                            >
                              <CheckCircle className="w-3 h-3" /> Aprobar
                            </button>
                            <button
                              onClick={() => updateReport.mutate({ id: report.id, data: { status: "rechazado" } })}
                              className="h-8 px-3 bg-red-50 text-red-600 text-xs font-bold rounded-lg flex items-center gap-1 hover:bg-red-100"
                            >
                              <XCircle className="w-3 h-3" /> Rechazar
                            </button>
                          </>
                        )}
                        {report.status === "aprobado" && (
                          <button
                            onClick={() => updateReport.mutate({ id: report.id, data: { status: "resuelto" } })}
                            className="h-8 px-3 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg flex items-center gap-1 hover:bg-blue-100"
                          >
                            <Wrench className="w-3 h-3" /> Resolver
                          </button>
                        )}
                        {report.status === "aprobado" && (
                          <button
                            onClick={() => { setScheduleFor(scheduleFor === report.id ? null : report.id); setScheduleDate(report.scheduled_date || ""); }}
                            className="h-8 px-3 bg-amber-50 text-amber-700 text-xs font-bold rounded-lg flex items-center gap-1 hover:bg-amber-100"
                          >
                            <Calendar className="w-3 h-3" /> Programar
                          </button>
                        )}
                        {report.status === "en_proceso" && report.scheduled_date && (
                          <span className="text-xs text-blue-700 font-semibold flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {new Date(report.scheduled_date+"T00:00:00").toLocaleDateString("es-MX",{day:"numeric",month:"short"})}
                          </span>
                        )}
                      </div>
                    </div>
                    {scheduleFor === report.id && (
                      <div className="mt-3 flex items-center gap-2 bg-amber-50 rounded-xl p-2">
                        <Calendar className="w-4 h-4 text-amber-600" />
                        <input type="date" value={scheduleDate} onChange={e => setScheduleDate(e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm outline-none" />
                        <button onClick={() => doSchedule(report.id)} disabled={!scheduleDate} className="ml-auto h-8 px-3 bg-[#0F2554] text-white text-xs font-bold rounded-lg disabled:opacity-50">Confirmar</button>
                        <button onClick={() => setScheduleFor(null)} className="h-8 px-2 text-gray-500 text-xs font-bold">Cancelar</button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* AVISOS */}
        {activeTab === "avisos" && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-100 p-4">
              <p className="font-bold text-sm mb-3" style={{ color: "#0F2554" }}>Publicar aviso para los residentes</p>
              <input value={avisoForm.title} onChange={e => setAvisoForm({ ...avisoForm, title: e.target.value })} placeholder="Título (ej: Mantenimiento de alberca)" className="w-full h-11 border border-gray-200 rounded-xl px-3 text-sm mb-2 outline-none focus:border-[#1E3A8A]" />
              <textarea value={avisoForm.message} onChange={e => setAvisoForm({ ...avisoForm, message: e.target.value })} placeholder="Mensaje para los residentes..." rows={3} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm mb-2 outline-none focus:border-[#1E3A8A] resize-none" />
              <div className="flex items-center gap-2 mb-3">
                {["info", "mantenimiento", "urgente"].map(t => (
                  <button key={t} onClick={() => setAvisoForm({ ...avisoForm, type: t })} className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${avisoForm.type === t ? "bg-[#0F2554] text-white" : "bg-gray-100 text-gray-500"}`}>{t}</button>
                ))}
              </div>
              <button
                onClick={() => saveAviso.mutate({ condo_id: condo?.id, condo_code: condo?.condo_code, title: avisoForm.title, message: avisoForm.message, type: avisoForm.type, author_name: user?.full_name || "" })}
                disabled={!avisoForm.title || !avisoForm.message || saveAviso.isPending}
                className="w-full h-11 bg-[#0F2554] text-white rounded-xl font-bold text-sm disabled:opacity-50">
                {saveAviso.isPending ? "Publicando..." : "Publicar aviso"}
              </button>
            </div>
            <div className="space-y-2">
              {avisos.length === 0 ? (
                <div className="text-center py-10 text-gray-400"><Megaphone className="w-10 h-10 mx-auto mb-3 text-gray-200" /><p className="font-medium">Sin avisos publicados</p></div>
              ) : avisos.map(a => (
                <div key={a.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex gap-3">
                  <Megaphone className="w-5 h-5 text-[#1E3A8A] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm text-[#0F2554]">{a.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{a.message}</p>
                    <span className="text-[11px] text-gray-400 capitalize">{a.type}</span>
                  </div>
                  <button onClick={() => deleteAviso.mutate(a.id)} className="text-red-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GROUPS */}
        {activeTab === "groups" && (
          <div className="space-y-3">
            <p className="text-xs text-gray-400 mb-4">Problemas agrupados por tipo para optimizar el servicio</p>
            {Object.entries(groups).length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <Layers className="w-10 h-10 mx-auto mb-3 text-gray-200" />
                <p className="font-medium">Sin grupos disponibles</p>
              </div>
            ) : (
              Object.entries(groups).map(([category, items]) => {
                const avgMin = items.reduce((s, r) => s + (r.estimated_price_min || 0), 0) / items.length;
                const avgMax = items.reduce((s, r) => s + (r.estimated_price_max || 0), 0) / items.length;
                return (
                  <div key={category} className="bg-white rounded-2xl border border-gray-100 p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 bg-[#1E3A8A]/10 rounded-xl flex items-center justify-center">
                        <Layers className="w-5 h-5 text-[#1E3A8A]" />
                      </div>
                      <div>
                        <p className="font-bold text-[#0F2554] capitalize">{category}</p>
                        <p className="text-xs text-gray-400">{items.length} problema{items.length > 1 ? "s" : ""} agrupado{items.length > 1 ? "s" : ""}</p>
                      </div>
                    </div>
                    <div className="bg-blue-50 rounded-xl p-3 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-blue-600 font-semibold">Servicio sugerido</p>
                        <p className="text-sm font-bold text-[#0F2554]">{items[0]?.service_name || "Mantenimiento general"}</p>
                      </div>
                      {avgMin > 0 && (
                        <div className="text-right">
                          <p className="text-xs text-gray-400">Estimado</p>
                          <p className="font-bold text-[#1E3A8A]">${Math.round(avgMin * items.length).toLocaleString()}</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* QUOTE */}
        {activeTab === "quote" && (
          <div>
            <p className="text-xs text-gray-400 mb-4">Cotización basada en reportes aprobados</p>
            {Object.entries(groups).length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <FileText className="w-10 h-10 mx-auto mb-3 text-gray-200" />
                <p>Sin servicios para cotizar</p>
              </div>
            ) : (
              <div>
                <div className="space-y-3 mb-5">
                  {Object.entries(groups).map(([category, items]) => {
                    const total = items.reduce((s, r) => s + (r.estimated_price_min || 0), 0);
                    return (
                      <div key={category} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <Wrench className="w-5 h-5 text-[#1E3A8A]" />
                          <div>
                            <p className="font-semibold text-sm text-[#0F2554] capitalize">{category}</p>
                            <p className="text-xs text-gray-400">{items.length} problema{items.length > 1 ? "s" : ""}</p>
                          </div>
                        </div>
                        <p className="font-bold text-[#1E3A8A]">${total.toLocaleString()}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="bg-[#1E3A8A] rounded-2xl p-5 text-white mb-4">
                  <div className="flex justify-between items-center mb-4">
                    <p className="font-semibold">Total estimado</p>
                    <p className="text-2xl font-extrabold">
                      ${Object.values(groups).reduce((s, items) =>
                        s + items.reduce((ss, r) => ss + (r.estimated_price_min || 0), 0), 0
                      ).toLocaleString()}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button className="bg-white text-[#1E3A8A] font-bold py-3 rounded-xl text-sm">Servicio inmediato</button>
                    <button className="bg-[#F59E0B] text-[#1E2A5A] font-bold py-3 rounded-xl text-sm">Plan mensual</button>
                  </div>
                </div>
                <button className="w-full bg-[#F59E0B] text-[#1E2A5A] font-bold py-4 rounded-2xl text-base flex items-center justify-center gap-2">
                  <Wrench className="w-5 h-5" /> Solicitar servicio BID
                </button>
              </div>
            )}
          </div>
        )}

        {/* HISTORY */}
        {activeTab === "history" && (
          <div className="space-y-3">
            {reports.filter(r => r.status === "resuelto").length === 0 ? (
              <div className="text-center py-12 text-gray-400">
                <Clock className="w-10 h-10 mx-auto mb-3 text-gray-200" />
                <p className="font-medium">Sin historial aún</p>
              </div>
            ) : (
              reports.filter(r => r.status === "resuelto").map(report => (
                <div key={report.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex gap-3">
                  {report.image_url && (
                    <img src={report.image_url} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                  )}
                  <div>
                    <p className="font-semibold text-sm text-[#0F2554]">{report.issue_title || "Reporte resuelto"}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{AREA_LABELS[report.area] || report.area}</p>
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold mt-1 inline-block">Resuelto</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
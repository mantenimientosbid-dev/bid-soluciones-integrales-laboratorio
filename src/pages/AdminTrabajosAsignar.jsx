import React, { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck, MapPin, Calendar, Loader2, ChevronDown, MessageCircle, Save, BellRing, UserPlus, AlertTriangle } from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";
import AsignarBiderModal from "../components/obra/AsignarBiderModal";
import AssignmentAckStatus from "../components/AssignmentAckStatus";
import moment from "moment";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

export default function AdminTrabajosAsignar() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [assignFor, setAssignFor] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [arqEmail, setArqEmail] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["trabajos-por-asignar"],
    queryFn: async () => {
      const r = await base44.functions.invoke("getTrabajosPorAsignar", {});
      return r?.data ?? r;
    },
  });

  const access = data?.access;
  const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
  const pending_ack = Array.isArray(data?.pending_ack) ? data.pending_ack : [];
  const technicians = Array.isArray(data?.technicians) ? data.technicians : [];
  const historyByOrder = data?.historyByOrder || {};
  const pendingStages = Array.isArray(data?.pending_stages) ? data.pending_stages : [];

  // Configuración del arquitecto (email) desde OpSettings.
  const { data: settings } = useQuery({
    queryKey: ["op-settings-arq"],
    queryFn: () => base44.entities.OpSettings.list().catch(() => []),
  });
  useEffect(() => {
    const s = (settings || [])[0];
    if (s) setArqEmail(s.notify_arquitecto_email || "");
  }, [settings]);

  const saveArq = async () => {
    try {
      const list = await base44.entities.OpSettings.list().catch(() => []);
      const s = list[0];
      if (s) await base44.entities.OpSettings.update(s.id, { notify_arquitecto_email: arqEmail.trim() });
      else await base44.entities.OpSettings.create({ role: "admin", notify_arquitecto_email: arqEmail.trim() });
      qc.invalidateQueries({ queryKey: ["op-settings-arq"] });
      qc.invalidateQueries({ queryKey: ["obra-access"] });
      toast({ title: "Arquitecto guardado", description: arqEmail.trim() ? `Avisos a ${arqEmail.trim()}` : "Cae al admin." });
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    }
  };

  const waLink = (job) => {
    const msg = `Trabajo ${job.folio || ""} por asignar bider — cliente ${job.client_name}, servicio ${job.service || ""}, ${job.service_address || ""}`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-6 pt-7 pb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ClipboardCheck className="w-6 h-6" style={{ color: BID_NAVY }} />
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900">Trabajos por asignar</h1>
              <p className="text-sm text-gray-400">
                Confirmados (cotización aceptada+firmada) sin bider · {access?.role === "arquitecto" ? "Arquitecto" : "Admin"}: {access?.name || ""}
              </p>
            </div>
            {jobs.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
                {jobs.length} pendiente{jobs.length > 1 ? "s" : ""}
              </span>
            )}
          </div>

          {/* Configuración del arquitecto por email */}
          <div className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 border border-gray-200" style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
            <input
              type="email"
              value={arqEmail}
              onChange={e => setArqEmail(e.target.value)}
              placeholder="email arquitecto/responsable"
              className="text-sm w-56 outline-none"
            />
            <button onClick={saveArq} className="flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-lg text-white" style={{ backgroundColor: BID_NAVY }}>
              <Save className="w-3.5 h-3.5" /> Guardar
            </button>
          </div>
        </div>

        <div className="px-6 pb-8 space-y-3">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="bg-white rounded-xl p-10 text-center text-gray-400" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
              <ClipboardCheck className="w-8 h-8 mx-auto mb-2 text-gray-300" />
              No hay trabajos pendientes por asignar. Todo al día.
            </div>
          ) : (
            jobs.map(job => {
              const hist = historyByOrder[job.order_id] || [];
              const open = expanded === job.order_id;
              return (
                <div key={job.order_id} className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
                  <div className="p-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-4">
                    {/* Información primero (cliente, servicio, dirección, fecha, hora) */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-gray-900">{job.client_name}</p>
                        {job.folio && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{job.folio}</span>}
                        <span className="text-xs px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: BID_NAVY }}>{job.service || "Servicio"}</span>
                      </div>
                      <div className="text-sm text-gray-500 mt-1.5 flex flex-col md:flex-row md:items-center gap-1 md:gap-4">
                        <span className="flex items-center gap-1.5 min-w-0"><MapPin className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{job.service_address || "Sin dirección"}</span></span>
                        <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 shrink-0" /> {job.service_date || "Sin fecha"} {job.service_time || ""}</span>
                      </div>
                    </div>

                    {/* Botones de acción después, compactos en móvil (44px alto, sin ocupar media tarjeta) */}
                    <div className="flex items-center gap-2">
                      <a
                        href={waLink(job)}
                        target="_blank"
                        rel="noreferrer"
                        title="Compartir por WhatsApp (no hay envío automático: elige destinatario)"
                        className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs md:text-sm font-semibold border border-green-600 text-green-700 hover:bg-green-50 min-h-[44px]"
                      >
                        <MessageCircle className="w-4 h-4" /> WhatsApp
                      </a>
                      <button
                        onClick={() => setAssignFor(job)}
                        className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3 md:px-4 py-2 rounded-lg text-xs md:text-sm font-bold text-white min-h-[44px]"
                        style={{ backgroundColor: BID_NAVY }}
                      >
                        <ClipboardCheck className="w-4 h-4" /> Asignar bider
                      </button>
                    </div>
                  </div>

                  {/* Historial de la orden */}
                  {hist.length > 0 && (
                    <div className="border-t border-gray-100">
                      <button
                        onClick={() => setExpanded(open ? null : job.order_id)}
                        className="w-full px-4 py-2 text-left text-xs font-semibold text-gray-500 hover:bg-gray-50 flex items-center gap-2"
                      >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                        Historial ({hist.length})
                      </button>
                      {open && (
                        <div className="px-4 pb-3 space-y-2">
                          {hist.map(h => (
                            <div key={h.id} className="flex items-start gap-3 text-sm">
                              <img src={h.signature_url} alt="firma" className="w-24 h-10 object-contain border border-gray-200 rounded bg-white" />
                              <div className="min-w-0">
                                <p className="text-gray-800">
                                  <span className="font-semibold">{h.assigned_by_name}</span>
                                  <span className="text-xs ml-1 px-1.5 py-0.5 rounded" style={{ backgroundColor: h.assigned_by_role === "arquitecto" ? "#FFF3D0" : "#E0E7FF", color: BID_NAVY }}>
                                    {h.assigned_by_role}
                                  </span>
                                  {" "}{h.action === "reasignar" ? "reasignó a" : "asignó a"} <span className="font-semibold">{h.technician_name}</span>
                                </p>
                                <p className="text-xs text-gray-400">{moment(h.date).format("DD MMM YYYY HH:mm")}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Etapas sin asignar (del cronograma firmado) */}
        {pendingStages.length > 0 && (
          <div className="px-6 pb-8 space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <Calendar className="w-5 h-5" style={{ color: BID_NAVY }} />
              <h2 className="text-lg font-extrabold text-gray-900">Etapas sin asignar</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
                {pendingStages.length}
              </span>
            </div>
            <p className="text-sm text-gray-400 -mt-1">Etapas del cronograma que aún no tienen bider asignado, ordenadas por fecha.</p>
            {pendingStages.map(ps => (
              <div key={ps.stage_id} className="bg-white rounded-xl p-4 flex flex-wrap items-center gap-3" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-gray-900">{ps.stage_name}</p>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{ps.project_title || ps.client_name}</span>
                    {ps.is_overdue && (
                      <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: "#FDE8E8", color: "#E03131" }}>
                        <AlertTriangle className="w-3 h-3" /> Vencida
                      </span>
                    )}
                    {ps.is_today && !ps.is_overdue && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-bold" style={{ backgroundColor: "#FFF6D6", color: "#C98A00" }}>Hoy</span>
                    )}
                  </div>
                  <div className="text-sm text-gray-500 mt-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> {ps.start_date} → {ps.end_date}
                  </div>
                </div>
                <button onClick={() => navigate(`/arquitecto/proyecto?id=${ps.project_id}`)}
                  className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-bold text-white"
                  style={{ backgroundColor: BID_NAVY }}>
                  <UserPlus className="w-4 h-4" /> Asignar
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Esperando confirmación del bider (acuse pendiente) */}
        {pending_ack.length > 0 && (
          <div className="px-6 pb-8 space-y-3">
            <div className="flex items-center gap-2 mb-1">
              <BellRing className="w-5 h-5" style={{ color: BID_NAVY }} />
              <h2 className="text-lg font-extrabold text-gray-900">Esperando confirmación del bider</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
                {pending_ack.length}
              </span>
            </div>
            <p className="text-sm text-gray-400 -mt-1">Trabajos asignados donde el bider aún no ha confirmado el acuse de recibo.</p>
            {pending_ack.map(job => (
              <div key={job.order_id} className="bg-white rounded-xl p-4 space-y-3" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-gray-900">{job.client_name}</p>
                  {job.folio && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{job.folio}</span>}
                  <span className="text-xs px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: BID_NAVY }}>{job.service || "Servicio"}</span>
                  <span className="text-xs font-semibold text-gray-500 flex items-center gap-1 ml-auto">
                    <ClipboardCheck className="w-3.5 h-3.5" /> {job.technician_name || "—"}
                  </span>
                </div>
                <div className="text-sm text-gray-500 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> {job.service_date || "Sin fecha"} {job.service_time || ""}
                </div>
                <AssignmentAckStatus order={job} compact />
              </div>
            ))}
          </div>
        )}
      </div>

      {assignFor && (
        <AsignarBiderModal
          job={assignFor}
          technicians={technicians}
          onClose={() => setAssignFor(null)}
          onDone={() => {
            setAssignFor(null);
            qc.invalidateQueries({ queryKey: ["trabajos-por-asignar"] });
            qc.invalidateQueries({ queryKey: ["trabajos-por-asignar-count"] });
          }}
        />
      )}
    </div>
  );
}
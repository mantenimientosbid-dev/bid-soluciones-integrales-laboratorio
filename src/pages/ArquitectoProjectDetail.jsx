import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "@/components/AdminSidebar";
import { Loader2, ArrowLeft, MapPin, Calendar, Sparkles, Truck } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import ArqProjectEtapas from "@/components/arquitecto/ArqProjectEtapas";
import ArqProjectBiders from "@/components/arquitecto/ArqProjectBiders";
import ArqProjectMateriales from "@/components/arquitecto/ArqProjectMateriales";
import BidaiModal from "@/components/arquitecto/BidaiModal";
import BidaiReportesList from "@/components/arquitecto/BidaiReportesList";
import BidaiKnowledgeList from "@/components/aprendizaje/BidaiKnowledgeList";
import TrabajoActualTab from "@/components/arquitecto/TrabajoActualTab";
import ReportesVisitaList from "@/components/arquitecto/ReportesVisitaList";
import TabDocumentos from "@/components/ops/TabDocumentos";
import AvisoAnalisisBidai from "@/components/ops/AvisoAnalisisBidai";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const STATUS_COLOR = {
  programado: "#1E6F92", en_tiempo: "#2E9E5B", riesgo: "#FFCC16",
  retraso_menor: "#F08C00", retraso_critico: "#E03131",
  espera_material: "#7048E8", finalizado: "#868E96",
};
const TABS = [
  { key: "trabajo", label: "Trabajo actual" },
  { key: "etapas", label: "Etapas" },
  { key: "biders", label: "Biders" },
  { key: "materiales", label: "Materiales" },
  { key: "documentos", label: "Documentos" },
];

export default function ArquitectoProjectDetail() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("id");
  const [tab, setTab] = useState("etapas");
  const [bidaiOpen, setBidaiOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["arq-project", projectId],
    queryFn: async () => { const r = await base44.functions.invoke("getArquitectoProjectDetail", { project_id: projectId }); return r?.data ?? r; },
    enabled: !!projectId,
  });

  function refresh() { qc.invalidateQueries({ queryKey: ["arq-project", projectId] }); }

  if (!projectId) return <div className="p-10 text-gray-400">No se especificó un proyecto.</div>;
  if (isLoading) return (
    <div className="flex min-h-screen justify-center items-center" style={{ backgroundColor: "#F4F6F8" }}>
      <Loader2 className="w-7 h-7 animate-spin text-gray-400" />
    </div>
  );
  if (data?.error) return (
    <div className="flex min-h-screen justify-center items-center" style={{ backgroundColor: "#F4F6F8" }}>
      <div className="text-red-500">{data.error}</div>
    </div>
  );

  const project = data?.project;
  const stages = data?.stages || [];
  const assignments = data?.assignments || [];
  const materials = data?.materials || [];
  const technicians = data?.technicians || [];
  const historial = data?.historial || [];
  const notas = data?.notas || [];
  const bg = STATUS_COLOR[project?.status] || "#868E96";
  const pct = Math.min(100, Math.max(0, project?.progress || 0));

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-5 pb-3 bg-white border-b border-gray-100">
          <button onClick={() => navigate("/arquitecto")} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-2">
            <ArrowLeft className="w-4 h-4" /> Volver al dashboard
          </button>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold" style={{ color: BID_NAVY }}>{project?.title}</h1>
                <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: bg, color: project?.status === "riesgo" ? BID_NAVY : "#fff" }}>{project?.status}</span>
              </div>
              <div className="flex items-center gap-3 mt-1 text-sm text-gray-500 flex-wrap">
                <span>{project?.client_name || "—"}</span>
                {project?.city && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{project.city}</span>}
                {project?.start_date && <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{formatearFecha(project.start_date)} → {formatearFecha(project.end_date)}</span>}
              </div>
              {project?.status_reason && <p className="text-xs text-amber-600 mt-1">{project.status_reason}</p>}
            </div>
            <div className="w-full sm:w-56">
              <button onClick={() => setBidaiOpen(true)} className="w-full mb-2 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl font-bold text-sm"
                style={{ backgroundColor: BID_GOLD, color: BID_NAVY, minHeight: 44 }}>
                <Sparkles className="w-4 h-4" /> BIDAI
              </button>
              <button onClick={() => navigate(`/cotizacion-proveedores?project_id=${projectId}`)} className="w-full mb-2 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl font-bold text-sm"
                style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 44 }}>
                <Truck className="w-4 h-4" /> Cotizar con proveedores
              </button>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-gray-200 rounded-full h-2"><div className="h-2 rounded-full" style={{ width: `${pct}%`, backgroundColor: BID_NAVY }} /></div>
                <span className="text-sm font-bold" style={{ color: BID_NAVY }}>{pct}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-4">
          <div className="flex border-b border-gray-200 mb-4">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className="px-5 py-2.5 text-sm font-semibold transition-colors border-b-2"
                style={{ borderColor: tab === t.key ? BID_GOLD : "transparent", color: tab === t.key ? BID_NAVY : "#6B7280" }}>
                {t.label}
              </button>
            ))}
          </div>

          {tab === "trabajo" && <TrabajoActualTab projectId={projectId} project={project} technicians={technicians} onRefresh={refresh} />}
          {data?.unapplied_analysis && (
            <div className="mb-4">
              <AvisoAnalisisBidai projectId={projectId} summary={data.unapplied_analysis} onApplied={refresh} />
            </div>
          )}
          {tab === "etapas" && <ArqProjectEtapas projectId={projectId} stages={stages} assignments={assignments} technicians={technicians} notas={notas} onRefresh={refresh}
            work={{ project_id: projectId, work_label: project?.title || project?.client_name || "Proyecto", service_type: project?.service_type || "", address: project?.address || "", city: project?.city || "" }} />}
          {tab === "biders" && <ArqProjectBiders project={project} assignments={assignments} technicians={technicians} historial={historial} notas={notas} onRefresh={refresh} />}
          {tab === "materiales" && <ArqProjectMateriales projectId={projectId} materials={materials} notas={notas} onRefresh={refresh} />}
          {tab === "documentos" && <TabDocumentos projectId={projectId} project={project} />}
        </div>

        {tab !== "trabajo" && <ReportesVisitaList projectId={projectId} />}
        <BidaiReportesList projectId={projectId} />
        <BidaiKnowledgeList projectId={projectId} />
        <BidaiModal open={bidaiOpen} onClose={() => setBidaiOpen(false)}
          work={{ project_id: projectId, work_label: project?.title || project?.client_name || "Proyecto", client_name: project?.client_name || "", client_email: project?.client_email || "", client_phone: project?.client_phone || "", service_type: project?.service_type || "", address: project?.address || "" }}
          technicians={technicians} onDone={refresh} />
      </main>
    </div>
  );
}
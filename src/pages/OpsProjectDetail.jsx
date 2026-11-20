import React, { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import ProjectHeader from "@/components/ops/ProjectHeader";
import TabEtapas from "@/components/ops/TabEtapas";
import TabBiders from "@/components/ops/TabBiders";
import TabMateriales from "@/components/ops/TabMateriales";
import TabCostos from "@/components/ops/TabCostos";
import ServiceExpediente from "@/components/workproof/ServiceExpediente";
import OpsBitacora from "@/components/ops/OpsBitacora";
import ReportesVisitaList from "@/components/arquitecto/ReportesVisitaList";
import TabDocumentos from "@/components/ops/TabDocumentos";
import AvisoAnalisisBidai from "@/components/ops/AvisoAnalisisBidai";
import { Truck, Sparkles } from "lucide-react";

const TABS = ["Etapas", "Personal", "Materiales", "Costos", "Documentos", "Expediente", "Bitácora"];

export default function OpsProjectDetail() {
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("id");
  const [tab, setTab] = useState("Etapas");
  const queryClient = useQueryClient();

  const { data: project, isLoading } = useQuery({
    queryKey: ["OpProject", projectId],
    queryFn: () => base44.entities.OpProject.filter({ id: projectId }).then(r => r[0]),
    enabled: !!projectId,
  });

  // Resolver proyecto canonical (detecta duplicados y redirige) + aviso de análisis
  const { data: obraState } = useQuery({
    queryKey: ["obra-resolver", projectId],
    queryFn: async () => { const r = await base44.functions.invoke("resolverProyectoObra", { project_id: projectId }); return r?.data ?? r; },
    enabled: !!projectId,
  });

  useEffect(() => {
    if (obraState?.redirected && obraState?.canonical_project_id && obraState.canonical_project_id !== projectId) {
      navigate(`/OpsProjectDetail?id=${obraState.canonical_project_id}`, { replace: true });
    }
    // eslint-disable-next-line
  }, [obraState?.canonical_project_id, obraState?.redirected]);

  const { data: stages = [] } = useQuery({
    queryKey: ["OpStage", projectId],
    queryFn: () => base44.entities.OpStage.filter({ project_id: projectId }),
    enabled: !!projectId,
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ["OpAssignment", projectId],
    queryFn: () => base44.entities.OpAssignment.filter({ project_id: projectId }),
    enabled: !!projectId,
  });

  const { data: materials = [] } = useQuery({
    queryKey: ["OpMaterial", projectId],
    queryFn: () => base44.entities.OpMaterial.filter({ project_id: projectId }),
    enabled: !!projectId,
  });

  function invalidate() {
    queryClient.invalidateQueries(["OpProject", projectId]);
    queryClient.invalidateQueries(["OpStage", projectId]);
    queryClient.invalidateQueries(["OpAssignment", projectId]);
    queryClient.invalidateQueries(["OpMaterial", projectId]);
  }

  if (!projectId) return <div className="p-10 text-gray-400">No se especificó un proyecto.</div>;
  if (isLoading) return <div className="p-10 text-gray-400">Cargando...</div>;
  if (!project) return <div className="p-10 text-gray-400">Proyecto no encontrado.</div>;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto">
        <ProjectHeader project={project} onUpdate={invalidate} />
        <div className="px-6 pt-3 flex flex-wrap gap-2">
          <button onClick={() => navigate(`/cotizacion-proveedores?project_id=${projectId}`)} className="flex items-center gap-2 px-3 py-2 rounded-xl font-bold text-sm" style={{ backgroundColor: "#013144", color: "#FFCC16", minHeight: 40 }}>
            <Truck className="w-4 h-4" /> Cotizar materiales con proveedores
          </button>
          <button onClick={() => navigate(`/visual-studio?project_id=${projectId}`)} className="flex items-center gap-2 px-3 py-2 rounded-xl font-bold text-sm bg-white border border-gray-200" style={{ color: "#013144", minHeight: 40 }}>
            <Sparkles className="w-4 h-4" /> Visual Studio AI
          </button>
        </div>

        {obraState?.has_unapplied_analysis && (
          <div className="px-6 mb-4">
            <AvisoAnalisisBidai
              projectId={projectId}
              summary={obraState.analysis_summary}
              onApplied={invalidate}
              onRedirect={(canonicalId) => navigate(`/OpsProjectDetail?id=${canonicalId}`, { replace: true })}
            />
          </div>
        )}

        {/* Tabs */}
        <div className="px-6">
          <div className="flex border-b border-gray-200 mb-6">
            {TABS.map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="px-5 py-3 text-sm font-semibold transition-colors border-b-2"
                style={{
                  borderColor: tab === t ? "#FFCC16" : "transparent",
                  color: tab === t ? "#013144" : "#6B7280",
                }}
              >{t}</button>
            ))}
          </div>

          {tab === "Etapas"     && <TabEtapas projectId={projectId} stages={stages} onRefresh={invalidate} />}
          {tab === "Personal"   && <TabBiders assignments={assignments} project={project} onRefresh={invalidate} />}
          {tab === "Materiales" && <TabMateriales projectId={projectId} materials={materials} onRefresh={invalidate} />}
          {tab === "Costos"     && <TabCostos project={project} assignments={assignments} materials={materials} />}
          {tab === "Documentos" && <TabDocumentos projectId={projectId} project={project} />}
          {tab === "Expediente" && project.order_id && <ServiceExpediente orderId={project.order_id} />}
          {tab === "Expediente" && !project.order_id && (
            <div className="p-6 text-center text-gray-400">Este proyecto no tiene una orden de servicio vinculada.</div>
          )}
          {tab === "Bitácora" && <OpsBitacora project={project} />}
          {tab === "Bitácora" && <ReportesVisitaList projectId={projectId} />}
        </div>
      </main>
    </div>
  );
}
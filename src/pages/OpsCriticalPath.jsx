import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import GanttChart from "@/components/ops/GanttChart";
import { LayoutTemplate, Loader2, X } from "lucide-react";

export default function OpsCriticalPath() {
  const queryClient = useQueryClient();
  const [selectedProject, setSelectedProject] = useState("");
  const [showTemplate, setShowTemplate] = useState(false);

  const { data: projects = [] } = useQuery({
    queryKey: ["OpProject"],
    queryFn: () => base44.entities.OpProject.list(),
  });

  const { data: stages = [], isLoading: stagesLoading } = useQuery({
    queryKey: ["OpStage", selectedProject],
    queryFn: () => base44.entities.OpStage.filter({ project_id: selectedProject }),
    enabled: !!selectedProject,
  });

  const { data: templates = [] } = useQuery({
    queryKey: ["OpStageTemplate"],
    queryFn: () => base44.entities.OpStageTemplate.filter({ active: true }),
    enabled: !!showTemplate,
  });

  const project = useMemo(() => projects.find(p => p.id === selectedProject), [projects, selectedProject]);

  async function applyTemplate(templateId) {
    try {
      await base44.functions.invoke("applyStageTemplate", {
        project_id: selectedProject,
        template_id: templateId,
      });
      queryClient.invalidateQueries(["OpStage", selectedProject]);
      setShowTemplate(false);
    } catch (e) {
      alert("Error al aplicar plantilla: " + e.message);
    }
  }

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 px-6 py-4 bg-white border-b border-gray-100 shrink-0">
          <h1 className="text-xl font-bold mr-2" style={{ color: "#013144" }}>Ruta Crítica (Gantt)</h1>
          <select
            value={selectedProject}
            onChange={e => setSelectedProject(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 outline-none min-w-[220px]"
          >
            <option value="">Selecciona un proyecto</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>{p.title || p.id}</option>
            ))}
          </select>

          {project && (
            <button
              onClick={() => setShowTemplate(true)}
              className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
              style={{ backgroundColor: "#FFCC16", color: "#013144" }}
            >
              <LayoutTemplate className="w-4 h-4" />
              Aplicar plantilla
            </button>
          )}
        </div>

        {!selectedProject && (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
            Selecciona un proyecto para visualizar su ruta crítica.
          </div>
        )}

        {selectedProject && stagesLoading && (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
          </div>
        )}

        {selectedProject && !stagesLoading && (
          <div className="flex-1 overflow-auto p-4">
            <GanttChart stages={stages} project={project} />
          </div>
        )}
      </main>

      {/* Modal plantilla */}
      {showTemplate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[80vh] overflow-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="text-base font-bold" style={{ color: "#013144" }}>Aplicar plantilla de etapas</h2>
              <button onClick={() => setShowTemplate(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-2">
              {templates.length === 0 && (
                <p className="text-sm text-gray-500">No hay plantillas activas. Crea OpStageTemplate desde configuración.</p>
              )}
              {templates.map(t => (
                <button
                  key={t.id}
                  onClick={() => applyTemplate(t.id)}
                  className="w-full text-left px-4 py-3 rounded-lg border border-gray-200 hover:border-[#013144] hover:bg-gray-50 transition-colors"
                >
                  <div className="font-semibold text-sm text-gray-800">{t.name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    {t.service_type || "—"} · {t.city || "Todas"}
                  </div>
                </button>
              ))}
            </div>
            <div className="px-6 py-3 border-t border-gray-100 text-xs text-gray-400">
              Esto reemplazará todas las etapas actuales del proyecto.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
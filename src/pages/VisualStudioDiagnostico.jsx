import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft } from "lucide-react";
import { base44 } from "@/api/base44Client";
import DiagnosticoLista from "@/components/visualstudio/diagnostico/DiagnosticoLista";
import DiagnosticoComparador from "@/components/visualstudio/diagnostico/DiagnosticoComparador";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";

// Diagnóstico de las generaciones de Eliminar: compara foto, máscara y resultado
// con métricas de píxeles. Solo lectura: no genera nada ni consume créditos.

const Row = ({ label, children }) => (
  <div className="flex items-start justify-between gap-3 py-1.5 border-b border-gray-100 last:border-0">
    <span className="text-[11px] text-gray-500">{label}</span>
    <span className="text-[11px] font-semibold text-gray-800 text-right break-all">{children}</span>
  </div>
);

export default function VisualStudioDiagnostico() {
  const [selectedId, setSelectedId] = useState("");
  const { data: user, isPending: checkingAccess } = useQuery({
    queryKey: ["visual-diagnostics-user"],
    queryFn: () => base44.auth.me(),
  });
  const canDiagnose = user?.role === "admin";

  const { data: jobs = [] } = useQuery({
    queryKey: ["diagnostico-remove"],
    queryFn: () => base44.entities.AIProcessingJob
      .filter({ operation: "remove" }, { sort: "-created_date", limit: 10 })
      .then((r) => (Array.isArray(r) ? r : r?.items || [])),
    enabled: canDiagnose,
  });

  const job = canDiagnose ? jobs.find((j) => j.id === selectedId) || jobs[0] || null : null;

  const { data: session } = useQuery({
    queryKey: ["diagnostico-session", job?.visual_session_id],
    queryFn: () => base44.entities.VisualSession.get(job.visual_session_id).catch(() => null),
    enabled: !!job?.visual_session_id,
  });

  const refs = useMemo(() => {
    const list = [];
    if (session?.active_source_image_id) list.push({ kind: "source", id: session.active_source_image_id });
    if (job?.visual_variant_id) list.push({ kind: "variant", id: job.visual_variant_id });
    if (job?.visual_variant_id) list.push({ kind: "variant_mask", id: job.visual_variant_id });
    return list;
  }, [session?.active_source_image_id, job?.visual_variant_id]);

  const { map } = useVisualFiles(refs);

  const urls = {
    sourceUrl: pickFile(map, "source", session?.active_source_image_id),
    renderUrl: pickFile(map, "variant", job?.visual_variant_id),
    maskUrl: pickFile(map, "variant_mask", job?.visual_variant_id),
  };

  if (checkingAccess) return <p role="status" className="p-6 text-sm">Verificando acceso…</p>;
  if (!canDiagnose) return <p role="alert" className="p-6 text-sm">Diagnóstico reservado para administración.</p>;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <Link to="/admin/configuracion" className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-gray-800">
        <ChevronLeft className="w-4 h-4" /> Configuración
      </Link>

      <h1 className="text-xl font-extrabold mt-2" style={{ color: "#013144" }}>Diagnóstico de máscara</h1>
      <p className="text-xs text-gray-500 mt-1">
        Compara la fotografía, la máscara enviada y el resultado de cada generación de Eliminar.
        Solo lectura: no ejecuta generaciones ni consume créditos.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 mt-5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Generaciones</p>
          <DiagnosticoLista jobs={jobs} selectedId={job?.id || ""} onSelect={setSelectedId} />
        </div>

        <div className="space-y-3">
          {!job ? (
            <p className="text-sm text-gray-500">Sin generaciones registradas.</p>
          ) : (
            <>
              <div className="bg-white rounded-xl p-4" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)" }}>
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Trabajo</p>
                <Row label="Proveedor">{job.provider || "—"}</Row>
                <Row label="Modelo">{job.model || "—"}</Row>
                <Row label="Versión">{(job.model_version || "—").slice(0, 16)}</Row>
                <Row label="Estado">{job.status || "—"}</Row>
                <Row label="ID en el proveedor">{job.provider_job_id || "—"}</Row>
                <Row label="Duración">{job.duration_ms ? `${(job.duration_ms / 1000).toFixed(2)} s` : "—"}</Row>
                <Row label="GPU facturable">{job.gpu_seconds ? `${Number(job.gpu_seconds).toFixed(2)} s` : "—"}</Row>
                <Row label="Costo estimado">
                  {typeof job.cost_estimate_value === "number" ? `$${job.cost_estimate_value.toFixed(6)} USD` : "—"}
                </Row>
                <Row label="Archivos">
                  foto {urls.sourceUrl ? "✓" : "—"} · máscara {urls.maskUrl ? "✓" : "—"} · resultado {urls.renderUrl ? "✓" : "—"}
                </Row>
                {job.error_message && <Row label="Error">{job.error_message}</Row>}
              </div>

              <DiagnosticoComparador urls={urls} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

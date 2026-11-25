import React, { useRef } from "react";
import { Camera, Upload, Loader2, GitCompare, FileDown, HardHat } from "lucide-react";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";

// Seguimiento de obra: fotografías de avance y finales, comparación contra el
// render aprobado y reporte de cierre. La comparación es apoyo visual, no un
// dictamen técnico de cumplimiento. Las fotografías son privadas: se muestran
// con URL firmada temporal.
export default function ProgressPanel({ project, approvedVariant, photos, onUpload, uploading, onCompare, session, canUpload = true }) {
  const duranteRef = useRef(null);
  const finalRef = useRef(null);
  const { map } = useVisualFiles([
    ...photos.map((p) => ({ kind: "progress", id: p.id })),
    ...(approvedVariant ? [{ kind: "variant", id: approvedVariant.id }] : []),
  ]);

  const pick = (stage) => (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) onUpload(files, stage);
    e.target.value = "";
  };

  const downloadReport = () => {
    const finalPhotos = photos.filter((p) => p.stage === "final");
    const lines = [
      "BID VISUAL STUDIO AI — REPORTE DE CIERRE VISUAL",
      "==============================================",
      `Proyecto visual: ${project?.title || "-"}`,
      `Cliente: ${project?.client_name || "-"}`,
      `Dirección: ${project?.property_address || "-"}`,
      `Zona: ${session?.zone_name || "-"}`,
      `Intervención: ${session?.intervention_type || "-"}`,
      `Propuesta aprobada: ${approvedVariant?.variant_label || "Sin aprobar"}`,
      `Instrucción: ${approvedVariant?.instructions || session?.instructions || "-"}`,
      `Materiales: ${(approvedVariant?.materials || []).map((m) => m.name).join(", ") || "-"}`,
      `Fotografías de avance: ${photos.filter((p) => p.stage === "durante").length}`,
      `Fotografías finales: ${finalPhotos.length}`,
      "",
      "Observaciones:",
      ...(photos.filter((p) => p.note).map((p) => `- ${p.stage === "final" ? "[Final]" : "[Avance]"} ${p.note}`)),
      "",
      "Aviso: Visualización conceptual. El resultado final puede variar y está sujeto a validación técnica, materiales, medidas y condiciones de obra. La comparación visual no constituye un dictamen técnico de cumplimiento.",
      `Generado: ${new Date().toLocaleString("es-MX")}`,
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "reporte-cierre-visual-bid.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <HardHat className="w-3.5 h-3.5" /> Seguimiento de obra
        </p>
        {uploading && <span className="flex items-center gap-1 text-[11px] text-gray-500"><Loader2 className="w-3 h-3 animate-spin" /> Subiendo</span>}
      </div>

      {approvedVariant ? (
        <div className="flex gap-2 items-center rounded-xl bg-[#013144]/5 p-2">
          <img src={pickFile(map, "variant", approvedVariant.id, approvedVariant.image_url)} alt="Propuesta aprobada" className="w-14 h-14 rounded-lg object-cover" />
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#013144] truncate">{approvedVariant.variant_label} aprobada</p>
            <p className="text-[10px] text-gray-500">Referencia para comparar la obra terminada</p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-gray-400">Aprueba una variante para comparar la obra contra el render.</p>
      )}

      {canUpload && <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => duranteRef.current?.click()}
          className="flex items-center justify-center gap-1.5 py-2 rounded-lg border border-gray-200 text-[11px] font-bold text-[#013144]"
        >
          <Camera className="w-3.5 h-3.5" /> Foto de avance
        </button>
        <button
          type="button"
          onClick={() => finalRef.current?.click()}
          className="flex items-center justify-center gap-1.5 py-2 rounded-lg border border-gray-200 text-[11px] font-bold text-[#013144]"
        >
          <Upload className="w-3.5 h-3.5" /> Foto final
        </button>
      </div>}

      <input ref={duranteRef} type="file" accept="image/*" capture="environment" onChange={pick("durante")} className="hidden" />
      <input ref={finalRef} type="file" accept="image/*" capture="environment" onChange={pick("final")} className="hidden" />

      {!!photos.length && (
        <div className="grid grid-cols-3 gap-1.5">
          {photos.map((p) => (
            <div key={p.id} className="relative group">
              <img src={pickFile(map, "progress", p.id, p.file_url)} alt={p.note || "Avance"} className="w-full aspect-square object-cover rounded-lg" />
              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-bold text-white" style={{ backgroundColor: p.stage === "final" ? "#2E9E5B" : "#F59E0B" }}>
                {p.stage === "final" ? "Final" : "Avance"}
              </span>
              {approvedVariant && (
                <button
                  type="button"
                  onClick={() => onCompare({
                    beforeUrl: pickFile(map, "variant", approvedVariant.id, approvedVariant.image_url),
                    afterUrl: pickFile(map, "progress", p.id, p.file_url),
                    beforeLabel: "Render aprobado",
                    afterLabel: p.stage === "final" ? "Obra terminada" : "Avance",
                  })}
                  className="absolute bottom-1 right-1 w-6 h-6 rounded-md bg-white/90 flex items-center justify-center shadow"
                  aria-label="Comparar con el render aprobado"
                >
                  <GitCompare className="w-3 h-3 text-[#013144]" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={downloadReport}
        className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-gray-50 border border-gray-200 text-[11px] font-bold text-gray-700"
      >
        <FileDown className="w-3.5 h-3.5" /> Reporte de cierre visual
      </button>
      <p className="text-[10px] text-gray-400 leading-snug">
        La comparación es apoyo visual. No constituye dictamen técnico de cumplimiento.
      </p>
    </div>
  );
}

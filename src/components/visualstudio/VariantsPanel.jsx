import React from "react";
import { ArrowRight, Check, Copy, Trash2, GitCompare, FileText, Loader2, CalendarDays, Maximize2 } from "lucide-react";
import { TYPE_LABEL } from "@/lib/visualStudio";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";

const STATUS_STYLE = {
  pendiente: { label: "Por revisar", bg: "#FEF3C7", color: "#92400E" },
  aprobada: { label: "Aprobada", bg: "#DCFCE7", color: "#166534" },
  rechazada: { label: "Rechazada", bg: "#FEE2E2", color: "#991B1B" },
  archivada: { label: "Archivada", bg: "#E5E7EB", color: "#374151" },
};

export default function VariantsPanel({ variants, onApprove, onOpenProcess, onViewImage, onDuplicate, onCompare, onDelete, onQuote, onReject, busyId }) {
  // Los renders y las fotografías son privados: se resuelven con URL firmada.
  const refs = variants.flatMap((v) => [
    { kind: "variant", id: v.id },
    ...(v.source_image_id ? [{ kind: "source", id: v.source_image_id }] : []),
  ]);
  const { map } = useVisualFiles(refs);

  if (!variants.length) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-5 text-center">
        <p className="text-sm font-semibold text-gray-700">Aún no hay variantes</p>
        <p className="text-xs text-gray-400 mt-1">Genera la primera visualización para comparar alternativas.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {variants.map((v) => {
        const st = STATUS_STYLE[v.status] || STATUS_STYLE.pendiente;
        const busy = busyId === v.id;
        const imageUrl = pickFile(map, "variant", v.id, v.image_url);
        const approved = v.status === "aprobada";
        return (
          <div key={v.id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            {imageUrl && (
              <button type="button" onClick={() => onViewImage({ url: imageUrl, title: v.variant_label })}
                aria-label={`Ver imagen completa de ${v.variant_label}`}
                className="relative block w-full bg-[#e9eeef] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2">
                <img src={imageUrl} alt={v.variant_label} className="mx-auto max-h-72 w-full object-contain" />
                <span aria-hidden="true" className="absolute bottom-2 right-2 grid size-9 place-items-center rounded-md bg-white text-[#013144] shadow-sm">
                  <Maximize2 className="size-4" />
                </span>
              </button>
            )}
            <div className="p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-gray-900 truncate">{v.variant_label}</p>
                  <p className="text-[11px] text-gray-400">{TYPE_LABEL[v.intervention_type] || "Intervención"}</p>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.color }}>
                  {st.label}
                </span>
              </div>

              {v.instructions && <p className="text-[11px] text-gray-600 line-clamp-2">{v.instructions}</p>}

              {!!(v.materials || []).length && (
                <div className="flex flex-wrap gap-1">
                  {v.materials.map((m, i) => (
                    <span key={`${m.name}-${i}`} className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-[10px] font-semibold text-gray-600">
                      <span className="w-2.5 h-2.5 rounded-full border border-black/10" style={{ backgroundColor: m.color_hex || "#9CA3AF" }} />
                      {m.name}
                    </span>
                  ))}
                </div>
              )}

              <p className="flex items-center gap-1 text-[10px] text-gray-400">
                <CalendarDays className="w-3 h-3" />
                {v.created_date ? new Date(v.created_date).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" }) : ""}
                {v.created_by_name ? ` · ${v.created_by_name}` : ""}
              </p>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onCompare(
                    v,
                    pickFile(map, "variant", v.id, v.image_url),
                    pickFile(map, "source", v.source_image_id, v.source_image_url),
                  )}
                  className="flex items-center justify-center gap-1 py-2 rounded-lg border border-gray-200 text-[11px] font-bold text-[#013144]"
                >
                  <GitCompare className="w-3.5 h-3.5" /> Comparar
                </button>
                <button
                  type="button"
                  onClick={() => approved ? onOpenProcess(v) : onApprove(v)}
                  disabled={busy || (!approved && (!imageUrl || v.status !== "pendiente"))}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-lg px-2 text-xs font-bold text-white disabled:opacity-50"
                  style={{ backgroundColor: approved ? "#013144" : "#237744" }}
                >
                  {busy ? <Loader2 className="size-3.5 animate-spin" /> : approved ? <ArrowRight className="size-3.5" /> : <Check className="size-3.5" />}
                  {approved ? "Ir a Etapas" : "Aprobar"}
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicate(v)}
                  disabled={busy}
                  className="flex items-center justify-center gap-1 py-2 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-600 disabled:opacity-50"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicar
                </button>
                <button
                  type="button"
                  onClick={() => onQuote(v)}
                  disabled={busy}
                  className="flex items-center justify-center gap-1 py-2 rounded-lg border border-gray-200 text-[11px] font-bold text-[#013144] disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" /> Cotizar
                </button>
              </div>

              {v.cotizacion_id && (
                <p className="text-[10px] text-green-700 font-semibold">Cotización vinculada</p>
              )}
              {v.status === "pendiente" && onReject && (
                <button type="button" onClick={() => onReject(v)} disabled={busy}
                  className="min-h-11 px-2 text-xs font-semibold text-[#013144] underline underline-offset-4">
                  Rechazar propuesta
                </button>
              )}

              <button
                type="button"
                onClick={() => onDelete(v)}
                disabled={busy}
                className="w-full flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-semibold text-red-500 disabled:opacity-50"
              >
                <Trash2 className="w-3 h-3" /> Eliminar variante
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

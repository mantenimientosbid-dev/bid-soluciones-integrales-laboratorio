import React, { useState } from "react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import {
  ELEMENT_LABEL, ELEMENT_COLOR, MEASUREMENT_SOURCE_LABEL, stageRangeLabel, formatDimensions, formatArea,
} from "@/lib/buildingElements";

const prettyKey = (key) => String(key || "").replace(/_/g, " ");

// Fila de un elemento constructivo de la escena maestra.
export default function ElementRow({ element, busy, onArchive, onEdit }) {
  const [confirming, setConfirming] = useState(false);
  const color = ELEMENT_COLOR[element.element_type] || "#6B7280";
  const dims = formatDimensions(element.dimensions);
  const area = formatArea(element.geometry);
  const measures = Array.isArray(element.measurements) ? element.measurements.length : 0;
  const components = Array.isArray(element.technical_meta?.components)
    ? element.technical_meta.components.length
    : 0;
  const geometryClass = element.technical_meta?.functional_geometry?.geometry_class || "";

  return (
    <div className="rounded-xl border border-gray-200 px-2.5 py-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-gray-800 leading-tight">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <span className="truncate">{element.label || ELEMENT_LABEL[element.element_type] || element.element_type}</span>
          </p>
          <p className="text-[10px] text-gray-500 mt-0.5 truncate">
            {ELEMENT_LABEL[element.element_type] || element.element_type}
            {element.typology_key ? ` · ${prettyKey(element.typology_key)}` : ""}
            {element.system_label ? ` · ${element.system_label}` : ""}
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">
            Etapas {stageRangeLabel(element)}
            {dims ? ` · ${dims}` : ""}
            {area ? ` · ${area}` : ""}
          </p>
          <p className="text-[9px] text-gray-400">
            {MEASUREMENT_SOURCE_LABEL[element.measurement_source] || "Sin escala"}
            {measures ? ` · ${measures} medida(s)` : ""}
            {components ? ` · ${components} componente(s)` : ""}
            {geometryClass ? ` · ${geometryClass}` : ""}
            {element.element_code ? ` · ${element.element_code}` : ""}
          </p>
        </div>

        {confirming ? (
          <div className="flex flex-col gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onArchive(element)}
              disabled={busy}
              className="px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-[10px] font-bold text-red-600 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : "Quitar"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-2 py-1 rounded-lg border border-gray-200 text-[10px] font-semibold text-gray-500"
            >
              No
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-0.5 shrink-0">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(element)}
                disabled={busy}
                aria-label="Editar elemento"
                className="p-1.5 rounded-lg text-gray-400 hover:text-[#013144] hover:bg-[#E8F1F5] disabled:opacity-50"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label="Quitar elemento"
              className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
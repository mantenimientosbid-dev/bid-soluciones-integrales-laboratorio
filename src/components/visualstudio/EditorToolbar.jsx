import React from "react";
import { Hand, Brush, Square, Pentagon, Slash, MousePointer2, Eraser, Undo2, Redo2, Trash2 } from "lucide-react";
import { REGION_TYPES } from "@/lib/visualStudio";

const TOOLS = [
  { key: "pincel", label: "Pincel", icon: Brush },
  { key: "rect", label: "Rectángulo", icon: Square },
  { key: "poligono", label: "Polígono", icon: Pentagon },
  { key: "line", label: "Línea", icon: Slash },
  { key: "seleccionar", label: "Mover zona", icon: MousePointer2 },
  { key: "borrar", label: "Borrar", icon: Eraser },
  { key: "mover", label: "Desplazar", icon: Hand },
  { key: "objeto", label: "Editar objeto", icon: MousePointer2 },
];

export default function EditorToolbar({
  tool, setTool, regionType, setRegionType, operation, operationLabel,
  canUndo, canRedo, onUndo, onRedo, selectedIndex, onDeleteSelected, allowObjects=false,
}) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-3 space-y-3">
      {/* Modo de intervención activo: siempre visible y sincronizado con la marca */}
      <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2" style={{ backgroundColor: "#F1F5F9" }}>
        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Modo activo</span>
        <span className="flex items-center gap-1.5 text-[11px] font-extrabold" style={{ color: "#013144" }}>
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: REGION_TYPES.find(t => t.key === regionType)?.color || "#013144" }} />
          {operationLabel || "—"}
          {operation === "remove" && <span className="font-bold text-emerald-700">· con máscara</span>}
        </span>
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Tipo de marca</p>
        <div className="flex flex-wrap gap-1.5">
          {REGION_TYPES.map((t) => {
            const active = regionType === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setRegionType(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${active ? "text-white" : "text-gray-600 bg-white"}`}
                style={active ? { backgroundColor: t.color, borderColor: t.color } : { borderColor: "#E5E7EB" }}
                title={t.hint}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Herramienta</p>
        <div className="grid grid-cols-4 gap-1.5">
          {TOOLS.filter(t=>t.key!=="objeto"||allowObjects).map((t) => {
            const active = tool === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTool(t.key)}
                className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[10px] font-semibold transition-colors ${active ? "border-transparent text-white" : "border-gray-200 text-gray-600 bg-white hover:bg-gray-50"}`}
                style={active ? { backgroundColor: "#013144" } : undefined}
              >
                <t.icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
        {tool === "line" && (
          <p className="text-[10px] leading-snug text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 mt-1.5">
            La línea es un trazo delgado: sirve para señalar, no para cubrir. Para quitar un espejo o un mueble,
            cubre toda el área con Pincel o Polígono.
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="flex-1 flex items-center justify-center gap-1 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 disabled:opacity-40"
        >
          <Undo2 className="w-4 h-4" /> Deshacer
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          className="flex-1 flex items-center justify-center gap-1 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-600 disabled:opacity-40"
        >
          <Redo2 className="w-4 h-4" /> Rehacer
        </button>
        <button
          type="button"
          onClick={onDeleteSelected}
          disabled={selectedIndex < 0}
          className="flex items-center justify-center gap-1 py-2 px-3 rounded-lg border border-red-200 text-xs font-semibold text-red-600 disabled:opacity-40"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
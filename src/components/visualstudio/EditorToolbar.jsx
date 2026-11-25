import { useState } from "react";
import { Brush, ChevronDown, Hand, MousePointer2, Pentagon, Redo2, Slash, Square, Trash2, Undo2 } from "lucide-react";
import { isEditablePolygon, isObjectRegion } from "@/lib/visualObjectPlacement";
import { REGION_TYPES } from "@/lib/visualStudio";

const DRAW_TOOLS = [
  { key: "poligono", label: "Polígono", icon: Pentagon },
  { key: "pincel", label: "Pincel", icon: Brush },
  { key: "rect", label: "Rectángulo", icon: Square },
  { key: "line", label: "Línea", icon: Slash },
  { key: "mover", label: "Desplazar foto", icon: Hand },
];

const BUTTON_CLASS = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";
const toolClass = (active) => `${BUTTON_CLASS} ${active ? "bg-[#013144] text-white" : "text-gray-700 hover:bg-slate-100"}`;

export default function EditorToolbar({
  tool, setTool, regionType, setRegionType, selectedRegion,
  canUndo, canRedo, onUndo, onRedo, selectedIndex, onDeleteSelected,
}) {
  const [drawingOptions, setDrawingOptions] = useState(false);
  const drawing = tool !== "mover" && DRAW_TOOLS.some(({ key }) => key === tool);
  const editingObject = isObjectRegion(selectedRegion);
  const editingVertices = tool === "vertices";
  const selecting = tool === "seleccionar" || tool === "objeto" || (editingVertices && editingObject);
  const optionsVisible = drawing && drawingOptions;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-1.5" role="group" aria-label="Herramientas de la fotografía">
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <div className="flex flex-wrap gap-0.5">
          <button type="button" onClick={() => setTool("seleccionar")} aria-pressed={selecting} className={toolClass(selecting)}>
            <MousePointer2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Seleccionar / mover
          </button>
          <button
            type="button"
            onClick={() => {
              if (!drawing) setTool("poligono");
              setDrawingOptions(!optionsVisible);
            }}
            aria-expanded={optionsVisible}
            className={toolClass(drawing)}
          >
            <Brush className="h-4 w-4 shrink-0" aria-hidden="true" /> Marcar / dibujar
            <ChevronDown className={`h-3 w-3 ${optionsVisible ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {!editingObject && isEditablePolygon(selectedRegion) && (
            <button type="button" onClick={() => setTool("vertices")} aria-pressed={editingVertices} className={toolClass(editingVertices)}>
              <Pentagon className="h-4 w-4 shrink-0" aria-hidden="true" /> Editar vértices
            </button>
          )}
        </div>
        <div className="flex gap-0.5">
          <button type="button" className={toolClass(false)} onClick={onUndo} disabled={!canUndo} aria-label="Deshacer" title="Deshacer">
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={toolClass(false)} onClick={onRedo} disabled={!canRedo} aria-label="Rehacer" title="Rehacer">
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={`${BUTTON_CLASS} text-red-700 hover:bg-red-50`} onClick={onDeleteSelected} disabled={selectedIndex < 0} aria-label="Eliminar figura" title="Eliminar figura">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {optionsVisible && (
        <div className="mt-1 space-y-1.5 border-t border-slate-200 pt-1.5">
          <div className="flex flex-wrap gap-0.5" role="group" aria-label="Tipo de marca">
            {REGION_TYPES.map(({ key, label, hint, color }) => (
              <button key={key} type="button" onClick={() => setRegionType(key)} title={hint} aria-pressed={key === regionType} className={toolClass(key === regionType)}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-0.5" role="group" aria-label="Herramientas de dibujo">
            {DRAW_TOOLS.map(({ key, label, icon: Icon }) => (
              <button key={key} type="button" onClick={() => { setTool(key); setDrawingOptions(false); }} aria-pressed={key === tool} className={toolClass(key === tool)}>
                <Icon className="h-4 w-4" aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {tool === "line" && <p className="px-2 pb-1 text-xs text-slate-600">Para cubrir una superficie, usa Pincel o Polígono.</p>}
    </div>
  );
}

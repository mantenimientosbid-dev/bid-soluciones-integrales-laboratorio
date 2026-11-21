import React from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { OPERATION_OPTIONS } from "@/lib/constructionSystems";

const fieldCls = "w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-gray-800 bg-white";
const labelCls = "block text-[9px] font-bold uppercase tracking-wider text-gray-400 mb-0.5";

// Fila editable de una etapa del sistema, con sus dependencias obligatorias.
export default function StageRowEditor({ stage, index, otherKeys, disabled, onChange, onMove, onRemove }) {
  const patch = (data) => onChange({ ...stage, ...data });

  const toggleRequires = (key) => {
    const has = (stage.requires || []).includes(key);
    patch({ requires: has ? stage.requires.filter((k) => k !== key) : [...(stage.requires || []), key] });
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-gray-400">Etapa {index + 1}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onMove(index, -1)}
            disabled={disabled || index === 0}
            className="p-1 rounded-md text-gray-400 hover:bg-gray-100 disabled:opacity-30"
            aria-label="Subir etapa"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove(index, 1)}
            disabled={disabled}
            className="p-1 rounded-md text-gray-400 hover:bg-gray-100 disabled:opacity-30"
            aria-label="Bajar etapa"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRemove(index)}
            disabled={disabled}
            className="p-1 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 disabled:opacity-30"
            aria-label="Quitar etapa"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls}>Clave</label>
          <input value={stage.stage_key} onChange={(e) => patch({ stage_key: e.target.value })} disabled={disabled} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Operación</label>
          <select value={stage.operation} onChange={(e) => patch({ operation: e.target.value })} disabled={disabled} className={fieldCls}>
            {OPERATION_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={labelCls}>Nombre</label>
        <input value={stage.stage_name} onChange={(e) => patch({ stage_name: e.target.value })} disabled={disabled} className={fieldCls} />
      </div>

      <div>
        <label className={labelCls}>Qué muestra</label>
        <textarea
          value={stage.stage_description}
          onChange={(e) => patch({ stage_description: e.target.value })}
          disabled={disabled}
          rows={2}
          className={`${fieldCls} resize-none`}
        />
      </div>

      <div>
        <label className={labelCls}>Técnica o materiales</label>
        <input value={stage.prompt_hint} onChange={(e) => patch({ prompt_hint: e.target.value })} disabled={disabled} className={fieldCls} />
      </div>

      {otherKeys.length > 0 && (
        <div>
          <label className={labelCls}>Requiere antes (obligatorio)</label>
          <div className="flex flex-wrap gap-1">
            {otherKeys.map((key) => {
              const active = (stage.requires || []).includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleRequires(key)}
                  disabled={disabled}
                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold border ${active ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-500 border-gray-200"}`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <label className="flex items-center gap-1.5 text-[10px] font-semibold text-gray-600">
        <input
          type="checkbox"
          checked={!!stage.optional}
          onChange={(e) => patch({ optional: e.target.checked })}
          disabled={disabled}
        />
        Etapa opcional (el usuario puede desactivarla)
      </label>
    </div>
  );
}
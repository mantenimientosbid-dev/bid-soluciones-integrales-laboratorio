import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { ELEMENT_TYPES } from "@/lib/buildingElements";
import { RELATION_TYPES } from "@/lib/constructionSystems";

const fieldCls = "w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[11px] text-gray-800 bg-white";
const labelCls = "block text-[9px] font-bold uppercase tracking-wider text-gray-400 mb-0.5";

// Fila editable de un elemento del sistema: etapa de aparición, de ocultamiento
// y de retiro, más sus relaciones constructivas.
export default function ElementRowEditor({ element, index, stageOptions, elementKeys, disabled, onChange, onRemove }) {
  const patch = (data) => onChange({ ...element, ...data });

  const addRelation = () => {
    patch({ relations: [...(element.relations || []), { type: "oculta_visualmente", target_key: "" }] });
  };
  const patchRelation = (relIndex, data) => {
    const next = (element.relations || []).map((rel, i) => (i === relIndex ? { ...rel, ...data } : rel));
    patch({ relations: next });
  };
  const removeRelation = (relIndex) => {
    patch({ relations: (element.relations || []).filter((_, i) => i !== relIndex) });
  };

  const targets = (elementKeys || []).filter((key) => key && key !== element.element_key);

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold text-gray-400">Elemento {index + 1}</span>
        <button
          type="button"
          onClick={() => onRemove(index)}
          disabled={disabled}
          className="p-1 rounded-md text-gray-300 hover:text-red-500 hover:bg-red-50 disabled:opacity-30"
          aria-label="Quitar elemento"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls}>Clave</label>
          <input value={element.element_key} onChange={(e) => patch({ element_key: e.target.value })} disabled={disabled} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls}>Tipo</label>
          <select value={element.element_type} onChange={(e) => patch({ element_type: e.target.value })} disabled={disabled} className={fieldCls}>
            {ELEMENT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={labelCls}>Nombre</label>
        <input value={element.label} onChange={(e) => patch({ label: e.target.value })} disabled={disabled} className={fieldCls} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls}>Se instala en</label>
          <select value={element.appears_stage_key} onChange={(e) => patch({ appears_stage_key: e.target.value })} disabled={disabled} className={fieldCls}>
            <option value="">Sin etapa</option>
            {stageOptions.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Parcial en</label>
          <select value={element.partial_stage_key} onChange={(e) => patch({ partial_stage_key: e.target.value })} disabled={disabled} className={fieldCls}>
            <option value="">Nunca</option>
            {stageOptions.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Se oculta en</label>
          <select value={element.closes_stage_key} onChange={(e) => patch({ closes_stage_key: e.target.value })} disabled={disabled} className={fieldCls}>
            <option value="">Hasta el final</option>
            {stageOptions.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Se retira en</label>
          <select value={element.removed_stage_key} onChange={(e) => patch({ removed_stage_key: e.target.value })} disabled={disabled} className={fieldCls}>
            <option value="">Nunca</option>
            {stageOptions.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={labelCls}>Material por defecto</label>
        <input value={element.material_default} onChange={(e) => patch({ material_default: e.target.value })} disabled={disabled} className={fieldCls} />
      </div>

      <div className="space-y-1">
        <label className={labelCls}>Relaciones</label>
        {(element.relations || []).map((rel, relIndex) => (
          <div key={relIndex} className="flex items-center gap-1">
            <select
              value={rel.type}
              onChange={(e) => patchRelation(relIndex, { type: e.target.value })}
              disabled={disabled}
              className={`${fieldCls} flex-1`}
            >
              {RELATION_TYPES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
            <select
              value={rel.target_key || ""}
              onChange={(e) => patchRelation(relIndex, { target_key: e.target.value })}
              disabled={disabled}
              className={`${fieldCls} flex-1`}
            >
              <option value="">Elemento…</option>
              {targets.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
            <button
              type="button"
              onClick={() => removeRelation(relIndex)}
              disabled={disabled}
              className="p-1 rounded-md text-gray-300 hover:text-red-500 disabled:opacity-30"
              aria-label="Quitar relación"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={addRelation}
          disabled={disabled || targets.length === 0}
          className="flex items-center gap-1 text-[10px] font-bold text-[#013144] disabled:opacity-40"
        >
          <Plus className="w-3 h-3" /> Agregar relación
        </button>
      </div>
    </div>
  );
}
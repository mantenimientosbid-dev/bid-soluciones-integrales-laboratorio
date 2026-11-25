import React, { useState } from "react";
import { MATERIAL_PRESETS } from "@/lib/visualStudio";
import { FIELD_TYPES } from "@/lib/configurador/fields";
import MeasureField from "./MeasureField";

const fieldCls = "w-full h-9 px-2 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white";

// Material: reutiliza el catálogo de MATERIAL_PRESETS que ya usa el editor
// visual, en un control compacto. "Otro" permite escribir uno propio.
function MaterialField({ field, value, onChange, id }) {
  const isPreset = MATERIAL_PRESETS.some((group) => group.items.includes(value));
  const [custom, setCustom] = useState(!!value && !isPreset);

  return (
    <div className="space-y-1">
      <select
        id={id}
        value={custom ? "__otro" : (isPreset ? value : "")}
        onChange={(e) => {
          if (e.target.value === "__otro") {
            setCustom(true);
            onChange("");
            return;
          }
          setCustom(false);
          onChange(e.target.value);
        }}
        className={fieldCls}
      >
        <option value="">Elige…</option>
        {MATERIAL_PRESETS.map((group) => (
          <optgroup key={group.group} label={group.group}>
            {group.items.map((name) => <option key={name} value={name}>{name}</option>)}
          </optgroup>
        ))}
        <option value="__otro">Otro material o acabado…</option>
      </select>
      {custom && (
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Escribe el material o acabado"
          className="w-full h-8 px-2 rounded-lg border border-gray-200 text-xs"
        />
      )}
    </div>
  );
}

// Renderiza un campo según su tipo. Un solo componente cubre los cinco tipos:
// no hay un control a medida por tipología.
export default function FieldInput({ field, value, onChange, id, showMeasureMetadata = true }) {
  const control = showMeasureMetadata ? fieldCls : "w-full min-h-11 px-3 rounded-lg border border-gray-300 bg-white text-base text-slate-900";
  if (field.type === FIELD_TYPES.MEDIDA) {
    return <MeasureField field={field} value={value} onChange={onChange} id={id} showMetadata={showMeasureMetadata} />;
  }

  if (field.type === FIELD_TYPES.OPCION) {
    return (
      <select id={id} value={value || ""} onChange={(e) => onChange(e.target.value)} className={control}>
        <option value="">{field.placeholder || "Elige…"}</option>
        {(field.options || []).map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    );
  }

  if (field.type === FIELD_TYPES.NUMERO) {
    return (
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="number"
          min="0"
          step="1"
          inputMode="numeric"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
          placeholder="0"
          className={`${control} flex-1 min-w-0`}
        />
        {field.unit && <span className="text-[11px] font-bold text-gray-500 shrink-0">{field.unit}</span>}
      </div>
    );
  }

  if (field.type === FIELD_TYPES.MATERIAL) {
    return <MaterialField field={field} value={value} onChange={onChange} id={id} />;
  }

  return (
    <input
      id={id}
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder={field.help || ""}
      className={control}
    />
  );
}

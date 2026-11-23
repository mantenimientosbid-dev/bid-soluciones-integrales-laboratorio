import React from "react";
import { MEASURE_SOURCES } from "@/lib/configurador/fields";

const inputCls = "h-8 px-2 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white";

// Una medida se captura con cuatro datos separados: valor, unidad, procedencia
// y estado de verificación. Toda medida nace SIN VERIFICAR: nada la marca sola.
export default function MeasureField({ field, value, onChange, id }) {
  const current = value || {
    value: "",
    unit: field.units ? field.units[0] : (field.unit || "m"),
    source: "declarada",
    verified: false,
  };
  const units = field.units || (field.unit ? [field.unit] : ["m"]);

  const patch = (next) => onChange({ ...current, ...next, verified: false });

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={current.value ?? ""}
          onChange={(e) => patch({ value: e.target.value === "" ? "" : Number(e.target.value) })}
          placeholder="0.00"
          className={`${inputCls} flex-1 min-w-0`}
        />
        {units.length > 1 ? (
          <select
            value={current.unit}
            onChange={(e) => patch({ unit: e.target.value })}
            aria-label="Unidad"
            className={inputCls}
          >
            {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
          </select>
        ) : (
          <span className="text-[11px] font-bold text-gray-500 shrink-0 w-8 text-center">{units[0]}</span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <select
          value={current.source}
          onChange={(e) => patch({ source: e.target.value })}
          aria-label="Procedencia de la medida"
          className="h-7 px-1.5 rounded-md border border-gray-200 text-[10px] text-gray-600 bg-white"
        >
          {MEASURE_SOURCES.map((source) => (
            <option key={source.key} value={source.key}>{source.label}</option>
          ))}
        </select>
        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
          Sin verificar
        </span>
      </div>
    </div>
  );
}
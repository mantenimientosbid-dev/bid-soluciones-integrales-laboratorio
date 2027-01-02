import React from "react";
import { FIELD_TYPES } from "@/lib/configurador/fields";
import FieldInput from "./FieldInput";

// Renderiza un grupo de campos del esquema. Es el único lugar donde un campo se
// convierte en control: el configurador de sesión y el formulario de elemento lo
// comparten, así que no hay dos implementaciones de lo mismo.
export default function FieldGroup({ fields = [], values = {}, onChange, idPrefix = "cfg", dense = false, showMeasureMetadata = true }) {
  if (!fields.length) return null;

  return (
    <div className={dense ? "space-y-2" : "space-y-2.5"}>
      {fields.map((field) => (
        <div key={field.key}>
          <label
            htmlFor={`${idPrefix}-${field.key}`}
            className="flex items-baseline justify-between gap-2 mb-1"
          >
            <span className={showMeasureMetadata ? "text-[10px] font-bold uppercase tracking-wider text-gray-600" : "text-sm font-semibold text-[#013144]"}>
              {field.label}
              {field.required && <span className="text-red-500"> *</span>}
            </span>
            {field.help && field.type !== FIELD_TYPES.TEXTO && (
              <span className="text-[9px] text-gray-400 text-right">{field.help}</span>
            )}
          </label>
          <FieldInput
            field={field}
            id={`${idPrefix}-${field.key}`}
            value={values[field.key]}
            showMeasureMetadata={showMeasureMetadata}
            onChange={(next) => onChange(field.key, next)}
          />
        </div>
      ))}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Ruler } from "lucide-react";
import { useDataEnvironment } from "../EnvironmentBadge";
import {
  FIELD_TYPES, fieldsForTypology, emptyValues, pruneValues, missingRequired, measureSummary,
} from "@/lib/configurador/fields";
import TypologyPicker from "./TypologyPicker";
import FieldInput from "./FieldInput";

// Configurador constructivo universal — fase 1.
//
// Selecciona una tipología real de ConstructionTypology y renderiza sus campos.
// No escribe en la base de datos: la selección y los valores viven en el
// navegador, por entorno, proyecto y sesión. No altera sesiones ni escenas
// heredadas, y no interviene en generación, planes ni cuota.
export default function ConfiguradorConstructivo({ sessionId, projectId = "" }) {
  const { code: envCode } = useDataEnvironment();
  const storageKey = envCode && envCode !== "unknown" && sessionId
    ? `bid:visual:config:${envCode}:${projectId}:${sessionId}`
    : "";

  const [typologyKey, setTypologyKey] = useState("");
  const [values, setValues] = useState({});

  useEffect(() => {
    if (!storageKey) {
      setTypologyKey("");
      setValues({});
      return;
    }
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey) || "{}");
      const key = saved.typology_key || "";
      setTypologyKey(key);
      setValues({ ...emptyValues(fieldsForTypology(key).fields), ...(saved.values || {}) });
    } catch {
      setTypologyKey("");
      setValues({});
    }
  }, [storageKey]);

  const { fields, generic } = useMemo(() => fieldsForTypology(typologyKey), [typologyKey]);
  const missing = missingRequired(fields, values);
  const measures = measureSummary(fields, values);

  const persist = (key, next) => {
    if (!storageKey) return;
    window.localStorage.setItem(storageKey, JSON.stringify({ typology_key: key, values: next }));
  };

  const chooseTypology = (key) => {
    // Al cambiar de tipología sobreviven solo los campos que siguen aplicando:
    // un campo de otra tipología no puede quedar en el resultado.
    const nextFields = fieldsForTypology(key).fields;
    const next = pruneValues(nextFields, { ...emptyValues(nextFields), ...values });
    setTypologyKey(key);
    setValues(next);
    persist(key, next);
  };

  const setValue = (fieldKey, value) => {
    const next = { ...values, [fieldKey]: value };
    setValues(next);
    persist(typologyKey, next);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <Ruler className="w-3.5 h-3.5" /> Trabajo constructivo
        </p>
        <p className="text-[10px] text-gray-500 mt-1">
          Elige la tipología y define solo sus campos. Cada trabajo pide medidas distintas.
        </p>
      </div>

      <TypologyPicker value={typologyKey} onChange={chooseTypology} />

      {!typologyKey && (
        <p className="text-[10px] leading-snug text-gray-500 bg-[#F8FAFC] border border-gray-200 rounded-lg p-2">
          Elige una tipología para ver sus campos. No se preselecciona ninguna.
        </p>
      )}

      {!!typologyKey && generic && (
        <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          Esta tipología todavía no tiene campos propios: se usan los genéricos.
        </p>
      )}

      {fields.length > 0 && (
        <div className="space-y-2.5">
          {fields.map((field) => (
            <div key={field.key}>
              <label htmlFor={`cfg-${field.key}`} className="flex items-baseline justify-between gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  {field.label}
                  {field.required && <span className="text-red-500"> *</span>}
                </span>
                {field.help && field.type !== FIELD_TYPES.TEXTO && (
                  <span className="text-[9px] text-gray-400 text-right">{field.help}</span>
                )}
              </label>
              <FieldInput
                field={field}
                id={`cfg-${field.key}`}
                value={values[field.key]}
                onChange={(next) => setValue(field.key, next)}
              />
            </div>
          ))}
        </div>
      )}

      {fields.length > 0 && (missing.length ? (
        <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          Faltan {missing.length} campo(s) obligatorio(s): {missing.map((field) => field.label).join(", ")}.
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2">
          <CheckCircle2 className="w-3 h-3" /> Campos obligatorios completos.
        </p>
      ))}

      {!!measures.length && (
        <div className="rounded-xl bg-[#F8FAFC] border border-gray-200 p-2 space-y-0.5">
          <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">Medidas capturadas</p>
          {measures.map((line) => <p key={line} className="text-[10px] text-gray-600">{line}</p>)}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-gray-200 p-2">
        <AlertTriangle className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
        <p className="text-[9px] leading-snug text-gray-500">
          Las medidas se guardan como declaradas y sin verificar. No se aplican mínimos ni máximos sin una fuente técnica vigente.
        </p>
      </div>
    </div>
  );
}
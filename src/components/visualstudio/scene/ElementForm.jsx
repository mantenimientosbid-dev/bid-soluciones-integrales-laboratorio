import React, { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { ELEMENT_TYPES } from "@/lib/buildingElements";
import { REGION_TYPES } from "@/lib/visualStudio";
import { useDataEnvironment } from "../EnvironmentBadge";
import {
  FIELD_TYPES, fieldsForTypology, fieldsForIntervention, emptyValues, pruneValues, missingRequired, valuesFromElement,
  measurementsFromValues, technicalMetaFromValues, coherenceWarnings, ELEMENT_TYPE_BY_TYPOLOGY,
} from "@/lib/configurador/fields";
import TypologyPicker from "../configurador/TypologyPicker";
import FieldGroup from "../configurador/FieldGroup";
import SystemPicker from "../configurador/SystemPicker";

const REGION_LABEL = REGION_TYPES.reduce((acc, type) => ({ ...acc, [type.key]: type.label }), {});
const fieldCls = "w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white";
const contextualField = "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900";
const labelCls = "block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1";

const STATUS_UI = {
  borrador: { label: "Borrador", cls: "bg-gray-100 text-gray-500" },
  sucio: { label: "Cambios sin guardar", cls: "bg-amber-50 text-amber-800" },
  guardando: { label: "Guardando…", cls: "bg-[#E8F1F5] text-[#013144]" },
  guardado: { label: "Guardado", cls: "bg-emerald-50 text-emerald-800" },
  error: { label: "Error", cls: "bg-red-50 text-red-700" },
};

// Formulario de un elemento constructivo.
//
// Los campos salen del esquema por tipología: un tocador no ve los campos de un
// muro y viceversa. Las medidas se guardan con unidad, procedencia y estado de
// verificación; ninguna nace verificada. El borrador local es solo un respaldo:
// al guardar, la fuente de verdad es el registro del backend.
export default function ElementForm({
  sessionId, sourceImageId, regions = [], defaultRegion = 0, element = null, suggestedTypology="", busy, onCancel, onSubmit, onSaved, contextual = false,
}) {
  const { code: envCode } = useDataEnvironment();
  const draftKey = envCode && envCode !== "unknown" && sessionId && sourceImageId
    ? `bid:visual:element-draft:${envCode}:${sessionId}:${sourceImageId}:${regions[defaultRegion]?.id || defaultRegion}:${element?.id || "nuevo"}`
    : "";

  const initialTypology = element?.typology_key || suggestedTypology || "";
  const [interventionKind, setInterventionKind] = useState(element?.technical_meta?.intervention_kind || "");
  const [showTechnical, setShowTechnical] = useState(false);
  const [typologyKey, setTypologyKey] = useState(initialTypology);
  const [visualMaterial, setVisualMaterial] = useState(element?.technical_meta?.visual_material || element?.material || "");
  const [visualFinish, setVisualFinish] = useState(element?.technical_meta?.acabado || element?.finish || "");
  const [values, setValues] = useState(
    () => valuesFromElement(element, fieldsForIntervention(initialTypology, interventionKind).fields),
  );
  const [regionIndex, setRegionIndex] = useState(
    !contextual && Number.isInteger(Number(element?.technical_meta?.region_index))
      ? Number(element.technical_meta.region_index)
      : Math.max(0, defaultRegion),
  );
  const [elementType, setElementType] = useState(element?.element_type || ELEMENT_TYPE_BY_TYPOLOGY[initialTypology] || "muro");
  const [label, setLabel] = useState(element?.label || (suggestedTypology ? suggestedTypology.replaceAll("_"," ") : ""));
  const [system, setSystem] = useState(
    element?.system_key
      ? {
        id: element?.technical_meta?.system?.id || "",
        key: element.system_key,
        label: element.system_label || "",
        version: element?.technical_meta?.system?.version || null,
        status: "",
        relation: "",
      }
      : null,
  );
  const [components, setComponents] = useState(
    Array.isArray(element?.technical_meta?.components) ? element.technical_meta.components : [],
  );
  const [appearsStage, setAppearsStage] = useState(element?.appears_stage || 1);
  const [closesStage, setClosesStage] = useState(element?.closes_stage || 0);
  const [status, setStatus] = useState(element ? "guardado" : "borrador");
  const [error, setError] = useState("");
  const [recovered, setRecovered] = useState(false);
  // El cliente puede visualizar sin medir. La geometría visual no equivale a escala física.
  const [conceptual, setConceptual] = useState(!element || element?.technical_meta?.measurement_pending === true);

  const isClosingOpening = typologyKey === "muro_divisorio" && interventionKind === "cerrar_vano";
  const { fields, generic } = fieldsForIntervention(typologyKey, interventionKind);
  const canChooseWallWork = typologyKey === "muro_divisorio"
    && (regions[regionIndex]?.type === "construccion" || isClosingOpening);

  // El borrador local solo se recupera al crear un elemento. Al editar, manda
  // siempre el registro del backend.
  useEffect(() => {
    if (!draftKey || element || suggestedTypology) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(draftKey) || "null");
      if (!saved) return;
      const key = saved.typology_key || "";
      const kind = saved.intervention_kind || "";
      setTypologyKey(key);
      setInterventionKind(kind);
      setValues({ ...emptyValues(fieldsForIntervention(key, kind).fields), ...(saved.values || {}) });
      setConceptual(saved.conceptual !== false);
      setSystem(saved.system || null);
      setComponents(Array.isArray(saved.components) ? saved.components : []);
      setLabel(saved.label || "");
      setElementType(saved.element_type || "muro");
      setRecovered(true);
      setStatus("sucio");
    } catch {
      // Borrador ilegible: se ignora y se empieza limpio.
    }
  }, [draftKey]);

  useEffect(() => {
    if (!draftKey || element) return;
    if (status === "borrador" || status === "guardado") return;
    window.localStorage.setItem(draftKey, JSON.stringify({
      typology_key: typologyKey,
      intervention_kind: interventionKind,
      values,
      system,
      components,
      label,
      element_type: elementType,
      conceptual,
      updated_at: new Date().toISOString(),
    }));
  }, [draftKey, typologyKey, interventionKind, values, system, components, label, elementType, conceptual, status]);

  const touch = () => setStatus((current) => (current === "guardando" ? current : "sucio"));

  const chooseTypology = (key) => {
    const nextFields = fieldsForTypology(key).fields;
    setValues(pruneValues(nextFields, { ...emptyValues(nextFields), ...values }));
    setTypologyKey(key);
    setInterventionKind("");
    setSystem(null);
    setComponents([]);
    if (!element && ELEMENT_TYPE_BY_TYPOLOGY[key]) setElementType(ELEMENT_TYPE_BY_TYPOLOGY[key]);
    touch();
  };

  const setValue = (fieldKey, value) => {
    setValues((current) => ({ ...current, [fieldKey]: value }));
    touch();
  };

  const warnings = coherenceWarnings(fields, values);
  const chooseWallWork = (kind) => {
    setInterventionKind(kind);
    setValues((previous) => ({ ...emptyValues(fieldsForIntervention(typologyKey, kind).fields), ...previous }));
    touch();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    const missing = conceptual || contextual ? [] : missingRequired(fields, values);
    if (missing.length) {
      setError(`Completa los campos obligatorios: ${missing.map((field) => field.label).join(", ")}.`);
      setStatus("error");
      return;
    }

    const region = regions[regionIndex] || regions[0];
    if (!region) {
      setError("Marca primero la zona sobre la fotografía.");
      setStatus("error");
      return;
    }

    // Si se edita sin mover la marca, se conserva la geometría guardada.
    const storedRegion = Number(element?.technical_meta?.region_index);
    const keepGeometry = !contextual && element?.geometry
      && Number.isInteger(storedRegion)
      && storedRegion === Number(regionIndex);

    const measurements = conceptual ? [] : measurementsFromValues(fields, values);
    const visibleMeasurements = contextual || isClosingOpening
      ? measurementsFromValues(fields, values).filter(({ value }) => value > 0)
      : measurements;
    const editableMeasureKeys = new Set(fields.filter((field) => field.type === FIELD_TYPES.MEDIDA).map((field) => field.key));
    const workMeasurements = contextual
      ? [...visibleMeasurements, ...(element?.measurements || []).filter((measure) => !editableMeasureKeys.has(measure.key))]
      : visibleMeasurements;
    const measurementPending = contextual ? !workMeasurements.length : isClosingOpening ? workMeasurements.length < 3 : conceptual;
    const meta = conceptual
      ? { measurement_pending: true, configuration_status: "conceptual" }
      : { ...technicalMetaFromValues(fields, values), measurement_pending: false, configuration_status: "detallada" };
    if (isClosingOpening) {
      for (const field of fields) {
        if (field.type !== FIELD_TYPES.MEDIDA) meta[field.key] = values[field.key] || "";
      }
      meta.measurement_pending = measurementPending;
      meta.configuration_status = measurementPending ? "conceptual" : "detallada";
    }
    if (contextual) {
      for (const [key, value] of Object.entries(element?.technical_meta || {})) {
        if (!(key in meta)) meta[key] = value;
      }
      meta.visual_material = visualMaterial.trim();
      meta.acabado = visualFinish.trim();
      if (typologyKey === "barra") meta.almacenamiento = values.almacenamiento || "";
      meta.measurement_pending = measurementPending;
      meta.configuration_status = measurementPending ? "conceptual" : "detallada";
    }
    meta.intervention_kind = canChooseWallWork ? interventionKind : "";
    meta.intervention_type = region.type === "conservar" ? "" : region.type;
    const useCatalog = contextual || !conceptual || isClosingOpening;
    const derivedSource = workMeasurements.some((item) => item.source === "calibrada")
      ? "calibrada"
      : (workMeasurements.length ? "declarada" : "sin_escala");

    setStatus("guardando");
    try {
      await onSubmit({
        elementId: element?.id || "",
        regionIndex: Number(regionIndex) || 0,
        geometry: keepGeometry
          ? { shape: element.geometry.shape, points: element.geometry.points || [] }
          : { shape: region.shape, points: region.points || [] },
        elementType,
        label: label || (isClosingOpening ? "Cierre de vano" : region.label) || "",
        typologyKey,
        componentKey: useCatalog ? (components[0]?.component_key || "") : "",
        systemKey: useCatalog ? (system?.key || "") : "",
        systemLabel: useCatalog ? (system?.label || "") : "",
        appearsStage: Number(appearsStage) || 1,
        closesStage: Number(closesStage) || 0,
        measurementSource: derivedSource,
        measurements: workMeasurements,
        technicalMeta: {
          ...meta,
          ...(isClosingOpening ? { system: {}, components: [] } : {}),
          ...(useCatalog && system
            ? {
              system: {
                id: system.id || "",
                key: system.key,
                label: system.label || "",
                version: system.version || null,
              },
            }
            : {}),
          ...(useCatalog && components.length
            ? {
              components: components.map((item) => ({
                component_key: item.component_key,
                required: typeof item.required === "boolean" ? item.required : null,
                system_id: item.system_id || system?.id || "",
              })),
            }
            : {}),
        },
      });
      if (draftKey) window.localStorage.removeItem(draftKey);
      setRecovered(false);
      setStatus("guardado");
      window.setTimeout(() => onSaved?.(), 600);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo guardar el elemento.");
      setStatus("error");
    }
  };

  const saving = busy || status === "guardando";
  const statusUi = STATUS_UI[status] || STATUS_UI.borrador;

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-300 border-t-4 border-t-[#013144] bg-white p-4">
      {!contextual && <div className="flex items-center justify-between gap-2">
        <p className="text-base font-extrabold text-[#013144]">
          {isClosingOpening ? "Ficha de cierre de vano" : element ? `Editar ${element.element_code || "elemento"}` : "Ficha del trabajo"}
        </p>
        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${statusUi.cls}`}>
          {statusUi.label}
        </span>
      </div>}

      {recovered && (
        <p className="text-[9px] leading-snug text-[#013144] bg-[#E8F1F5] border border-[#013144]/20 rounded-lg p-1.5">
          Borrador recuperado del navegador. Se reemplaza por el registro guardado al confirmar.
        </p>
      )}

      {!contextual && <div>
        <label className={labelCls} htmlFor="el-region">Marca de la fotografía</label>
        <select
          id="el-region"
          value={regionIndex}
          onChange={(e) => { setRegionIndex(e.target.value); touch(); }}
          className={fieldCls}
        >
          {regions.map((region, index) => (
            <option key={index} value={index}>
              Marca {index + 1} · {REGION_LABEL[region.type] || region.type}{region.label ? ` · ${region.label}` : ""}
            </option>
          ))}
        </select>
      </div>}

      {(!contextual || !initialTypology) && <div>
        <p className={labelCls}>Tipología</p>
        <TypologyPicker value={typologyKey} onChange={chooseTypology} disabled={saving} />
        {!!typologyKey && generic && (
          <p className="text-[9px] leading-snug text-amber-800 mt-1">
            Esta tipología todavía no tiene campos propios: se usan los genéricos.
          </p>
        )}
        {!typologyKey && (
          <p className="text-[9px] leading-snug text-gray-500 mt-1">
            Sin tipología el elemento se guarda solo con nombre y etapas.
          </p>
        )}
      </div>}

      {canChooseWallWork && (
        <div>
          <label htmlFor="el-wall-work" className="mb-1 block text-sm font-semibold text-[#013144]">Trabajo en el muro</label>
          <select id="el-wall-work" value={interventionKind} onChange={(event) => chooseWallWork(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-base">
            <option value="">Seleccionar trabajo</option>
            <option value="cerrar_vano">Cerrar un hueco existente</option>
            <option value="muro_nuevo">Construir un muro divisorio</option>
          </select>
        </div>
      )}

      {contextual ? (
        <div className="space-y-3">
          <label className="block space-y-1 text-sm font-semibold text-[#013144]"><span>Material</span>
            <input value={visualMaterial} onChange={(event) => setVisualMaterial(event.target.value)} className={contextualField} />
          </label>
          <label className="block space-y-1 text-sm font-semibold text-[#013144]"><span>Acabado</span>
            <input value={visualFinish} onChange={(event) => setVisualFinish(event.target.value)} className={contextualField} />
          </label>
          {typologyKey === "barra" && <FieldGroup fields={fields.filter(({ key }) => key === "almacenamiento")}
            values={values} onChange={setValue} idPrefix="el-funcion" showMeasureMetadata={false} />}
          <p className="text-sm font-semibold text-[#013144]">Medidas opcionales</p>
          <FieldGroup fields={fields.filter((field) => field.type === FIELD_TYPES.MEDIDA).map((field) => ({ ...field, required: false }))}
            values={values} onChange={setValue} idPrefix="el-medida" showMeasureMetadata={false} />
          {!!typologyKey && <details className="text-sm text-slate-700">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-[#013144]">
              {system?.label || "Sistema constructivo compatible"}
            </summary>
            <SystemPicker typologyKey={typologyKey} useScope={values.uso_previsto || ""} system={system}
              onSystemChange={(next) => { setSystem(next); touch(); }} components={components}
              onComponentsChange={(next) => { setComponents(next); touch(); }} />
          </details>}
        </div>
      ) : isClosingOpening ? (
        <section className="space-y-3 border-t border-slate-200 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#013144]">Medidas y acabado</h3>
            <button type="button" aria-expanded={showTechnical} onClick={() => setShowTechnical(!showTechnical)}
              className="min-h-11 text-sm font-semibold text-[#013144] underline underline-offset-4">
              {showTechnical ? "Ocultar datos técnicos" : "Datos técnicos"}
            </button>
          </div>
          <p className="text-sm text-slate-600">Si todavía no tienes medidas, puedes completar el levantamiento más adelante.</p>
          <FieldGroup fields={fields} values={values} onChange={setValue} idPrefix="el" showMeasureMetadata={showTechnical} />
        </section>
      ) : <div className="space-y-2 rounded-xl border border-[#B7D6DD] bg-white p-3">
        <p className="text-xs font-extrabold text-[#013144]">¿Tienes medidas?</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setConceptual(true); touch(); }} className={`rounded-lg border p-2 text-xs font-bold ${conceptual ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}>No, por ahora</button>
          <button type="button" onClick={() => { setConceptual(false); touch(); }} className={`rounded-lg border p-2 text-xs font-bold ${!conceptual ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}>Sí, las tengo</button>
        </div>
        {conceptual && <p className="text-[11px] text-gray-600">Se guardará un borrador visual con medidas pendientes, sin inventar dimensiones ni calcular materiales. Podrás completarlas más adelante.</p>}
      </div>}
      {!contextual && !isClosingOpening && !conceptual && fields.length > 0 && (
        <FieldGroup fields={fields} values={values} onChange={setValue} idPrefix="el" dense />
      )}

      {!contextual && !conceptual && warnings.map((warning) => (
        <p key={warning} className="text-[9px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-1.5">
          {warning} No bloquea el guardado.
        </p>
      ))}

      {!contextual && ((isClosingOpening && showTechnical) || (!isClosingOpening && !conceptual)) && <SystemPicker
        typologyKey={typologyKey}
        useScope={values.uso_previsto || ""}
        system={system}
        onSystemChange={(next) => { setSystem(next); touch(); }}
        components={components}
        onComponentsChange={(next) => { setComponents(next); touch(); }}
      />}

      <div className={isClosingOpening ? "" : "grid grid-cols-2 gap-2"}>
        {!contextual && !isClosingOpening && <div>
          <label className={labelCls} htmlFor="el-type">Tipo de elemento</label>
          <select
            id="el-type"
            value={elementType}
            onChange={(e) => { setElementType(e.target.value); touch(); }}
            className={contextual ? contextualField : fieldCls}
          >
            {ELEMENT_TYPES.map((type) => <option key={type.key} value={type.key}>{type.label}</option>)}
          </select>
        </div>}
        <div>
          <label className={labelCls} htmlFor="el-label">Nombre (opcional)</label>
          <input
            id="el-label"
            value={label}
            onChange={(e) => { setLabel(e.target.value); touch(); }}
            placeholder={isClosingOpening ? "Ej. Hueco de la entrada" : "Ej. Tocador de la recámara"}
            className={fieldCls}
          />
        </div>
      </div>

      {!contextual && (!isClosingOpening || showTechnical) && <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="el-appears">Aparece en etapa</label>
          <input
            id="el-appears"
            type="number"
            min="1"
            max="20"
            value={appearsStage}
            onChange={(e) => { setAppearsStage(e.target.value); touch(); }}
            className={fieldCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="el-closes">Se oculta en etapa</label>
          <input
            id="el-closes"
            type="number"
            min="0"
            max="20"
            value={closesStage}
            onChange={(e) => { setClosesStage(e.target.value); touch(); }}
            className={fieldCls}
          />
          <p className="text-[9px] text-gray-400 mt-0.5">0 = permanece hasta el final</p>
        </div>
      </div>}

      {error && (
        <p className="text-[10px] leading-snug text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">{error}</p>
      )}

      {status === "guardado" && !error && (
        <p className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-800">
          <CheckCircle2 className="w-3 h-3" /> Configuración guardada en el elemento.
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="flex-1 py-2 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-600 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {saving ? "Guardando…" : (contextual ? "Guardar propiedades" : isClosingOpening ? "Guardar trabajo" : conceptual ? "Guardar propuesta sin medidas" : "Guardar elemento")}
        </button>
      </div>
    </form>
  );
}

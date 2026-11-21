import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Plus, Save, ShieldCheck } from "lucide-react";
import StageRowEditor from "./StageRowEditor";
import ElementRowEditor from "./ElementRowEditor";
import { newStage, newElement, statusStyle } from "@/lib/constructionSystems";

const fieldCls = "w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white";
const labelCls = "block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1";

// Editor de una versión del sistema constructivo. Un borrador es editable;
// una versión publicada solo se consulta o se duplica.
export default function SystemEditor({ detail, isNew, busy, onSave, onPublish, onDuplicate, onArchive, conflict, onReload }) {
  const system = detail?.system || null;
  const readOnly = !isNew && system?.status !== "borrador";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [stages, setStages] = useState([]);
  const [elements, setElements] = useState([]);

  useEffect(() => {
    if (isNew || !system) {
      setName("");
      setDescription("");
      setNotes("");
      setStages([newStage(0), newStage(1)]);
      setElements([]);
      return;
    }
    setName(system.name || "");
    setDescription(system.description || "");
    setNotes(system.notes || "");
    setStages((detail?.stages || []).map((s) => ({
      stage_key: s.stage_key || "",
      stage_name: s.stage_name || "",
      stage_description: s.stage_description || "",
      operation: s.operation || "construct",
      prompt_hint: s.prompt_hint || "",
      optional: !!s.optional,
      requires: s.requires || [],
      optional_requires: s.optional_requires || [],
    })));
    setElements((detail?.elements || []).map((e) => ({
      element_key: e.element_key || "",
      element_type: e.element_type || "otro",
      label: e.label || "",
      appears_stage_key: e.appears_stage_key || "",
      partial_stage_key: e.partial_stage_key || "",
      closes_stage_key: e.closes_stage_key || "",
      removed_stage_key: e.removed_stage_key || "",
      material_default: e.material_default || "",
      relations: e.relations || [],
    })));
  }, [system?.id, system?.status, isNew]);

  const stageOptions = useMemo(
    () => stages.map((s, i) => ({ key: s.stage_key || `etapa_${i + 1}`, label: `${i + 1}. ${s.stage_name || "Sin nombre"}` })),
    [stages],
  );
  const elementKeys = useMemo(() => elements.map((e) => e.element_key).filter(Boolean), [elements]);
  const validation = detail?.validation || null;
  const status = statusStyle(system?.status || "borrador");

  const moveStage = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setStages(next);
  };

  const removeStage = (index) => {
    const removedKey = stages[index]?.stage_key;
    setStages(stages.filter((_, i) => i !== index).map((s) => ({
      ...s,
      requires: (s.requires || []).filter((k) => k !== removedKey),
    })));
  };

  const submit = () => {
    onSave({
      system_id: system?.id || "",
      // Revisión que este editor vio: si otro administrador guardó antes, el
      // backend devuelve el conflicto en lugar de sobrescribir las etapas.
      expected_revision: isNew ? null : Number(system?.edit_revision) || 0,
      system: {
        name,
        description,
        notes,
        family_key: system?.family_key || "",
        system_key: system?.system_key || "",
      },
      stages,
      elements,
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Sistema constructivo</p>
          <h2 className="text-base font-extrabold text-gray-900 leading-tight truncate">
            {isNew ? "Nuevo sistema" : name || "Sin nombre"}
          </h2>
          {!isNew && (
            <p className="text-[10px] text-gray-500">
              {system?.family_key} · versión {system?.version}
              {readOnly ? " · solo lectura" : " · borrador editable"}
            </p>
          )}
        </div>
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0" style={{ color: status.color, backgroundColor: status.bg }}>
          {isNew ? "Nuevo" : status.label}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="sys-name">Nombre</label>
          <input id="sys-name" value={name} onChange={(e) => setName(e.target.value)} disabled={readOnly} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="sys-desc">Descripción</label>
          <input id="sys-desc" value={description} onChange={(e) => setDescription(e.target.value)} disabled={readOnly} className={fieldCls} />
        </div>
      </div>

      <div>
        <label className={labelCls} htmlFor="sys-notes">Notas internas</label>
        <input id="sys-notes" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={readOnly} className={fieldCls} />
      </div>

      {conflict && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 space-y-1">
          <p className="flex items-center gap-1.5 text-[10px] font-bold text-red-800">
            <ShieldCheck className="w-3.5 h-3.5" /> Otro administrador guardó este borrador
          </p>
          <p className="text-[9px] leading-snug text-red-700">
            No se modificaron las etapas. Lo que hay guardado ahora:
            {" "}{conflict.current?.stages_count || 0} etapas y {conflict.current?.elements_count || 0} elementos
            {conflict.last_edit_by_name ? ` · ${conflict.last_edit_by_name}` : ""}.
            Lo que intentabas guardar: {conflict.incoming?.stages_count || 0} etapas y {conflict.incoming?.elements_count || 0} elementos.
          </p>
          {onReload && (
            <button
              type="button"
              onClick={onReload}
              className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold border border-red-300 text-red-800"
            >
              Cargar la versión guardada
            </button>
          )}
        </div>
      )}

      {validation && (
        <div className={`rounded-xl border p-2.5 text-[10px] leading-snug ${validation.ok ? "bg-green-50 border-green-200 text-green-800" : "bg-amber-50 border-amber-200 text-amber-900"}`}>
          {validation.ok ? (
            <p className="flex items-center gap-1.5 font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> Dependencias y reglas de estado válidas</p>
          ) : (
            <>
              <p className="flex items-center gap-1.5 font-bold mb-1"><ShieldCheck className="w-3.5 h-3.5" /> Revisa antes de publicar</p>
              {(validation.stage_errors || []).map((e, i) => <p key={`s-${i}`}>· {e.message}</p>)}
              {(validation.element_errors || []).map((e, i) => <p key={`e-${i}`}>· {e.message}</p>)}
            </>
          )}
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Etapas ({stages.length})</p>
          <button
            type="button"
            onClick={() => setStages([...stages, newStage(stages.length)])}
            disabled={readOnly}
            className="flex items-center gap-1 text-[10px] font-bold text-[#013144] disabled:opacity-40"
          >
            <Plus className="w-3 h-3" /> Agregar etapa
          </button>
        </div>
        <div className="space-y-2">
          {stages.map((stage, index) => (
            <StageRowEditor
              key={index}
              stage={stage}
              index={index}
              otherKeys={stages.filter((_, i) => i !== index).map((s, i) => s.stage_key || `etapa_${i + 1}`)}
              disabled={readOnly}
              onChange={(next) => setStages(stages.map((s, i) => (i === index ? next : s)))}
              onMove={moveStage}
              onRemove={removeStage}
            />
          ))}
          {stages.length === 0 && <p className="text-[10px] text-gray-500">El sistema necesita al menos una etapa.</p>}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Elementos ({elements.length})</p>
          <button
            type="button"
            onClick={() => setElements([...elements, newElement(elements.length, stageOptions.map((s) => s.key))])}
            disabled={readOnly}
            className="flex items-center gap-1 text-[10px] font-bold text-[#013144] disabled:opacity-40"
          >
            <Plus className="w-3 h-3" /> Agregar elemento
          </button>
        </div>
        <div className="space-y-2">
          {elements.map((element, index) => (
            <ElementRowEditor
              key={index}
              element={element}
              index={index}
              stageOptions={stageOptions}
              elementKeys={elementKeys}
              disabled={readOnly}
              onChange={(next) => setElements(elements.map((e, i) => (i === index ? next : e)))}
              onRemove={(i) => setElements(elements.filter((_, idx) => idx !== i))}
            />
          ))}
          {elements.length === 0 && <p className="text-[10px] text-gray-500">Opcional: sin elementos, las etapas solo describen el avance.</p>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {!readOnly && (
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#013144" }}
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Guardar borrador
          </button>
        )}
        {!isNew && system?.status === "borrador" && (
          <button
            type="button"
            onClick={() => onPublish(system.id)}
            disabled={busy}
            className="px-3 py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#2E9E5B" }}
          >
            Publicar versión
          </button>
        )}
        {!isNew && (
          <>
            <button
              type="button"
              onClick={() => onDuplicate(system.id)}
              disabled={busy}
              className="px-3 py-2.5 rounded-xl text-xs font-bold border border-gray-200 text-gray-700 disabled:opacity-50"
            >
              Duplicar
            </button>
            {system?.status !== "archivado" && (
              <button
                type="button"
                onClick={() => onArchive(system.id)}
                disabled={busy}
                className="px-3 py-2.5 rounded-xl text-xs font-bold border border-gray-200 text-gray-500 disabled:opacity-50"
              >
                Archivar
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
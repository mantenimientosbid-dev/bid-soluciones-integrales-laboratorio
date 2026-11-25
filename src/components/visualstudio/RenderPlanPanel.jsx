import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Ban, Check, ChevronDown, ChevronUp, Loader2, RefreshCw, Sparkles, X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import RenderPlanDiagnostics from "./RenderPlanDiagnostics";
import ExecutePlanDialog from "./ExecutePlanDialog";
import EnvironmentBadge from "./EnvironmentBadge";

// Panel de generación por RenderPlan.
//
// No genera imágenes: compila planes, muestra el presupuesto y guarda el plan
// listo para ejecutar. La ejecución real se habilita en una prueba autorizada y
// vive en visualStudioEtapas, nunca aquí.

const PROVIDER_LABELS = {
  base44_native: "Base44",
  replicate_api: "Replicate",
  comfyui_self_hosted: "ComfyUI",
};

const EXECUTION_STYLE = {
  planificado: { label: "Plan listo", className: "bg-slate-100 text-slate-700" },
  desactualizado: { label: "Desactualizado", className: "bg-amber-100 text-amber-800" },
  completado: { label: "Generado", className: "bg-emerald-100 text-emerald-800" },
  ejecutando: { label: "Generando", className: "bg-blue-100 text-blue-800" },
  en_cola: { label: "En cola", className: "bg-blue-100 text-blue-800" },
  error: { label: "Error", className: "bg-red-100 text-red-800" },
  cancelado: { label: "Cancelado", className: "bg-gray-100 text-gray-600" },
};

const APPROVAL_STYLE = {
  aprobada: "bg-emerald-600 text-white",
  rechazada: "bg-red-600 text-white",
  ajustes: "bg-amber-500 text-white",
  pendiente: "bg-white text-gray-600 border border-gray-200",
};

const CHANGE_OPTIONS = [
  { value: "acabado", label: "Acabado de un elemento" },
  { value: "material", label: "Material de un elemento" },
  { value: "geometria", label: "Geometría de un elemento" },
  { value: "dimensiones", label: "Dimensiones declaradas" },
  { value: "posicion", label: "Posición en la escena" },
  { value: "escena", label: "Toda la escena" },
  { value: "imagen_referencia", label: "Fotografía de referencia" },
  { value: "etapa", label: "Definición de una etapa" },
];

export default function RenderPlanPanel({
  sessionId, session, activeImage, finalVariant, scopedSequenceId,
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState([]);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expanded, setExpanded] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState(null);
  const [approveReason, setApproveReason] = useState("");
  const [changeType, setChangeType] = useState("acabado");
  const [changeElement, setChangeElement] = useState("");
  const [changeStage, setChangeStage] = useState("");
  const [invalidation, setInvalidation] = useState(null);
  const [executeTarget, setExecuteTarget] = useState(null);

  const { data: sequences = [] } = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId,
  });
  const sequence = scopedSequenceId
    ? sequences.find((item) => item.id === scopedSequenceId) || null
    : sequences[0] || null;

  // La escena se consulta por sí misma: su existencia no depende de que exista
  // un plan. Un plan puede no estar calculado y la escena ya existir.
  const { data: sceneRows = [] } = useQuery({
    queryKey: ["visual-scenes", sessionId],
    queryFn: () => base44.entities.VisualScene.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId,
  });
  const sceneRow = useMemo(() => {
    const list = sceneRows || [];
    const forImage = activeImage ? list.filter((s) => s.source_image_id === activeImage.id) : [];
    return forImage[0] || (!scopedSequenceId ? list[0] : null) || null;
  }, [sceneRows, activeImage, scopedSequenceId]);

  const { data: sceneElementRows = [] } = useQuery({
    queryKey: ["scene-elements", sceneRow?.id],
    queryFn: () => base44.entities.BuildingElement.filter({ visual_scene_id: sceneRow.id, is_deleted: { $ne: true } }, "created_date"),
    enabled: !!sceneRow?.id,
  });

  const { data: stages = [] } = useQuery({
    queryKey: ["visual-stages", sequence?.id],
    queryFn: () => base44.entities.VisualStage.filter({ stage_sequence_id: sequence.id }, "stage_order"),
    enabled: !!sequence?.id,
  });
  const ordered = useMemo(
    () => (stages || []).slice().sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0)),
    [stages],
  );

  const { data: planData } = useQuery({
    queryKey: ["render-plans", sequence?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke("renderPlanEngine", {
        action: "list",
        session_id: sessionId,
        sequence_id: sequence.id,
      });
      return res?.data ?? res;
    },
    enabled: !!sequence?.id,
  });
  const { data: quotaData } = useQuery({
    queryKey: ["usage-quota"],
    queryFn: async () => {
      const res = await base44.functions.invoke("renderPlanExecute", { action: "quota" });
      return res?.data ?? res;
    },
    staleTime: 15000,
  });
  const quota = quotaData?.quota || null;

  const plans = planData?.plans || [];
  const planByStage = useMemo(() => {
    const map = {};
    plans.forEach((plan) => { map[plan.stage_id] = plan; });
    return map;
  }, [plans]);

  useEffect(() => {
    setSelected(ordered.map((stage) => stage.id));
  }, [ordered.map((stage) => stage.id).join(",")]);

  const elements = useMemo(() => {
    const map = new Map();
    plans.forEach((plan) => {
      [plan.visible_elements, plan.concealed_elements, plan.removed_elements, plan.physically_installed_elements]
        .forEach((list) => (list || []).forEach((item) => {
          if (item.id) map.set(item.id, { id: item.id, label: item.label || item.key });
        }));
    });
    return [...map.values()];
  }, [plans]);

  const toggle = (stageId) => {
    setSelected((current) => (current.includes(stageId)
      ? current.filter((id) => id !== stageId)
      : [...current, stageId]));
    setPreview(null);
  };

  const call = async (payload, label) => {
    setBusy(label);
    setError("");
    setNotice("");
    try {
      const res = await base44.functions.invoke("renderPlanEngine", { ...payload, session_id: sessionId });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      return data;
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo completar la operación.");
      return null;
    } finally {
      setBusy("");
    }
  };

  const handleCompile = async () => {
    if (!sequence) return;
    if (!selected.length) { setError("Elige al menos una etapa."); return; }
    const data = await call({
      action: "plan_stages",
      sequence_id: sequence.id,
      stage_ids: selected,
      persist: false,
    }, "compile");
    if (data) setPreview(data);
  };

  const handlePrepare = async () => {
    const data = await call({
      action: "plan_stages",
      sequence_id: sequence.id,
      stage_ids: selected,
      persist: true,
    }, "persist");
    if (!data) return;
    setConfirmOpen(false);
    setPreview(data);
    setNotice(data.execution_note || "Planes guardados.");
    queryClient.invalidateQueries({ queryKey: ["render-plans", sequence?.id] });
  };

  const handleApprove = async (decision) => {
    if (!approveTarget) return;
    const res = await call({
      action: "approve",
      plan_id: approveTarget.id,
      decision,
      reason: approveReason,
    }, "approve");
    if (res) {
      setApproveTarget(null);
      setApproveReason("");
      setNotice(`Plan marcado como ${decision}.`);
      queryClient.invalidateQueries({ queryKey: ["render-plans", sequence?.id] });
    }
  };

  const handleReviewInvalidation = async (apply) => {
    if (!sequence) return;
    const change = { type: changeType };
    if (!["escena", "imagen_referencia", "etapa"].includes(changeType)) change.element_id = changeElement;
    if (changeType === "etapa") change.stage_key = changeStage;
    const data = await call({
      action: "invalidate",
      sequence_id: sequence.id,
      change,
      apply,
      reason: `Cambio de ${changeType}`,
    }, apply ? "apply" : "review");
    if (data) {
      setInvalidation(data);
      if (apply) {
        queryClient.invalidateQueries({ queryKey: ["render-plans", sequence?.id] });
        queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
        setNotice(data.applied_note || "Marcas aplicadas.");
      }
    }
  };

  const outdated = plans.filter((plan) => plan.execution_status === "desactualizado").length;
  // La escena real manda: se distingue "sin escena" de "escena sin elementos" y
  // de "escena sin plan". El plan solo añade el estado del cálculo.
  const planScene = planData?.scene || preview?.scene || null;
  const sceneElementCount = (sceneElementRows || []).length;
  const sceneInfo = !sceneRow
    ? { label: "sin escena creada", detail: "Todavía no se preparó la escena de esta sesión." }
    : sceneElementCount === 0
      ? { label: `v${Number(sceneRow.version) || 1} · sin elementos`, detail: "La escena existe pero no tiene componentes." }
      : { label: `v${Number(sceneRow.version) || 1} · ${sceneElementCount} elemento(s)`, detail: "" };
  const planInfo = plans.length
    ? `${plans.length} plan(es)${outdated ? ` · ${outdated} desactualizado(s)` : ""}`
    : "sin plan calculado";
  const scenePlanLink = sceneRow && !plans.length
    ? "Escena sin plan calculado"
    : planScene ? "Escena vinculada a un plan" : "";
  const systemInfo = sequence?.system_id
    ? `${sequence.system_label || sequence.system_key || "Sistema"}${sequence.system_version ? ` · v${sequence.system_version}` : ""}`
    : "biblioteca heredada";

  if (!sequence) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <Sparkles className="w-3.5 h-3.5" /> Plan de render
        </p>
        <p className="text-[10px] text-gray-500 mt-1">
          Crea primero la secuencia de etapas para poder planificar sus renders.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <Sparkles className="w-3.5 h-3.5" /> Plan de render
        </p>
        <p className="text-[10px] text-gray-500 mt-1">
          Cada etapa se planifica desde la escena y sus elementos, no solo desde un prompt.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="rounded-lg bg-[#F8FAFC] border border-gray-200 p-2">
          <p className="font-bold text-gray-500 uppercase tracking-wider text-[9px]">Escena</p>
          <p className="text-gray-800">{sceneInfo.label}</p>
          {sceneRow?.sync_status && <p className="text-gray-500">Sincronización: {sceneRow.sync_status}</p>}
          {sceneInfo.detail && <p className="text-gray-500 leading-snug">{sceneInfo.detail}</p>}
          {scenePlanLink && <p className="text-gray-500 leading-snug">{scenePlanLink}</p>}
        </div>
        <div className="rounded-lg bg-[#F8FAFC] border border-gray-200 p-2">
          <p className="font-bold text-gray-500 uppercase tracking-wider text-[9px]">Sistema</p>
          <p className="text-gray-800">{systemInfo}</p>
          <p className="text-gray-500">{planInfo}</p>
        </div>
      </div>

      {quota && (
        <p className="text-[10px] text-gray-600">
          {quota.period_exists === false ? (
            <>Cuota del mes: <strong>sin periodo abierto</strong></>
          ) : (
            <>
              Cuota del mes: <strong>{quota.used}</strong> de <strong>{quota.max}</strong>
              {quota.available === null ? " · sin tope" : ` · ${quota.available} disponible(s)`}
            </>
          )}
          <EnvironmentBadge className="ml-1 align-middle" />
          {quota.paused ? " · generación pausada" : ""}
        </p>
      )}

      {!activeImage && (
        <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          Sube una fotografía antes de planificar: el plan necesita la imagen base y la máscara.
        </p>
      )}
      {!finalVariant && (
        <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          La secuencia se vincula a una propuesta final. Genera primero la visualización final.
        </p>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Etapas a planificar</p>
          <button
            type="button"
            onClick={() => setSelected(selected.length === ordered.length ? [] : ordered.map((s) => s.id))}
            className="text-[10px] font-bold text-[#013144]"
          >
            {selected.length === ordered.length ? "Ninguna" : "Todas"}
          </button>
        </div>
        <div className="space-y-1">
          {ordered.map((stage) => {
            const plan = planByStage[stage.id];
            const style = EXECUTION_STYLE[plan?.execution_status] || null;
            return (
              <label
                key={stage.id}
                className="flex items-center gap-2 rounded-lg border border-gray-200 px-2 py-1.5 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(stage.id)}
                  onChange={() => toggle(stage.id)}
                  className="w-3.5 h-3.5 accent-[#013144]"
                />
                <span className="text-[10px] font-bold text-gray-700 shrink-0">E{stage.stage_order}</span>
                <span className="text-[10px] text-gray-700 truncate flex-1">{stage.stage_name}</span>
                <span className="text-[9px] text-gray-400 shrink-0">{stage.operation}</span>
                {style && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold shrink-0 ${style.className}`}>
                    {style.label}
                  </span>
                )}
              </label>
            );
          })}
        </div>
        <p className="text-[9px] text-gray-500 mt-1">
          {selected.length} de {ordered.length} etapa(s) seleccionadas. No se genera nada al planificar.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={handleCompile}
          disabled={!!busy || !selected.length}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-gray-200 text-[#013144] disabled:opacity-50"
        >
          {busy === "compile" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          Calcular plan
        </button>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          disabled={!!busy || !preview || preview.blocked}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          <Sparkles className="w-3.5 h-3.5" /> Generar seleccionadas
        </button>
      </div>

      {error && <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[10px] text-red-700">{error}</div>}
      {notice && <div className="rounded-xl bg-green-50 border border-green-200 p-2.5 text-[10px] text-green-800">{notice}</div>}

      {preview && (
        <div className="rounded-xl border border-gray-200 p-2.5 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Presupuesto de la selección</p>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-gray-700">
            <p><strong>{preview.requested}</strong> etapa(s) · <strong>{preview.compiled}</strong> plan(es)</p>
            <p>
              {Object.entries(preview.budget?.by_provider || {})
                .map(([provider, count]) => `${PROVIDER_LABELS[provider] || provider} (${count})`)
                .join(" · ") || "sin proveedor"}
            </p>
            <p>
              Costo estimado: {preview.budget?.estimated_total ? `${preview.budget.estimated_total} USD` : "no disponible"}
            </p>
            <p>
              Cuota restante: {preview.budget?.quota_remaining === null ? "sin tope" : preview.budget?.quota_remaining}
            </p>
          </div>
          {(preview.budget?.warnings || []).map((warning, index) => (
            <p key={index} className="text-[9px] leading-snug text-amber-800">· {warning}</p>
          ))}
          {preview.blocked && (
            <p className="text-[10px] font-bold text-red-700">
              {preview.blocked_reason || "La selección excede un límite configurado."}
            </p>
          )}
          {(preview.failures || []).map((failure) => (
            <div key={failure.stage_id} className="rounded-lg bg-red-50 border border-red-200 p-2">
              <p className="text-[10px] font-bold text-red-700">
                Etapa {failure.stage_order}: {failure.stage_name}
              </p>
              {(failure.errors || []).map((issue, index) => (
                <p key={index} className="text-[9px] leading-snug text-red-700">· {issue.message}</p>
              ))}
            </div>
          ))}
          {(preview.plans || []).map((plan) => (
            <div key={plan.render_plan_id} className="rounded-lg border border-gray-200 p-2">
              <button
                type="button"
                onClick={() => setExpanded(expanded === plan.render_plan_id ? "" : plan.render_plan_id)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <span className="text-[10px] font-bold text-gray-800">
                  E{plan.stage_order} · {plan.stage_name}
                </span>
                <span className="flex items-center gap-1 text-[9px] text-gray-500">
                  {PROVIDER_LABELS[plan.provider_id] || plan.provider_id}
                  {expanded === plan.render_plan_id ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </span>
              </button>
              <p className="text-[9px] text-gray-500 mt-0.5">
                {plan.visible_elements?.length || 0} visibles · {plan.concealed_elements?.length || 0} ocultos · {plan.removed_elements?.length || 0} retirados
              </p>
              {expanded === plan.render_plan_id && <div className="mt-2"><RenderPlanDiagnostics plan={plan} /></div>}
            </div>
          ))}
        </div>
      )}

      {plans.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Planes guardados</p>
          {plans.map((plan) => {
            const style = EXECUTION_STYLE[plan.execution_status] || EXECUTION_STYLE.planificado;
            return (
              <div key={plan.id} className="rounded-lg border border-gray-200 p-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold text-gray-800 truncate">
                    E{plan.stage_order} · {plan.stage_name}
                  </p>
                  <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold shrink-0 ${style.className}`}>
                    {style.label}
                  </span>
                </div>
                <p className="text-[9px] text-gray-500">
                  {PROVIDER_LABELS[plan.provider_id] || plan.provider_id} · {plan.model_id || "modelo sin declarar"} · plan {plan.render_plan_id}
                </p>
                {plan.stale_reason && <p className="text-[9px] text-amber-700">{plan.stale_reason}</p>}
                {plan.last_error && <p className="text-[9px] text-red-700">{plan.last_error}</p>}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExpanded(expanded === plan.id ? "" : plan.id)}
                    className="text-[9px] font-bold text-[#013144] underline"
                  >
                    {expanded === plan.id ? "Ocultar detalle" : "Ver detalle"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setApproveTarget(plan); setApproveReason(""); }}
                    className="text-[9px] font-bold text-[#013144] underline"
                  >
                    Revisar
                  </button>
                  <button
                    type="button"
                    onClick={() => setExecuteTarget(plan)}
                    disabled={["ejecutando", "en_cola", "completado"].includes(plan.execution_status)
                      || (plan.approval_status === "aprobada" && !!plan.result_image_uri)}
                    className="text-[9px] font-bold text-[#013144] underline disabled:opacity-40 disabled:no-underline"
                  >
                    Ejecutar etapa
                  </button>
                  <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold ${APPROVAL_STYLE[plan.approval_status] || APPROVAL_STYLE.pendiente}`}>
                    {plan.approval_status}
                  </span>
                </div>
                {expanded === plan.id && <div className="mt-1"><RenderPlanDiagnostics plan={plan} /></div>}
              </div>
            );
          })}
        </div>
      )}

      {plans.length > 0 && (
        <details className="rounded-xl border border-gray-200 p-2.5">
          <summary className="text-[10px] font-bold uppercase tracking-wider text-gray-400 cursor-pointer">
            Revisar invalidación
          </summary>
          <div className="space-y-1.5 mt-2">
            <select
              value={changeType}
              onChange={(e) => { setChangeType(e.target.value); setInvalidation(null); }}
              className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[10px] text-gray-700 bg-white"
            >
              {CHANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            {["acabado", "material", "geometria", "dimensiones", "posicion"].includes(changeType) && (
              <select
                value={changeElement}
                onChange={(e) => { setChangeElement(e.target.value); setInvalidation(null); }}
                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[10px] text-gray-700 bg-white"
              >
                <option value="">Elige el elemento…</option>
                {elements.map((element) => (
                  <option key={element.id} value={element.id}>{element.label}</option>
                ))}
              </select>
            )}
            {changeType === "etapa" && (
              <select
                value={changeStage}
                onChange={(e) => { setChangeStage(e.target.value); setInvalidation(null); }}
                className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-[10px] text-gray-700 bg-white"
              >
                <option value="">Elige la etapa…</option>
                {ordered.map((stage) => (
                  <option key={stage.id} value={stage.stage_key}>{stage.stage_order} · {stage.stage_name}</option>
                ))}
              </select>
            )}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleReviewInvalidation(false)}
                disabled={!!busy}
                className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold border border-gray-200 text-[#013144] disabled:opacity-50"
              >
                Revisar alcance
              </button>
              <button
                type="button"
                onClick={() => handleReviewInvalidation(true)}
                disabled={!!busy || !invalidation?.affected?.length}
                className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#B45309" }}
              >
                Marcar para regenerar
              </button>
            </div>
            {invalidation && (
              <div className="rounded-lg bg-[#F8FAFC] border border-gray-200 p-2 space-y-0.5">
                {(invalidation.affected || []).map((item) => (
                  <p key={item.render_plan_id} className="text-[9px] text-amber-800">
                    E{item.stage_order} {item.stage_key}: {item.reasons.join(", ")}
                  </p>
                ))}
                {(invalidation.untouched || []).map((item) => (
                  <p key={item.render_plan_id} className="text-[9px] text-gray-500">
                    E{item.stage_order} {item.stage_key}: sin cambios
                  </p>
                ))}
                {(invalidation.reasons || []).map((reason, index) => (
                  <p key={index} className="text-[9px] leading-snug text-gray-500">{reason}</p>
                ))}
              </div>
            )}
          </div>
        </details>
      )}

      <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-gray-200 p-2">
        <AlertTriangle className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
        <p className="text-[10px] leading-snug text-gray-500">
          El plan no garantiza precisión geométrica del motor. Los costos son estimaciones, no importes facturados.
        </p>
      </div>

      <ExecutePlanDialog
        open={!!executeTarget}
        plan={executeTarget}
        quota={quota}
        onClose={() => setExecuteTarget(null)}
        onDone={() => {
          setNotice("Etapa generada: la imagen ya está vinculada al plan y aparece en el timeline.");
          queryClient.invalidateQueries({ queryKey: ["render-plans", sequence?.id] });
          queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
          queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["usage-quota"] });
        }}
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Confirmar generación</DialogTitle></DialogHeader>
          <div className="space-y-2 text-xs text-gray-700">
            <p>
              Se prepararán <strong>{preview?.compiled || 0}</strong> render(s) para {selected.length} etapa(s).
            </p>
            <p>
              Proveedor: {Object.keys(preview?.budget?.by_provider || {}).map((p) => PROVIDER_LABELS[p] || p).join(", ") || "—"}
            </p>
            <p>
              Costo estimado: {preview?.budget?.estimated_total ? `${preview.budget.estimated_total} USD` : "no disponible"}
            </p>
            <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              Se guardará el plan y no se enviará nada al proveedor en este paso. La ejecución real requiere autorización.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 text-gray-600"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handlePrepare}
                disabled={busy === "persist"}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#013144" }}
              >
                {busy === "persist" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Confirmar
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!approveTarget} onOpenChange={(open) => !open && setApproveTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Revisar plan</DialogTitle></DialogHeader>
          {approveTarget && (
            <div className="space-y-2">
              <p className="text-xs text-gray-700">
                E{approveTarget.stage_order} · {approveTarget.stage_name}
              </p>
              <textarea
                value={approveReason}
                onChange={(e) => setApproveReason(e.target.value)}
                placeholder="Motivo de la decisión (queda registrado)"
                className="w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-800"
                rows={3}
              />
              <div className="flex flex-wrap justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApprove("ajustes")}
                  className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold bg-amber-500 text-white"
                >
                  <RefreshCw className="w-3 h-3" /> Pedir ajustes
                </button>
                <button
                  type="button"
                  onClick={() => handleApprove("rechazada")}
                  className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold bg-red-600 text-white"
                >
                  <X className="w-3 h-3" /> Rechazar
                </button>
                <button
                  type="button"
                  onClick={() => handleApprove("aprobada")}
                  disabled={approveTarget.approval_status === "aprobada"}
                  className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold bg-emerald-600 text-white disabled:opacity-50"
                >
                  <Check className="w-3 h-3" /> Aprobar
                </button>
              </div>
              <p className="text-[9px] text-gray-400">
                Un plan aprobado no se reescribe: para cambiarlo se genera otro plan.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

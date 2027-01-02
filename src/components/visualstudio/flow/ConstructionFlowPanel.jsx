import React, { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Layers, Loader2, Wand2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import StageTimeline from "../StageTimeline";
import RenderPlanPanel from "../RenderPlanPanel";
import StageSelection from "./StageSelection";
import GenerateStagesDialog from "./GenerateStagesDialog";
import AdvancedSection from "./AdvancedSection";
import { FLOW_STATUS } from "./labels";
import { ensureStageSequence } from "@/lib/stageSequence";
import { useRenderResume } from "@/hooks/useRenderResume";
import { useDataEnvironment } from "../EnvironmentBadge";
import { registeredConstructionSystem } from "../../../../base44/shared/visualIntervention.js";

const byOrder = (list) => (list || []).slice().sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0));

// Flujo unificado: fotografía → delimitar → BIDAI → resultado final → etapas.
//
// Reutiliza lo que el usuario ya hizo (regiones, variante final, materiales) para
// preparar la escena, los elementos y los planes. Nunca genera imágenes al
// preparar: la generación solo ocurre al pulsar "Generar seleccionadas".
export default function ConstructionFlowPanel({
  sessionId, session, activeImage, regions, finalVariant,
  instructions, materials, preserve, measurements, registeredSystem, workScope,
  sourceUrl, finalUrl, onCompare, onSaveRegions,
}) {
  const queryClient = useQueryClient();
  const [systemKey, setSystemKey] = useState("");
  const [proposal, setProposal] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState([]);
  const [freshStages, setFreshStages] = useState([]);
  const [createdSequenceId, setCreatedSequenceId] = useState("");
  const [generatePlans, setGeneratePlans] = useState([]);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [canAdvanced, setCanAdvanced] = useState(false);
  const [noElements, setNoElements] = useState(false);

  useEffect(() => {
    base44.auth
      .me()
      .then((user) => setCanAdvanced(user?.role === "admin" || user?.role === "arquitecto"))
      .catch(() => setCanAdvanced(false));
  }, []);

  const { data: library } = useQuery({
    queryKey: ["construction-library"],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", { action: "list" });
      return res?.data ?? res;
    },
  });

  const typologyKey = registeredSystem?.typology;
  const { data: systemCatalog, isPending: catalogPending } = useQuery({
    queryKey: ["configurator-catalog", typologyKey, ""],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", {
        action: "configurator_catalog", typology_key: typologyKey, use_scope: "",
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    enabled: !!typologyKey,
  });
  const systems = useMemo(
    () => (library?.systems || [])
      .filter((system) => system.status === "publicado" && system.is_test !== true)
      .filter((system) => !typologyKey || systemCatalog?.compatible?.published?.some((item) => item.id === system.id))
      .map((system) => ({
        key: system.system_key,
        label: system.name,
        systemId: system.id,
        version: Number(system.version) || 1,
        stages: Number(system.stages_count) || 0,
        elements: Number(system.elements_count) || 0,
      })),
    [library, typologyKey, systemCatalog],
  );

  // La elección es siempre explícita: nunca se toma el primer sistema de la
  // lista. Se guarda por entorno, proyecto y sesión, porque el navegador
  // comparte almacenamiento entre Test y Producción y una selección no debe
  // cruzarse. `env` sale del backend verificado: si es desconocido no se guarda
  // nada y tampoco se recuperan claves antiguas sin entorno.
  const { code: envCode } = useDataEnvironment();
  const projectId = session?.visual_project_id || "";
  const photoId = activeImage?.id || "";
  const choiceKey = envCode && envCode !== "unknown" && sessionId && photoId
    ? `bid:visual:system:${envCode}:${projectId}:${workScope}`
    : "";

  useEffect(() => {
    if (!choiceKey) { setSystemKey(""); return; }
    setSystemKey(window.localStorage.getItem(choiceKey) || "");
  }, [choiceKey]);

  const chooseSystem = (key) => {
    setSystemKey(key);
    setProposal(null);
    setPreview(null);
    setNoElements(false);
    if (choiceKey) window.localStorage.setItem(choiceKey, key);
  };

  const fromWork = registeredConstructionSystem(systems, registeredSystem);
  const selectedSystem = fromWork || systems.find((system) => system.key === systemKey) || null;
  // Elegido antes y ya no disponible: archivado, retirado o de prueba.
  const chosenMissing = !!systemKey && !selectedSystem;

  const { data: sequences = [] } = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId,
  });
  const sequence = sequences.find((item) => item.source_image_id === photoId)
    || (session?.active_source_image_id === photoId ? sequences.find((item) => !item.source_image_id) : null)
    || null;
  const sequenceId = sequence?.id || createdSequenceId;
  // Secuencia anterior a las versiones de sistema: se muestra igual, marcada.
  const legacySequence = !!sequence && !sequence.system_id;

  const { data: stages = [] } = useQuery({
    queryKey: ["visual-stages", sequence?.id],
    queryFn: () => base44.entities.VisualStage.filter({ stage_sequence_id: sequence.id }, "stage_order"),
    enabled: !!sequence?.id,
  });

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

  const plansByStage = useMemo(() => {
    const map = {};
    (planData?.plans || []).forEach((plan) => { map[plan.stage_id] = plan; });
    return map;
  }, [planData]);

  // Una etapa que sigue en el motor se resuelve sin recargar la página.
  useRenderResume({
    plans: planData?.plans || [],
    enabled: !!sequence?.id,
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
      queryClient.invalidateQueries({ queryKey: ["render-plans"] });
    },
  });

  const allStages = useMemo(
    () => byOrder(stages.length ? stages : freshStages),
    [stages, freshStages],
  );
  const stageIds = allStages.map((stage) => stage.id).join(",");

  useEffect(() => {
    setSelected(allStages.map((stage) => stage.id));
  }, [stageIds]);

  const legacyStages = allStages.filter(
    (stage) => !plansByStage[stage.id] && (stage.image_uri || stage.image_url),
  );

  const missing = [
    !activeImage && "fotografía",
    !regions?.length && "zona marcada",
    !finalVariant && "propuesta final",
  ].filter(Boolean);

  const status = useMemo(() => {
    if (["preview", "prepare", "compile"].includes(busy)) return FLOW_STATUS.preparando;
    if (preview?.blocked) return FLOW_STATUS.revision;
    if (preview?.compiled > 0) return FLOW_STATUS.listo;
    if (proposal?.proposal?.ambiguities?.length || proposal?.sync?.needs_review) return FLOW_STATUS.revision;
    if (allStages.length) return FLOW_STATUS.disponibles;
    if (finalVariant) return FLOW_STATUS.propuesta;
    return FLOW_STATUS.pendiente;
  }, [busy, preview, proposal, allStages.length, finalVariant]);

  const fail = (e, fallback) => setError(
    e?.response?.data?.detail || e?.response?.data?.error || e?.message || fallback,
  );

  const preparePayload = () => ({
    action: "auto_prepare",
    session_id: sessionId,
    source_image_id: activeImage?.id || "",
    system_key: selectedSystem?.key || "",
    system_id: selectedSystem?.systemId || "",
  });

  const compile = async (seqId, ids) => {
    if (!seqId || !ids?.length) return;
    setBusy("compile");
    try {
      const res = await base44.functions.invoke("renderPlanEngine", {
        action: "plan_stages",
        session_id: sessionId,
        sequence_id: seqId,
        stage_ids: ids,
        persist: false,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      setPreview(data);
    } catch (e) {
      fail(e, "No se pudo calcular el plan.");
    } finally {
      setBusy("");
    }
  };

  const handlePreview = async () => {
    setError("");
    setNotice("");
    if (!selectedSystem) {
      setError("Elige un sistema constructivo para revisar la escena.");
      return;
    }
    if (selectedSystem.elements === 0) {
      // Sin elementos no se crea una escena vacía: solo se ofrecen sus etapas.
      setProposal(null);
      setNoElements(true);
      return;
    }
    setNoElements(false);
    setBusy("preview");
    try {
      await onSaveRegions?.();
      const res = await base44.functions.invoke("visualSceneEngine", preparePayload());
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      setProposal(data);
      if (!data.needs_confirmation && sequenceId) await compile(sequenceId, selected);
    } catch (e) {
      fail(e, "No se pudo revisar la escena.");
    } finally {
      setBusy("");
    }
  };

  const handleConfirm = async () => {
    setError("");
    setNotice("");
    setBusy("prepare");
    try {
      // Con un sistema sin elementos no se prepara escena: solo sus etapas.
      const stagesOnly = !selectedSystem || selectedSystem.elements === 0;
      let data = null;
      if (!stagesOnly) {
        const res = await base44.functions.invoke("visualSceneEngine", { ...preparePayload(), confirm: true });
        data = res?.data ?? res;
        if (data?.error) throw new Error(data.detail || data.error);
        setProposal(data);
      }

      let seqId = sequenceId;
      let created = [];
      if (!seqId) {
        const prepared = await ensureStageSequence({
          sessionId,
          session,
          activeImage,
          regions,
          finalVariant,
          systemKey: selectedSystem?.key || "",
          systemId: selectedSystem?.systemId || "",
          instructions,
          materials,
          preserve,
          measurements,
        });
        seqId = prepared?.sequence?.id || "";
        created = prepared?.stages || [];
        setCreatedSequenceId(seqId);
        setFreshStages(created);
      }

      queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
      queryClient.invalidateQueries({ queryKey: ["render-plans"] });
      queryClient.invalidateQueries({ queryKey: ["visual-scenes", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["scene-elements"] });
      queryClient.invalidateQueries({ queryKey: ["scene-states"] });

      setNoElements(false);
      setNotice(stagesOnly
        ? "Etapas preparadas sin escena: el sistema no declara elementos. No se generó ninguna imagen."
        : (data?.note || "Etapas preparadas. No se generó ninguna imagen."));
      const ids = (created.length ? created : allStages).map((stage) => stage.id);
      await compile(seqId, ids);
    } catch (e) {
      fail(e, "No se pudieron preparar las etapas.");
    } finally {
      setBusy("");
    }
  };

  const handleGenerate = async () => {
    if (!sequenceId) {
      setError("Prepara las etapas antes de generar.");
      return;
    }
    setError("");
    setNotice("");
    setBusy("generate");
    try {
      const res = await base44.functions.invoke("renderPlanEngine", {
        action: "plan_stages",
        session_id: sessionId,
        sequence_id: sequenceId,
        stage_ids: selected,
        persist: true,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      setPreview(data);
      queryClient.invalidateQueries({ queryKey: ["render-plans"] });
      if (data.blocked) {
        setError(data.blocked_reason || "La selección excede un límite configurado.");
        return;
      }
      setGeneratePlans(data.persisted || []);
      setGenerateOpen(true);
    } catch (e) {
      fail(e, "No se pudieron preparar los planes.");
    } finally {
      setBusy("");
    }
  };

  const toggle = (stageId) => {
    setSelected((current) => (current.includes(stageId)
      ? current.filter((id) => id !== stageId)
      : [...current, stageId]));
  };

  const openStage = (stage, url) => onCompare?.({
    beforeUrl: sourceUrl,
    afterUrl: url,
    beforeLabel: "Original",
    afterLabel: `Etapa ${stage.stage_order}: ${stage.stage_name}`,
  });

  const compareFinal = (stage, url) => onCompare?.({
    beforeUrl: finalUrl,
    afterUrl: url,
    beforeLabel: finalVariant?.variant_label || "Propuesta final",
    afterLabel: `Etapa ${stage.stage_order}: ${stage.stage_name}`,
  });

  const proposalCount = proposal?.proposal?.count || 0;
  const ambiguities = proposal?.proposal?.ambiguities || [];

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <Layers className="w-3.5 h-3.5" /> Proceso constructivo
          </p>
          <p className="text-[10px] text-gray-500 mt-1">
            Muestra la obra paso a paso, desde tu fotografía y la zona marcada.
          </p>
        </div>
        <span
          className="px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0"
          style={{ color: status.color, backgroundColor: status.bg }}
        >
          {status.label}
        </span>
      </div>

      {missing.length > 0 && !allStages.length ? (
        <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          Falta {missing.join(", ")}. El proceso constructivo se arma con lo que ya definiste: no hay que volver a dibujar.
        </p>
      ) : (
        <>
          {!sequence && fromWork && (
            <p className="border-l-2 border-[#013144] bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <strong className="text-[#013144]">Sistema de la ficha</strong> · {fromWork.label}
            </p>
          )}
          {!sequence && !fromWork && systems.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Sistema constructivo</p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => chooseSystem("")}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-dashed ${!systemKey ? "bg-[#F8FAFC] text-gray-700 border-gray-400" : "bg-white text-gray-400 border-gray-200"}`}
                >
                  Elegir sistema
                </button>
                {systems.map((system) => {
                  const active = system.key === systemKey;
                  return (
                    <button
                      key={system.key}
                      type="button"
                      onClick={() => chooseSystem(system.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${active ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
                    >
                      {system.label}
                      <span className="ml-1 opacity-70">({system.stages})</span>
                      {system.elements === 0 && (
                        <span className={`ml-1 ${active ? "text-amber-200" : "text-amber-700"}`}>· sin elementos</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {!systemKey && (
                <p className="text-[10px] leading-snug text-gray-600 mt-1.5">
                  Elige un sistema constructivo. No se preselecciona ninguno: el proceso depende del sistema y de sus elementos.
                </p>
              )}
              {chosenMissing && (
                <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-1.5">
                  El sistema que habías elegido ya no está disponible (archivado, retirado o de prueba). Elige otro.
                </p>
              )}
            </div>
          )}

          {!sequence && (
            <button
              type="button"
              onClick={handlePreview}
              disabled={!!busy || !systems.length || !selectedSystem}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
              style={{ backgroundColor: "#013144" }}
            >
              {busy === "preview" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              {busy === "preview" ? "Revisando la escena…" : "Ver proceso constructivo"}
            </button>
          )}

          {!sequence && !systems.length && !(typologyKey && catalogPending) && (
            <p className="text-[10px] leading-snug text-gray-600 bg-[#F8FAFC] border border-gray-200 rounded-lg p-2">
              No hay versiones publicadas de sistemas constructivos. Publica una en Biblioteca constructiva para poder preparar las etapas.
            </p>
          )}

          {proposal && !proposal.prepared && (
            <div className="rounded-xl border border-gray-200 p-2.5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Revisión de la escena</p>
              <p className="text-[10px] text-gray-700">
                {proposal.will_create_scene ? "Se creará la escena maestra" : `Se reutiliza la escena ${proposal.scene?.scene_code || ""}`}
                {proposal.system ? ` con ${proposal.system.name} v${proposal.system.version}` : " sin sistema versionado"}.
              </p>
              <p className="text-[10px] text-gray-700">
                Elementos a preparar: <strong>{proposalCount}</strong>
                {proposal.proposal?.reused ? ` · ${proposal.proposal.reused} ya existían` : ""}
                {proposal.proposal?.manual ? ` · ${proposal.proposal.manual} manuales se respetan` : ""}
              </p>
              {proposal.sync?.needs_review && (
                <p className="text-[10px] leading-snug text-amber-800">
                  Las regiones cambiaron desde la escena v{proposal.sync.version}. Se conservan los elementos y la geometría editada.
                </p>
              )}
              {ambiguities.map((item) => (
                <p key={`${item.code}-${item.element_key}`} className="text-[9px] leading-snug text-amber-800">
                  · {item.message}
                </p>
              ))}
              <button
                type="button"
                onClick={handleConfirm}
                disabled={!!busy}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#013144" }}
              >
                {busy === "prepare" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                {proposalCount ? "Preparar etapas" : "Continuar con la escena actual"}
              </button>
              <p className="text-[9px] text-gray-500">Preparar no genera imágenes ni consume generaciones.</p>
            </div>
          )}

          {noElements && selectedSystem && !proposal && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Sistema sin elementos</p>
              <p className="text-[10px] leading-snug text-amber-900">
                {selectedSystem.label} declara {selectedSystem.stages} etapa(s) pero ningún elemento, así que no se puede
                preparar una escena con componentes. No se creó nada. Puedes preparar solo sus etapas o elegir otro sistema.
              </p>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={!!busy}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold text-white disabled:opacity-50"
                style={{ backgroundColor: "#B45309" }}
              >
                {busy === "prepare" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Preparar solo las etapas
              </button>
              <p className="text-[9px] text-amber-800">No genera imágenes ni consume generaciones.</p>
            </div>
          )}

          {proposal?.prepared && (
            <p className="text-[10px] leading-snug text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2">
              {proposal.note}
            </p>
          )}

          {allStages.length > 0 && (
            <>
              {legacySequence && (
                <p className="text-[10px] leading-snug text-[#013144] bg-[#E8F1F5] border border-[#013144]/20 rounded-lg p-2">
                  Proceso heredado: estas etapas se guardaron antes de las versiones de sistema. Se muestran tal cual, con sus imágenes, y no se regeneran.
                </p>
              )}
              <StageTimeline
                stages={allStages}
                currentId=""
                onOpen={openStage}
                onCompareFinal={compareFinal}
                plansByStage={plansByStage}
              />
              {legacyStages.length > 0 && (
                <p className="text-[9px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  {legacyStages.length} etapa(s) son imágenes heredadas sin plan: se conservan tal cual y no se regeneran.
                </p>
              )}
              {!legacySequence && (
                <StageSelection
                  stages={allStages}
                  plansByStage={plansByStage}
                  selected={selected}
                  onToggle={toggle}
                  onSelectAll={(all) => setSelected(all ? allStages.map((stage) => stage.id) : [])}
                  preview={preview}
                  quota={quota}
                  busy={busy}
                  onCompile={() => compile(sequenceId, selected)}
                  onGenerate={handleGenerate}
                />
              )}
            </>
          )}

          {sequence && !allStages.length && (
            <p className="text-[10px] text-gray-500">La secuencia existe pero todavía no tiene etapas.</p>
          )}

          {error && <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[10px] text-red-700">{error}</div>}
          {notice && <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[10px] text-emerald-800">{notice}</div>}
        </>
      )}

      <AdvancedSection id="bid-advanced-render" title="Planes de render avanzados" allowed={canAdvanced}>
        <RenderPlanPanel
          sessionId={sessionId}
          session={session}
          activeImage={activeImage}
          finalVariant={finalVariant}
        />
      </AdvancedSection>

      <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-gray-200 p-2">
        <AlertTriangle className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
        <p className="text-[10px] leading-snug text-gray-500">
          Visualización conceptual del proceso. Las etapas reales pueden variar según sistema, materiales y condiciones de obra.
        </p>
      </div>

      <GenerateStagesDialog
        open={generateOpen}
        plans={generatePlans}
        quota={quota}
        onClose={() => setGenerateOpen(false)}
        onStageUpdate={() => {
          // Cada etapa se refresca por separado: su miniatura aparece en cuanto
          // el backend confirma la imagen, sin esperar a las demás ni recargar.
          queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
          queryClient.invalidateQueries({ queryKey: ["render-plans"] });
        }}
        onDone={(summary) => {
          const completed = Number(summary?.completed) || 0;
          const failed = Number(summary?.failed) || 0;
          const inFlight = Number(summary?.pending) || 0;
          setNotice(completed ? `${completed} etapa(s) generadas: la imagen ya está vinculada a su plan.` : "");
          setError(failed ? `${failed} etapa(s) no se generaron. El detalle está en el diálogo.` : "");
          if (inFlight) setNotice(`${inFlight} etapa(s) siguen generándose en el motor.`);
          queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
          queryClient.invalidateQueries({ queryKey: ["render-plans"] });
          queryClient.invalidateQueries({ queryKey: ["usage-quota"] });
          queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });
        }}
      />
    </div>
  );
}

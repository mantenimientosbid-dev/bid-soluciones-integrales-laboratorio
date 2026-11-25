import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Layers, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import StageTimeline from "../StageTimeline";
import GenerateStagesDialog from "./GenerateStagesDialog";
import { ensureStageSequence } from "@/lib/stageSequence";
import { pendingVisualStages, prepareVisualProcess, proposalStageSequence, visualPlansByStage } from "@/lib/visualProcess";
import { useRenderResume } from "@/hooks/useRenderResume";
import { useDataEnvironment } from "../EnvironmentBadge";
import { registeredConstructionSystem } from "../../../../base44/shared/visualIntervention.js";

const FORMAT_METERS = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 3 });
const DIMENSION_LABELS = { width_m: "Frente", height_m: "Alto", depth_m: "Profundidad" };

export default function ConstructionFlowPanel({
  sessionId, session, activeImage, regions, finalVariant,
  instructions, materials, preserve, measurements, registeredSystem, workScope,
  finalUrl, onCompare, onViewImage, onSaveRegions, onOpenProposal, onEditDesign,
}) {
  const queryClient = useQueryClient();
  const [systemKey, setSystemKey] = useState("");
  const [scopeCreated, setScopeCreated] = useState(null);
  const [legacyReview, setLegacyReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [generatePlans, setGeneratePlans] = useState([]);
  const [canAdvanced, setCanAdvanced] = useState(false);
  const preparing = useRef(false);

  useEffect(() => {
    let active = true;
    base44.auth.me().then((user) => {
      if (active) setCanAdvanced(user?.role === "admin");
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const { data: library } = useQuery({
    queryKey: ["construction-library"],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", { action: "list" });
      return res?.data ?? res;
    },
  });

  const snapshot = finalVariant?.design_scope;
  const processRegions = snapshot?.target_regions || regions;
  const element = snapshot?.element;
  const recorded = snapshot ? {
    typology: element?.typology_key, label: element?.label, systemId: element?.system_id, systemKey: element?.system_key,
  } : registeredSystem;
  const typologyKey = recorded?.typology;
  const requiresLegacySystemChoice = !snapshot && !typologyKey;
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
      .filter((system) => requiresLegacySystemChoice
        || systemCatalog?.compatible?.published?.some((item) => item.id === system.id))
      .map((system) => ({
        key: system.system_key,
        label: system.name,
        systemId: system.id,
        version: Number(system.version) || 1,
        stages: Number(system.stages_count) || 0,
        elements: Number(system.elements_count) || 0,
      })),
    [library, requiresLegacySystemChoice, systemCatalog],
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
    setLegacyReview(false);
    setError("");
    if (choiceKey) window.localStorage.setItem(choiceKey, key);
  };

  const fromWork = registeredConstructionSystem(systems, recorded);
  const selectedSystem = fromWork || (!recorded?.systemId && !recorded?.systemKey
    ? systems.find((system) => system.key === systemKey)
    : null);


  const sequenceQuery = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId && !!finalVariant?.id,
  });
  const sequence = proposalStageSequence(sequenceQuery.data || [], photoId, finalVariant?.id)
    || scopeCreated?.sequence;
  const sequenceId = sequence?.id;
  const legacySequence = !!sequenceId && !sequence.system_id;
  const savedDimensions = sequence?.measurements || finalVariant?.measurements
    || (registeredSystem?.elementId ? measurements : {});
  const dimensions = Object.entries(DIMENSION_LABELS).filter(([key]) => Number(savedDimensions?.[key]) > 0);
  const savedMaterials = sequence?.materials || finalVariant?.materials
    || (registeredSystem?.material ? [{ name: registeredSystem.material }] : []);
  const materialNames = [...new Set(savedMaterials.map((item) => item.name).filter(Boolean))];

  const stagesQuery = useQuery({
    queryKey: ["visual-stages", sequenceId],
    queryFn: async () => {
      const res = await base44.functions.invoke("visualStudioEtapas", { action: "estado", sequence_id: sequenceId });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      return data.stages || [];
    },
    enabled: !!sequenceId,
  });

  const plansQuery = useQuery({
    queryKey: ["render-plans", sequenceId],
    queryFn: async () => {
      const result = await base44.functions.invoke("renderPlanEngine", {
        action: "list", session_id: sessionId, sequence_id: sequenceId,
      });
      const data = result?.data ?? result;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    enabled: !!sequenceId,
  });

  const plans = plansQuery.data?.plans;
  const plansByStage = useMemo(() => visualPlansByStage(plans || []), [plans]);
  const allStages = stagesQuery.data || scopeCreated?.stages || [];
  const pending = pendingVisualStages(allStages, plansByStage, legacySequence);
  const total = allStages.length || Number(selectedSystem?.stages) || 0;
  const rendered = allStages.filter((stage) => stage.image_uri || stage.image_url);
  const available = rendered.filter((stage) => !stage.stale && plansByStage[stage.id]?.execution_status !== "desactualizado").length;
  const needsRepair = !legacySequence && Number(sequence?.stages_total) > allStages.length;
  const hasLoadError = sequenceQuery.isError || stagesQuery.isError || plansQuery.isError;
  const loading = !!finalVariant && (sequenceQuery.isPending
    || (!!sequenceId && (stagesQuery.isPending || plansQuery.isPending)));

  const refreshStages = () => {
    queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
    queryClient.invalidateQueries({ queryKey: ["render-plans"] });
  };

  useRenderResume({ plans: plans || [], enabled: !!sequenceId && !generatePlans.length, onSettled: refreshStages });

  const handlePrepare = async () => {
    if (preparing.current || loading || hasLoadError || !finalVariant
      || legacySequence || (sequenceId ? !pending.length && !needsRepair : !processRegions?.length || !selectedSystem)) return;
    preparing.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const updateScene = async (confirm) => {
        const result = await base44.functions.invoke("visualSceneEngine", {
          action: "auto_prepare",
          session_id: sessionId,
          source_image_id: photoId,
          system_key: selectedSystem.key,
          system_id: selectedSystem.systemId,
          ...(snapshot ? { approved_variant_id: finalVariant.id } : {}),
          confirm,
        });
        const data = result?.data ?? result;
        if (data?.error) throw new Error(data.error);
        return data;
      };

      const process = await prepareVisualProcess({
        sequenceId,
        stages: allStages,
        plansByStage,
        needsRepair,
        prepare: async () => {
          if (!needsRepair && !legacyReview) {
            if (!snapshot) await onSaveRegions?.();
            if (selectedSystem.elements > 0) {
              const proposal = await updateScene(false);
              if (proposal.sync?.needs_review || proposal.proposal?.ambiguities?.length) {
                if (!snapshot) setLegacyReview(true);
                else setError("Revisa el diseño y el sistema constructivo antes de preparar las etapas.");
                return null;
              }
            }
          }
          if (!needsRepair && selectedSystem.elements > 0) {
            const prepared = await updateScene(true);
            if (prepared.prepared !== true) throw new Error("La escena sigue pendiente de revisión.");
          }
          const created = await ensureStageSequence({
            sessionId, session, activeImage, regions: processRegions, finalVariant,
            systemKey: selectedSystem?.key, systemId: selectedSystem?.systemId,
            instructions: finalVariant.instructions || instructions,
            materials: finalVariant.materials?.length ? finalVariant.materials : materials,
            preserve: finalVariant.preserve_items?.length ? finalVariant.preserve_items.join(", ") : preserve,
            measurements: finalVariant.measurements || measurements,
            existingSequence: needsRepair ? sequence : null,
          });
          if (!created.sequence?.id) throw new Error("No se pudieron guardar las etapas.");
          setScopeCreated(created);
          setLegacyReview(false);
          queryClient.setQueryData(["visual-stages", created.sequence.id], created.stages || []);
          queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["visual-scenes", sessionId] });
          queryClient.invalidateQueries({ queryKey: ["scene-elements"] });
          queryClient.invalidateQueries({ queryKey: ["scene-states"] });
          return { sequenceId: created.sequence.id, stages: created.stages || [] };
        },
        compile: async (id, stageIds) => {
          const res = await base44.functions.invoke("renderPlanEngine", {
            action: "plan_stages",
            session_id: sessionId,
            sequence_id: id,
            stage_ids: stageIds,
            persist: true,
          });
          const data = res?.data ?? res;
          if (data?.error) throw new Error(data.error);
          if (data.blocked) {
            setError("La generación no está disponible en este momento. Vuelve a intentarlo más tarde.");
            return [];
          }
          if (data.failed) setNotice("Algunas etapas requieren revisión antes de poder generar su imagen.");
          return data.persisted || [];
        },
      });
      if (process?.plans.length) setGeneratePlans(process.plans);
      else if (process && !process.compilationRequested) setNotice("Las etapas ya tienen imagen o están en proceso.");
      else if (process && process.compilationRequested) setNotice((message) => message || "No hay imágenes listas para generar.");
    } catch {
      setError("No se pudo preparar el proceso. Revisa la ficha y vuelve a intentarlo.");
    } finally {
      refreshStages();
      queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });
      preparing.current = false;
      setBusy(false);
    }
  };

  const stageTitle = (stage) => `Etapa ${stage.stage_order} · ${stage.stage_name}`;

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      {finalVariant && (
        <header className="space-y-2 border-b border-slate-200 pb-3 text-[#013144]">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Layers className="size-5 shrink-0" aria-hidden="true" /> {recorded?.label || finalVariant.variant_label}
          </h3>
          {!!materialNames.length && <p className="text-sm text-slate-700">{materialNames.join(" · ")}</p>}
          {dimensions.length ? (
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
              {dimensions.map(([key, label]) => (
                <div key={key} className="flex gap-1.5"><dt>{label}</dt><dd className="font-semibold">{FORMAT_METERS.format(savedDimensions[key])} m</dd></div>
              ))}
              <div className="w-full text-xs text-slate-600"><dt className="sr-only">Procedencia</dt><dd>Medidas registradas en la propuesta</dd></div>
            </dl>
          ) : <p className="text-sm text-slate-600">Medidas por confirmar</p>}
        </header>
      )}

      {!finalVariant ? (
        <div>
          <p className="text-sm text-slate-700">Aprueba una propuesta de esta foto para preparar sus etapas.</p>
          <button type="button" onClick={onOpenProposal} className="min-h-11 text-sm font-semibold text-[#013144] underline">Volver a propuesta</button>
        </div>
      ) : (
        <>
          {loading && <p role="status" className="text-sm text-slate-600">Cargando etapas…</p>}
          {hasLoadError && (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-red-800">
              No se pudo consultar el proceso.
              <button type="button" onClick={() => {
                sequenceQuery.refetch();
                if (sequenceId) refreshStages();
              }} className="min-h-11 font-semibold underline">Volver a cargar</button>
            </div>
          )}
          {!sequenceId && !processRegions?.length && <p className="text-sm text-slate-700">Marca la zona de intervención en Diseñar.</p>}
          {!sequenceId && !!processRegions?.length && !loading && !hasLoadError && (
            fromWork ? (
              <p className="border-l-2 border-[#013144] bg-slate-50 px-3 py-2 text-sm text-slate-700">
                <strong className="text-[#013144]">Sistema de la ficha</strong> · {fromWork.label}
              </p>
            ) : systems.length && !recorded?.systemId && !recorded?.systemKey ? (
              <label className="block max-w-md text-sm font-semibold text-slate-800">
                {requiresLegacySystemChoice ? "Sistema pendiente en esta propuesta anterior" : "Sistema constructivo compatible"}
                <select value={systemKey} onChange={(event) => chooseSystem(event.target.value)} disabled={busy}
                  className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-sm font-normal">
                  <option value="">Selecciona un sistema</option>
                  {systems.map((system) => <option key={system.systemId} value={system.key}>{system.label}</option>)}
                </select>
              </label>
            ) : (
              <div>
                <p className="text-sm text-slate-700">
                  {typologyKey && catalogPending ? "Consultando sistemas compatibles…" : "Falta un sistema constructivo compatible en la ficha."}
                </p>
                {!(typologyKey && catalogPending) && <button type="button" onClick={onEditDesign}
                  className="min-h-11 text-sm font-semibold text-[#013144] underline">Revisar diseño</button>}
              </div>
            )
          )}
          {total > 0 && available < total && (
            <p role="status" className="text-sm text-slate-600">
              {available ? `${available} de ${total} imágenes listas.` : `Este proceso tiene ${total} ${total === 1 ? "etapa" : "etapas"}.`}
            </p>
          )}
          {legacyReview && <p role="status" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            La zona de esta propuesta anterior requiere revisión. Continúa solo si la escena actual coincide con el trabajo.
          </p>}
          <StageTimeline
            stages={rendered}
            showTechnical={false}
            plansByStage={plansByStage}
            onOpen={(stage, url) => onViewImage({ url, title: stageTitle(stage) })}
            onCompareFinal={(stage, url) => onCompare?.({
              beforeUrl: finalUrl, afterUrl: url, beforeLabel: finalVariant.variant_label, afterLabel: stageTitle(stage),
            })}
          />
          {sequenceId && !allStages.length && !loading && !hasLoadError && (
            <p className="text-sm text-slate-600">La secuencia aún no tiene etapas.</p>
          )}
          {!legacySequence && !loading && !hasLoadError && (sequenceId ? !!pending.length || needsRepair : !!processRegions?.length && !!selectedSystem) && (
            <button type="button" onClick={handlePrepare} disabled={busy || generatePlans.length > 0}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#013144] px-4 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto">
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {busy ? "Preparando etapas…"
                : legacyReview ? "Usar escena revisada"
                : available > 0 ? (pending.length === 1 ? "Completar 1 etapa" : `Completar ${pending.length} etapas`)
                  : total > 0 ? `Generar ${total} ${total === 1 ? "etapa" : "etapas"}` : "Generar etapas"}
            </button>
          )}
          {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
        </>
      )}

      {canAdvanced && !!sequenceId && (
        <Link id="bid-advanced-render" to={`/visual-studio/diagnostico?${new URLSearchParams({ session: sessionId, sequence: sequenceId })}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-[#013144] underline">
          Abrir diagnóstico administrativo
        </Link>
      )}

      <GenerateStagesDialog
        open={generatePlans.length > 0}
        plans={generatePlans}
        onClose={() => setGeneratePlans([])}
        onStageUpdate={refreshStages}
        onDone={({ completed, failed, pending: waiting, paused }) => {
          if (completed) setNotice(completed === 1 ? "Se generó 1 imagen." : `Se generaron ${completed} imágenes.`);
          if (failed || paused) setError("Algunas imágenes siguen pendientes. Puedes volver a intentar su generación.");
          else if (waiting) setNotice("Hay imágenes en proceso. Su estado se actualizará aquí.");
          refreshStages();
        }}
      />
    </div>
  );
}

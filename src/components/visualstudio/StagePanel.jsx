import React, { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Layers, AlertTriangle, Wand2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import StageTimeline from "./StageTimeline";
import StageProperties from "./StageProperties";
import { renderMaskDataUrl, dataUrlToFile } from "@/lib/visualStudio";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";

export const STAGE_LEGEND =
  "Visualización conceptual del proceso constructivo. Las etapas reales pueden variar según sistema, materiales y condiciones de obra.";

// Panel de etapas constructivas: sistema, generación por etapa y timeline.
// Reutiliza la máscara, la variante final y el almacenamiento privado existentes.
export default function StagePanel({
  sessionId, session, activeImage, regions, finalVariant,
  instructions, materials, preserve, measurements, sourceUrl, onCompare,
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState("final_stages");
  const [systemKey, setSystemKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const { data: templates = [] } = useQuery({
    queryKey: ["stage-templates"],
    queryFn: () => base44.entities.ConstructionStageTemplate.filter({ active: true }, "stage_order"),
  });

  // Biblioteca versionada: una versión publicada sustituye al conteo plano de
  // plantillas del mismo system_key. Sin biblioteca, todo sigue como antes.
  const { data: library } = useQuery({
    queryKey: ["construction-library"],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", { action: "list" });
      return res?.data ?? res;
    },
  });

  const systems = useMemo(() => {
    const seen = new Map();
    (templates || []).forEach((t) => {
      if (!t?.system_key) return;
      if (!seen.has(t.system_key)) {
        seen.set(t.system_key, { key: t.system_key, label: t.system_label || t.system_key, stages: 0, systemId: "" });
      }
      seen.get(t.system_key).stages += 1;
    });
    (library?.systems || [])
      .filter((s) => s.status === "publicado")
      .forEach((s) => {
        seen.set(s.system_key, {
          key: s.system_key,
          label: s.name,
          stages: Number(s.stages_count) || 0,
          systemId: s.id,
          version: Number(s.version) || 1,
        });
      });
    return [...seen.values()];
  }, [templates, library]);

  const effectiveSystem = systemKey || systems[0]?.key || "";
  const selectedSystem = systems.find((s) => s.key === effectiveSystem) || null;

  const { data: sequences = [] } = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId,
  });
  const sequence = (sequences || [])[0] || null;

  const { data: stages = [] } = useQuery({
    queryKey: ["visual-stages", sequence?.id],
    queryFn: () => base44.entities.VisualStage.filter({ stage_sequence_id: sequence.id }, "stage_order"),
    enabled: !!sequence?.id,
  });

  // Estado de plan de render por etapa (Fase 3): solo lectura para el timeline.
  const { data: renderPlanData } = useQuery({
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

  const plansByStage = useMemo(() => {
    const map = {};
    (renderPlanData?.plans || []).forEach((plan) => { map[plan.stage_id] = plan; });
    return map;
  }, [renderPlanData]);

  const ordered = useMemo(
    () => (stages || []).slice().sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0)),
    [stages],
  );
  const current = ordered.find((s) => s.status === "generando")
    || [...ordered].reverse().find((s) => s.status === "completado")
    || ordered[0]
    || null;

  const { map: finalMap } = useVisualFiles(finalVariant?.id ? [{ kind: "variant", id: finalVariant.id }] : []);
  const finalUrl = pickFile(finalMap, "variant", finalVariant?.id, finalVariant?.image_url);

  const handleGenerate = async () => {
    setError("");
    if (!activeImage) { setError("Sube una fotografía antes de generar etapas."); return; }
    if (!regions?.length) { setError("Marca sobre la fotografía la zona de la obra."); return; }
    if (!finalVariant) { setError("Genera primero la propuesta final: las etapas se vinculan a esa variante."); return; }
    if (!effectiveSystem) { setError("Elige el sistema constructivo."); return; }

    setBusy(true);
    try {
      const maskWidth = activeImage.width || 1200;
      const maskHeight = activeImage.height || 900;
      const maskData = renderMaskDataUrl(regions, maskWidth, maskHeight);
      const maskFile = dataUrlToFile(maskData, `mascara-etapas-${sessionId}.png`);
      const maskUp = await base44.integrations.Core.UploadPrivateFile({ file: maskFile });

      const planRes = await base44.functions.invoke("visualStudioEtapas", {
        action: "plan",
        session_id: sessionId,
        visual_variant_id: finalVariant.id,
        system_key: effectiveSystem,
        system_id: selectedSystem?.systemId || "",
        instructions: instructions || "",
        materials: materials || [],
        preserve: (preserve || "").split(",").map((s) => s.trim()).filter(Boolean),
        measurements: measurements || {},
        source_image_id: activeImage.id,
        mask_uri: maskUp.file_uri,
        mask_width: maskWidth,
        mask_height: maskHeight,
        zone: session?.zone_name || "",
      });
      const plan = planRes?.data ?? planRes;
      if (plan?.error) throw new Error(plan.detail || plan.error);

      const list = (plan.stages || []).slice().sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0));
      queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });

      for (let i = 0; i < list.length; i += 1) {
        const stage = list[i];
        setProgress(`Generando etapa ${i + 1} de ${list.length}: ${stage.stage_name}`);
        const res = await base44.functions.invoke("visualStudioEtapas", { action: "generar", stage_id: stage.id });
        const data = res?.data ?? res;
        queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
        if (data?.error) throw new Error(data.detail || data.error);
      }

      queryClient.invalidateQueries({ queryKey: ["stage-sequences", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudieron generar las etapas.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const openStage = (stage, url) => onCompare({
    beforeUrl: sourceUrl,
    afterUrl: url,
    beforeLabel: "Original",
    afterLabel: `Etapa ${stage.stage_order}: ${stage.stage_name}`,
  });

  const compareFinal = (stage, url) => onCompare({
    beforeUrl: finalUrl,
    afterUrl: url,
    beforeLabel: finalVariant?.variant_label || "Propuesta final",
    afterLabel: `Etapa ${stage.stage_order}: ${stage.stage_name}`,
  });

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <Layers className="w-3.5 h-3.5" /> Etapas constructivas
        </p>
        <p className="text-[10px] text-gray-500 mt-1">
          Muestra el proceso de la obra paso a paso, no solo el resultado final.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setMode("final_only")}
          className={`py-2 px-2 rounded-xl text-[11px] font-bold border text-left leading-tight ${mode === "final_only" ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
        >
          Solo resultado final
        </button>
        <button
          type="button"
          onClick={() => setMode("final_stages")}
          className={`py-2 px-2 rounded-xl text-[11px] font-bold border text-left leading-tight ${mode === "final_stages" ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
        >
          Final + etapas
        </button>
      </div>

      {mode === "final_only" ? (
        <p className="text-[10px] leading-snug text-gray-500 bg-[#F8FAFC] border border-gray-200 rounded-lg p-2">
          Usa <strong>Generar visualización</strong> para obtener únicamente el resultado final.
          Cambia a <strong>Final + etapas</strong> cuando quieras mostrar el proceso constructivo.
        </p>
      ) : (
        <>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Sistema constructivo</p>
            {systems.length ? (
              <div className="flex flex-wrap gap-1.5">
                {systems.map((s) => {
                  const active = s.key === effectiveSystem;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSystemKey(s.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${active ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
                    >
                      {s.label}
                      <span className="ml-1 opacity-70">({s.stages})</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-gray-500">No hay plantillas de etapas configuradas.</p>
            )}
          </div>

          {!finalVariant && (
            <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
              Las etapas se vinculan a una propuesta final. Genera primero la visualización final y vuelve aquí.
            </p>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={busy || !finalVariant || !systems.length}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#013144" }}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {busy ? "Generando etapas…" : "Generar etapas"}
          </button>

          {busy && progress && <p className="text-[10px] text-center text-gray-500">{progress}</p>}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[11px] text-red-700">{error}</div>
          )}

          {ordered.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                {sequence?.system_label || "Secuencia"} · {sequence?.stages_completed || 0}/{sequence?.stages_total || ordered.length}
              </p>
              <StageTimeline
                stages={ordered}
                currentId={current?.id || ""}
                onOpen={openStage}
                onCompareFinal={compareFinal}
                plansByStage={plansByStage}
              />

              <StageProperties
                sequence={sequence}
                stages={ordered}
                onChanged={() => queryClient.invalidateQueries({ queryKey: ["visual-stages"] })}
              />
            </div>
          )}
        </>
      )}

      <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-gray-200 p-2">
        <AlertTriangle className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
        <p className="text-[10px] leading-snug text-gray-500">{STAGE_LEGEND}</p>
      </div>
    </div>
  );
}
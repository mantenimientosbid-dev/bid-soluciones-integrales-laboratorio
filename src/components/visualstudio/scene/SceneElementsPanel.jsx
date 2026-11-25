import React, { useRef, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { usePhotoInterventionElements } from "@/lib/usePhotoInterventionElements";
import ElementForm from "./ElementForm";
import ElementRow from "./ElementRow";
import SceneSyncDialog from "./SceneSyncDialog";
import { MEASUREMENT_SOURCE_LABEL } from "@/lib/buildingElements";
import {objectTypologyFromRegion} from "@/lib/visualObjectPlacement";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SYNC_LABEL = {
  sincronizada: "Sincronizada",
  pendiente: "Cambios pendientes",
  revisada: "Revisada",
};

// Escena maestra de la sesión: elementos constructivos reales con su etapa de
// aparición y de cierre. La escena se crea sola al guardar el primer elemento.
// No genera imágenes: solo estructura los datos que después usará el motor.
export default function SceneElementsPanel({
  sessionId, activeImage, regions, selectedIndex = -1, openRequest = 0, editElementId, onElementSaved, contextual = false,
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const handledRequest = useRef(0);

  const { scene, elements } = usePhotoInterventionElements(sessionId, activeImage?.id);
  useEffect(() => {
    if (!openRequest || handledRequest.current === openRequest) return;
    const target = editElementId ? elements.find((element) => element.id === editElementId) : null;
    if (editElementId && !target) return;
    handledRequest.current = openRequest;
    setEditing(target);
    setAdding(!target);
  }, [openRequest, editElementId, elements]);

  const { data: sequences = [] } = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId && !contextual,
  });
  const sequence = (sequences || [])[0] || null;

  const { data: states } = useQuery({
    queryKey: ["scene-states", sequence?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke("visualSceneEngine", { action: "states", sequence_id: sequence.id });
      return res?.data ?? res;
    },
    enabled: !!sequence?.id && !contextual,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["visual-scenes", sessionId] });
    queryClient.invalidateQueries({ queryKey: ["scene-elements"] });
    queryClient.invalidateQueries({ queryKey: ["scene-states"] });
  };

  // Guarda la configuración completa del elemento. La geometría llega resuelta
  // desde el formulario para no mover la marca de un elemento que solo cambia
  // sus medidas.
  const saveElement = async (payload) => {
    setError("");
    setBusyId(payload.elementId || "new");
    try {
      if (!payload.geometry) throw new Error("Marca primero la zona sobre la fotografía.");

      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "save_element",
        session_id: sessionId,
        source_image_id: activeImage?.id || "",
        edit_region_id: contextual ? regions[payload.regionIndex]?.id : undefined,
        element_id: payload.elementId || undefined,
        element: {
          element_type: payload.elementType,
          label: payload.label,
          typology_key: payload.typologyKey,
          component_key: payload.componentKey,
          system_key: payload.systemKey,
          system_label: payload.systemLabel,
          geometry: payload.geometry,
          region_index: payload.regionIndex,
          measurements: payload.measurements,
          ...(payload.technicalMeta?.intervention_kind === "cerrar_vano" ? { dimensions: {} } : {}),
          technical_meta: payload.technicalMeta,
          measurement_source: payload.measurementSource,
          appears_stage: payload.appearsStage,
          closes_stage: payload.closesStage,
        },
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);

      refresh();
      if (data?.element?.id) onElementSaved?.(data.element.id, regions[payload.regionIndex], activeImage?.id);
      return data;
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo guardar el elemento.");
      throw e;
    } finally {
      setBusyId("");
    }
  };

  const archiveElement = async (element) => {
    setError("");
    setBusyId(element.id);
    try {
      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "archive_element",
        element_id: element.id,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      refresh();
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo quitar el elemento.");
    } finally {
      setBusyId("");
    }
  };

  const stageStates = states?.stages || [];
  const closeForm = () => { setAdding(false); setEditing(null); };
  const form = <ElementForm
    sessionId={sessionId}
    sourceImageId={activeImage?.id}
    regions={regions || []}
    defaultRegion={selectedIndex >= 0 ? selectedIndex : 0}
    suggestedTypology={objectTypologyFromRegion(regions?.[selectedIndex])}
    element={editing}
    contextual={contextual}
    key={editing?.id || `nuevo:${openRequest}`}
    busy={!!busyId}
    onCancel={closeForm}
    onSubmit={saveElement}
    onSaved={closeForm}
  />;

  if (contextual) return (
    <Dialog open={adding || !!editing} onOpenChange={(open) => !open && !busyId && closeForm()}>
      <DialogContent className="max-h-[92dvh] max-w-xl overflow-y-auto p-4 sm:p-5">
        <DialogHeader className="pr-10">
          <DialogTitle>Propiedades de la figura</DialogTitle>
          <DialogDescription>Guarda el material, el acabado y las medidas que conozcas.</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <div>
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <Boxes className="w-3.5 h-3.5" /> Escena constructiva
        </p>
        <p className="text-[10px] text-gray-500 mt-1">
          Elementos de la obra con etapa de aparición y cierre. Es la base de datos que ordena las etapas, no una imagen.
        </p>
      </div>

      {scene ? (
        <>
          <div className="flex items-center justify-between gap-2 text-[10px] text-gray-500">
            <span className="font-bold text-[#013144]">{scene.scene_code}</span>
            <span className="text-right">
              v{scene.version} · {elements.length} elemento(s) · {MEASUREMENT_SOURCE_LABEL[scene?.scale?.source || "sin_escala"]}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSyncOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-gray-200 bg-[#F8FAFC] text-left"
          >
            <span className="text-[10px] font-bold text-gray-600">
              {SYNC_LABEL[scene.sync_status || "sincronizada"] || "Sincronizada"}
            </span>
            <span className="text-[10px] font-bold text-[#013144] underline">Revisar cambios</span>
          </button>
        </>
      ) : (
        <p className="text-[10px] leading-snug text-gray-500 bg-[#F8FAFC] border border-gray-200 rounded-lg p-2">
          La escena maestra se crea al guardar el primer elemento: conserva la fotografía original, su resolución y el sistema de coordenadas.
        </p>
      )}

      {elements.length > 0 && (
        <div className="space-y-1.5">
          {elements.map((element) => (
            <ElementRow
              key={element.id}
              element={element}
              busy={busyId === element.id}
              onArchive={archiveElement}
              onEdit={(target) => { setError(""); setAdding(false); setEditing(target); }}
            />
          ))}
        </div>
      )}

      {adding || editing ? (
        form
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          disabled={!activeImage || !regions?.length}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          <Plus className="w-3.5 h-3.5" /> Agregar elemento
        </button>
      )}

      {!regions?.length && (
        <p className="text-[10px] text-gray-500">Marca primero la zona sobre la fotografía para crear un elemento.</p>
      )}

      {busyId === "new" && <p className="text-[10px] text-center text-gray-400">Guardando elemento…</p>}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[11px] text-red-700">{error}</div>
      )}

      {stageStates.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Elementos por etapa</p>
          {stageStates.map((state) => (
            <div key={`${state.stage_order}-${state.stage_id}`} className="rounded-lg border border-gray-200 px-2 py-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-gray-700 truncate">
                  {state.stage_order}. {state.stage_name}
                </span>
                <span className="text-[10px] text-gray-500 shrink-0">
                  {state.visible.length} visible(s)
                </span>
              </div>
              {state.appearing.length > 0 && (
                <p className="text-[9px] text-gray-400 mt-0.5">Entra: {state.appearing.join(", ")}</p>
              )}
              {state.closing.length > 0 && (
                <p className="text-[9px] text-gray-400">Se oculta: {state.closing.join(", ")}</p>
              )}
            </div>
          ))}
        </div>
      )}

      <SceneSyncDialog
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        sessionId={sessionId}
        onApplied={() => refresh()}
      />
    </div>
  );
}

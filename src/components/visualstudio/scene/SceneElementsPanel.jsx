import React, { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, Plus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ElementForm from "./ElementForm";
import ElementRow from "./ElementRow";
import SceneSyncDialog from "./SceneSyncDialog";
import { MEASUREMENT_SOURCE_LABEL } from "@/lib/buildingElements";
import { isObjectRegion, objectTypologyFromRegion } from "@/lib/visualObjectPlacement";

const SYNC_LABEL = {
  sincronizada: "Sincronizada",
  pendiente: "Cambios pendientes",
  revisada: "Revisada",
};

// Escena maestra de la sesión: elementos constructivos reales con su etapa de
// aparición y de cierre. La escena se crea sola al guardar el primer elemento.
// No genera imágenes: solo estructura los datos que después usará el motor.
export default function SceneElementsPanel({
  sessionId, activeImage, regions, selectedIndex = -1, photoObject,
  onEditPhotoObject, onCancelPhotoObject, onPhotoObjectSaved, onElementArchived, onSavingObject,
}) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [syncOpen, setSyncOpen] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const saveLock = useRef(false);
  const photoId = activeImage?.id;

  const { data: scenes = [], isPending: scenesPending, isError: scenesFailed } = useQuery({
    queryKey: ["visual-scenes", sessionId, photoId],
    queryFn: () => base44.entities.VisualScene.filter({ visual_session_id: sessionId, source_image_id: photoId }, "-created_date"),
    enabled: !!sessionId && !!photoId,
  });

  const scene = scenes.find((item) => !item.is_deleted);

  const { data: elements = [], isPending: elementsPending, isError: elementsFailed } = useQuery({
    queryKey: ["scene-elements", scene?.id],
    queryFn: () => base44.entities.BuildingElement.filter({ visual_scene_id: scene.id, is_deleted: { $ne: true } }, "created_date"),
    enabled: !!scene?.id,
  });

  const { data: sequences = [] } = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
    enabled: !!sessionId,
  });
  const sequence = sequences.find((item) => item.source_image_id === photoId || (scene && item.scene_id === scene.id))
    || sequences.find((item) => !item.source_image_id && !item.scene_id)
    || null;

  const { data: states } = useQuery({
    queryKey: ["scene-states", sequence?.id, photoId],
    queryFn: async () => {
      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "states", sequence_id: sequence.id, source_image_id: photoId,
      });
      return res?.data ?? res;
    },
    enabled: !!sequence?.id,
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
    if (saveLock.current) return;
    saveLock.current = true;
    setError("");
    setBusyId(payload.elementId || "new");
    if (photoObject) onSavingObject(true);
    try {
      if (!payload.geometry) throw new Error("Marca primero la zona sobre la fotografía.");

      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "save_element",
        session_id: sessionId,
        source_image_id: activeImage?.id || "",
        element_id: payload.elementId || undefined,
        photo_object: payload.photoObject,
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
          technical_meta: payload.technicalMeta,
          measurement_source: payload.measurementSource,
          appears_stage: payload.appearsStage,
          closes_stage: payload.closesStage,
        },
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      if (!data?.element) throw new Error("El servidor no confirmó el elemento guardado.");

      refresh();
      if (photoObject) onPhotoObjectSaved(photoObject.region, data.element, photoId);
      return data;
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo guardar el elemento.");
      throw e;
    } finally {
      saveLock.current = false;
      if (photoObject) onSavingObject(false);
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
      onElementArchived(element.id, photoId);
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo quitar el elemento.");
    } finally {
      setBusyId("");
    }
  };

  const stageStates = states?.stages || [];
  const photoElementId = photoObject?.region.elementId;
  const photoElement = elements.find((item) => item.id === photoElementId);

  const editElement = (element) => {
    const index = regions.findIndex((region) => region.elementId === element.id);
    setError("");
    setAdding(false);
    setEditing(null);
    if (index >= 0) onEditPhotoObject(index);
    else setEditing(element);
  };

  const addElement = () => {
    if (isObjectRegion(regions[selectedIndex])) onEditPhotoObject(selectedIndex);
    else setAdding(true);
  };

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
              onEdit={editElement}
            />
          ))}
        </div>
      )}

      {photoObject && (scenesFailed || elementsFailed) ? (
        <p role="alert" className="text-xs text-red-700">No se pudo cargar la escena de esta fotografía.</p>
      ) : photoObject && (scenesPending || (photoElementId && elementsPending)) ? (
        <p role="status" className="text-xs text-gray-600">Cargando el elemento…</p>
      ) : photoElementId && !photoElement ? (
        <p role="alert" className="text-xs text-red-700">Este elemento ya no está disponible en la escena.</p>
      ) : photoObject || adding || editing ? (
        <ElementForm
          sessionId={sessionId}
          regions={regions || []}
          defaultRegion={selectedIndex >= 0 ? selectedIndex : 0}
          suggestedTypology={objectTypologyFromRegion(photoObject?.region)}
          photoObject={photoObject}
          element={photoObject ? photoElement : editing}
          key={photoObject?.key || editing?.id || "nuevo"}
          busy={!!busyId}
          onCancel={() => { onCancelPhotoObject(); setAdding(false); setEditing(null); }}
          onSubmit={saveElement}
          onSaved={() => { setAdding(false); setEditing(null); }}
        />
      ) : (
        <button
          type="button"
          onClick={addElement}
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
        sourceImageId={photoId}
        onApplied={() => refresh()}
      />
    </div>
  );
}

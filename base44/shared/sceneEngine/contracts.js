// BID Scene Engine — contratos de datos versionados.
//
// v2 añade: relaciones constructivas, presencia física separada de visibilidad,
// retiro de elementos, sistema constructivo versionado y estado de
// sincronización. La exportación v1 sigue disponible: se obtiene con una
// transformación explícita (toLegacySceneExport) para no romper consumidores
// anteriores.

export const SCENE_CONTRACT_VERSION = "bid.scene.v2";
export const LEGACY_SCENE_CONTRACT_VERSION = "bid.scene.v1";
export const ELEMENT_CONTRACT_VERSION = "bid.element.v1";
export const STAGE_CONTRACT_VERSION = "bid.stage.v2";
export const LEGACY_STAGE_CONTRACT_VERSION = "bid.stage.v1";

export function buildSceneExport({ scene, elements = [], stageStates = [], system = null, contract = "v2" }) {
  const doc = {
    contract: {
      scene: SCENE_CONTRACT_VERSION,
      element: ELEMENT_CONTRACT_VERSION,
      stage: STAGE_CONTRACT_VERSION,
      coordinate_system: scene?.coordinate_system || "normalized_0_1",
    },
    exported_at: new Date().toISOString(),
    scene: scene
      ? {
          id: scene.id,
          code: scene.scene_code || "",
          version: Number(scene.version) || 1,
          session_id: scene.visual_session_id || "",
          project_id: scene.visual_project_id || "",
          source_image_id: scene.source_image_id || "",
          image: {
            width: Number(scene.image_width) || 0,
            height: Number(scene.image_height) || 0,
            orientation: scene.image_orientation || "",
          },
          scale: scene.scale || { source: "sin_escala" },
          sync_status: scene.sync_status || "sincronizada",
          sync: scene.sync || {},
          intervention_regions: scene.intervention_regions || [],
          protected_regions: scene.protected_regions || [],
          identified_objects: scene.identified_objects || [],
        }
      : null,
    system: system
      ? {
          id: system.id || "",
          family_key: system.family_key || "",
          system_key: system.system_key || "",
          name: system.name || "",
          version: Number(system.version) || 1,
          status: system.status || "borrador",
        }
      : null,
    elements: (elements || []).map((e) => ({
      id: e.id,
      code: e.element_code || "",
      label: e.label || "",
      type: e.element_type || "",
      element_key: e.element_key || "",
      system_key: e.system_key || "",
      geometry: e.geometry || {},
      dimensions: e.dimensions || {},
      measurement_source: e.measurement_source || "sin_escala",
      confidence: e.confidence || "sin_dato",
      material: e.material || "",
      finish: e.finish || "",
      appears_stage: Number(e.appears_stage) || 1,
      partial_stage: Number(e.partial_stage) || 0,
      closes_stage: Number(e.closes_stage) || 0,
      removed_stage: Number(e.removed_stage) || 0,
      relations: e.relations || [],
      depends_on: e.depends_on || [],
      status: e.status || "propuesto",
      version: Number(e.version) || 1,
    })),
    stage_states: stageStates,
  };

  return contract === "v1" ? toLegacySceneExport(doc) : doc;
}

// Transformación explícita v2 → v1: descarta relaciones, retiro y presencia.
// Quien tenga un consumidor viejo sigue obteniendo el mismo documento de antes.
export function toLegacySceneExport(doc) {
  return {
    contract: {
      scene: LEGACY_SCENE_CONTRACT_VERSION,
      element: ELEMENT_CONTRACT_VERSION,
      stage: LEGACY_STAGE_CONTRACT_VERSION,
      coordinate_system: doc?.contract?.coordinate_system || "normalized_0_1",
    },
    exported_at: doc?.exported_at || new Date().toISOString(),
    scene: doc?.scene || null,
    elements: (doc?.elements || []).map((e) => ({
      id: e.id,
      code: e.code,
      label: e.label,
      type: e.type,
      system_key: e.system_key,
      geometry: e.geometry,
      dimensions: e.dimensions,
      measurement_source: e.measurement_source,
      confidence: e.confidence,
      material: e.material,
      finish: e.finish,
      appears_stage: e.appears_stage,
      closes_stage: e.closes_stage,
      depends_on: e.depends_on,
      status: e.status,
      version: e.version,
    })),
    stage_states: (doc?.stage_states || []).map((s) => ({
      stage_id: s.stage_id,
      stage_order: s.stage_order,
      stage_name: s.stage_name,
      visible: s.visible,
      hidden: s.hidden,
      appearing: s.appearing,
      closing: s.closing,
    })),
  };
}
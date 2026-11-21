// BID Scene Engine — contrato de datos versionado.
//
// La escena, sus elementos y sus estados se pueden exportar en JSON con una
// versión explícita de contrato. Con esto la representación no queda atada a
// Base44 ni a un proveedor de IA: cualquier motor futuro puede consumir el
// mismo documento.
//
// Cambiar la forma del documento = subir la versión del contrato.

export const SCENE_CONTRACT_VERSION = "bid.scene.v1";
export const ELEMENT_CONTRACT_VERSION = "bid.element.v1";
export const STAGE_CONTRACT_VERSION = "bid.stage.v1";

export function buildSceneExport({ scene, elements = [], stageStates = [] }) {
  return {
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
          intervention_regions: scene.intervention_regions || [],
          protected_regions: scene.protected_regions || [],
          identified_objects: scene.identified_objects || [],
        }
      : null,
    elements: (elements || []).map((e) => ({
      id: e.id,
      code: e.element_code || "",
      label: e.label || "",
      type: e.element_type || "",
      system_key: e.system_key || "",
      geometry: e.geometry || {},
      dimensions: e.dimensions || {},
      measurement_source: e.measurement_source || "sin_escala",
      confidence: e.confidence || "sin_dato",
      material: e.material || "",
      finish: e.finish || "",
      appears_stage: Number(e.appears_stage) || 1,
      closes_stage: Number(e.closes_stage) || 0,
      depends_on: e.depends_on || [],
      status: e.status || "propuesto",
      version: Number(e.version) || 1,
    })),
    stage_states: stageStates,
  };
}
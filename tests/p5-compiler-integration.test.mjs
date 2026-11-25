import test from "node:test";
import assert from "node:assert/strict";
import { compileRenderPlan } from "../base44/shared/renderEngine/compiler.js";
import { buildFunctionalGeometry } from "../base44/shared/sceneEngine/functionalGeometry.js";

const region = { label: "Zona de intervención", type: "construct", shape: "rectangle", points: [
  { x: .2, y: .2 }, { x: .7, y: .2 }, { x: .7, y: .8 }, { x: .2, y: .8 },
] };
const stages = [
  { id: "stage-1", stage_key: "estructura", stage_name: "Estructura", stage_order: 1, operation: "construct", requires: [] },
  { id: "stage-2", stage_key: "acabado", stage_name: "Acabado", stage_order: 2, operation: "finish", requires: ["estructura"] },
];
const measure = (key, value) => ({ key, value, unit: "m", source: "declarada", verified: false });

function configuredElement({ id, typology_key, measurements, meta, appears_stage = 1, closes_stage = 0 }) {
  return {
    id, element_key: id, element_type: "otro", label: id, appears_stage, closes_stage,
    geometry: { shape: "rectangle", points: region.points },
    typology_key, measurements,
    technical_meta: {
      ...meta,
      functional_geometry: buildFunctionalGeometry({
        typologyKey: typology_key,
        measurements,
        technicalMeta: meta,
      }),
    },
    relations: [],
  };
}
function context(elements, stage = stages[0]) {
  return {
    scene: {
      id: "scene-fixture", version: 3, source_image_id: "image-fixture",
      image_width: 1200, image_height: 800, intervention_regions: [region],
      protected_regions: [],
    },
    elements,
    sequence: {
      id: "sequence-fixture", source_image_id: "image-fixture", stages_total: 2,
      instructions: "Respetar las dimensiones del elemento existente",
    },
    stage,
    stages,
    systemStages: stages,
    systemElements: [],
    sourceImage: { id: "image-fixture", file_uri: "private/fixtures/source.png", width: 1200, height: 800 },
    session: { id: "session-fixture", visual_project_id: "project-fixture" },
    project: { id: "project-fixture", title: "Integración de geometría funcional" },
    provider: "base44_native",
    operation: stage.operation,
    engineConfig: { models: { construct: "fixture-model", finish: "fixture-model" } },
    now: "2026-11-23T12:00:00.000Z",
  };
}

const tocador = configuredElement({
  id: "tocador", typology_key: "tocador",
  measurements: [measure("ancho", 1.2), measure("altura_funcional", .85), measure("profundidad", .5)],
  meta: { compartimentos: 4, apoyo: "pared", nicho_vertical: true, acabado: "pintura" },
});

const muro = configuredElement({
  id: "muro", typology_key: "muro_divisorio",
  measurements: [measure("longitud", 3.4), measure("altura_libre", 2.5), measure("espesor", .12)],
  meta: { vanos: 2, nicho_vertical: true },
});

test("compila las dos zonas aprobadas con su máscara e instrucciones aunque la escena haya cambiado", () => {
  const input = context([muro, tocador]);
  const left = {
    type: "construccion", shape: "rect", label: "Ventana izquierda", element_id: muro.id,
    points: [{ x: .1, y: .2 }, { x: .35, y: .8 }],
  };
  const right = {
    type: "construccion", shape: "rect", label: "Ventana derecha",
    points: [{ x: .55, y: .2 }, { x: .85, y: .8 }],
  };
  const protectedRegion = {
    type: "conservar", shape: "rect", label: "Marco", points: [{ x: .42, y: .2 }, { x: .5, y: .8 }],
  };
  const approvedDesign = {
    scope: {
      version: 1, source_image_id: "image-fixture", operation: "construct",
      mask_size: { width: 1200, height: 800 }, target_regions: [left, right, protectedRegion],
      element: {
        id: muro.id, geometry: { shape: left.shape, points: left.points }, typology_key: muro.typology_key,
      },
    },
    maskUri: "private:mask-approved",
    instructions: "Cubre las dos ventanas con tablaroca",
    materials: [{ name: "Tablaroca" }],
    preserve: ["Piso"],
    measurements: { width_m: 2.7 },
    elementStage: { element_type: "muro", appears_stage: 1, partial_stage: 0, closes_stage: 0, removed_stage: 0, relations: [], depends_on: [] },
    elementConfiguration: {
      typology_key: "muro_divisorio", geometry_class: "muro",
      measures: [{ key: "longitud", value: 2.7, unit: "m", source: "declarada" }],
    },
  };
  const result = compileRenderPlan({
    ...input, approvedDesign,
    elements: [{ ...muro, appears_stage: 2, removed_stage: 2, element_type: "mueble" }, tocador],
    sequence: { ...input.sequence, mask_uri: "private:other-mask" },
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.plan.intervention_regions.map(({ label }) => label), ["Ventana izquierda", "Ventana derecha"]);
  assert.deepEqual(result.plan.protected_regions.map(({ label }) => label), ["Marco"]);
  assert.deepEqual(result.plan.building_element_ids, [muro.id]);
  assert.equal(result.plan.visible_elements[0].element_type, "muro");
  assert.deepEqual(result.plan.geometry.elements[0].bounds, { x: .1, y: .2, w: .25, h: .6 });
  assert.equal(result.plan.binary_mask_reference, "private:mask-approved");
  assert.deepEqual(result.plan.binary_mask_size, { width: 1200, height: 800 });
  assert.deepEqual(result.plan.visual_constraints.measurements, { width_m: 2.7 });
  assert.equal(result.plan.geometry.elements[0].configuration.measures[0].value, 2.7);
  assert.doesNotMatch(result.plan.prompt_text, /longitud: 3\.4 m/);
  assert.match(result.plan.prompt_text, /Cubre las dos ventanas con tablaroca/);
  assert.match(result.plan.prompt_text, /2 zonas marcadas.*Ventana izquierda.*Ventana derecha/);

  const auto = {
    ...muro, typology_key: "", id: "frozen-part", system_key: "muro_tablaroca",
    technical_meta: { auto_created: true, system_version: 2 }, geometry: { shape: right.shape, points: right.points },
  };
  const scopedAssembly = compileRenderPlan({
    ...input, approvedDesign, system: { id: "muro-v2", system_key: "muro_tablaroca", version: 2 },
    elements: [muro, auto, { ...auto, id: "old-part", technical_meta: { auto_created: true, system_version: 1 } }],
  });
  assert.equal(scopedAssembly.ok, true, JSON.stringify(scopedAssembly.errors));
  assert.deepEqual(scopedAssembly.plan.building_element_ids, [muro.id, "frozen-part"]);

  for (const selected of [null, { ...muro, status: "archivado" }]) {
    const blocked = compileRenderPlan({ ...input, approvedDesign, elements: [selected, tocador].filter(Boolean) });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.errors[0].code, "objeto_aprobado_requiere_revision");
  }
  const incompleteHistory = compileRenderPlan({
    ...input, approvedDesign: { ...approvedDesign, elementStage: null },
  });
  assert.equal(incompleteHistory.errors[0].code, "objeto_aprobado_requiere_revision");
});

test("P5 integración: compileRenderPlan transporta configuración real del tocador", () => {
  const result = compileRenderPlan(context([tocador]));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.plan.geometry.elements.length, 1);
  const config = result.plan.geometry.elements[0].configuration;
  assert.equal(config.geometry_class, "mueble");
  assert.equal(config.typology_key, "tocador");
  assert.equal(config.measures.length, 3);
  assert.equal(config.measures.every((m) => !m.verified), true);
  assert.equal(config.distribution.compartimentos, 4);
  assert.equal(config.distribution.nicho_vertical, undefined);
  assert.match(result.plan.prompt_text, /mobiliario funcional/);
  assert.match(result.plan.prompt_text, /altura_funcional: 0.85 m/);
  assert.equal(result.plan.geometry.bounds.w, .5);
  assert.ok(result.provider_request.prompt.includes("tocador"));
});

test("P5 integración: muro obtiene configuración y texto distintos al tocador", () => {
  const result = compileRenderPlan(context([muro]));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const config = result.plan.geometry.elements[0].configuration;
  assert.equal(config.geometry_class, "muro");
  assert.equal(config.distribution.nicho_vertical, true);
  assert.equal(config.measures.some((m) => m.key === "altura_funcional"), false);
  assert.match(result.plan.prompt_text, /muro_divisorio/);
  assert.doesNotMatch(result.plan.prompt_text, /Es mobiliario funcional/);
});

test("P5 integración: un elemento que aparece en etapa 2 no contamina la etapa 1", () => {
  const next = { ...muro, appears_stage: 2 };
  const first = compileRenderPlan(context([tocador, next], stages[0]));
  const second = compileRenderPlan(context([tocador, next], stages[1]));
  assert.equal(first.ok, true, JSON.stringify(first.errors));
  assert.equal(second.ok, true, JSON.stringify(second.errors));
  assert.deepEqual(first.plan.geometry.elements.map((row) => row.id), ["tocador"]);
  assert.deepEqual(second.plan.geometry.elements.map((row) => row.id), ["tocador", "muro"]);
  assert.doesNotMatch(first.plan.prompt_text, /muro_divisorio/);
  assert.match(second.plan.prompt_text, /muro_divisorio/);
});

test("P5 integración: cambios funcionales invalidan la huella; la recompilación idéntica es idempotente", () => {
  const initial = compileRenderPlan(context([tocador]));
  const identical = compileRenderPlan(context([tocador]));
  const changed = configuredElement({
    id: "tocador", typology_key: "tocador",
    measurements: [measure("ancho", 1.4), measure("altura_funcional", .85), measure("profundidad", .5)],
    meta: { compartimentos: 4, apoyo: "pared" },
  });
  const changedResult = compileRenderPlan(context([changed]));
  assert.equal(initial.ok, true, JSON.stringify(initial.errors));
  assert.equal(identical.ok, true, JSON.stringify(identical.errors));
  assert.equal(changedResult.ok, true, JSON.stringify(changedResult.errors));
  assert.equal(initial.plan.immutable_input_hash, identical.plan.immutable_input_hash);
  assert.notEqual(initial.plan.immutable_input_hash, changedResult.plan.immutable_input_hash);
});

test("P5 integración: elemento heredado sin tipología no adquiere configuración", () => {
  const legacy = { ...tocador, id: "legacy", element_key: "legacy", typology_key: "", measurements: [], technical_meta: {} };
  const result = compileRenderPlan(context([legacy]));
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(Object.hasOwn(result.plan.geometry.elements[0], "configuration"), false);
  assert.doesNotMatch(result.plan.prompt_text, /Es mobiliario funcional/);
});

test("el mueble de tablaroca conserva el bastidor debajo de los paneles y difiere el acabado", () => {
  const cabinet = configuredElement({
    id: "mueble-tv", typology_key: "mueble_tablaroca",
    measurements: [measure("ancho", 1.7), measure("alto", 1.29), measure("profundidad", .30)],
    meta: { entrepanos: 2, acabado: "pintura negra mate" },
  });
  const sequenceStages = ["estructura", "paneles", "juntas", "acabado"].map((key, i) => ({
    id: `stage-${i + 1}`, stage_key: key, stage_name: key, stage_order: i + 1, operation: i === 3 ? "finish" : "construct",
  }));
  const compiled = sequenceStages.map((stage) => {
    const input = context([cabinet], stage);
    return compileRenderPlan({
      ...input, stages: sequenceStages, systemStages: sequenceStages,
      instructions: "Mueble para TV con pintura negra mate",
      materials: [{ name: "Tablaroca", finish: "pintura negra mate" }],
      sequence: { ...input.sequence, stages_total: 4 },
      referenceVariant: { id: "approved-cabinet", source_image_id: "image-fixture", image_uri: "private/cabinet.png" },
    });
  });
  for (const output of compiled) {
    assert.equal(output.ok, true, JSON.stringify(output.errors));
    assert.equal(output.plan.source_image_id, "image-fixture");
    assert.equal(output.plan.reference_images[0].id, "approved-cabinet");
    assert.equal(output.plan.geometry.elements[0].configuration.measures.find((item) => item.key === "alto").value, 1.29);
  }
  const [frame, panels, joints, finish] = compiled.map(({ plan }) => plan);
  assert.deepEqual(frame.stage_state.furniture_phase.visible, ["bastidor"]);
  assert.deepEqual(panels.stage_state.furniture_phase.hidden, ["bastidor"]);
  assert.deepEqual(panels.stage_state.furniture_phase.installed, ["bastidor", "paneles"]);
  assert.deepEqual(joints.stage_state.furniture_phase.visible, ["paneles", "juntas"]);
  assert.match(panels.prompt_text, /mismo bastidor/);
  assert.doesNotMatch(panels.prompt_text, /pintura negra mate/);
  assert.match(finish.prompt_text, /pintura negra mate/);

  const alternate = sequenceStages.map((stage, index) =>
    index ? stage : { ...stage, stage_key: "preparacion", stage_name: "Preparación" });
  const alternateInput = context([cabinet], alternate[0]);
  const alternatePlan = compileRenderPlan({ ...alternateInput, stages: alternate, systemStages: alternate });
  assert.equal(alternatePlan.ok, true, JSON.stringify(alternatePlan.errors));
  assert.equal(Object.hasOwn(alternatePlan.plan.stage_state, "furniture_phase"), false);

  const wrong = context([cabinet], sequenceStages[0]);
  const mismatch = compileRenderPlan({
    ...wrong, stages: sequenceStages, systemStages: sequenceStages,
    sequence: { ...wrong.sequence, system_key: "muro_tablaroca" },
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.errors[0].code, "sistema_incompatible_mueble");
});

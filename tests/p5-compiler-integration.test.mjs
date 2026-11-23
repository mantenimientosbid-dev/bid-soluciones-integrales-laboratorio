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

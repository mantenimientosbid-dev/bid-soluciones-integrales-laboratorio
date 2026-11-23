import test from "node:test";
import assert from "node:assert/strict";
import { buildFunctionalGeometry } from "../base44/shared/sceneEngine/functionalGeometry.js";
import { projectElementConfiguration } from "../base44/shared/renderEngine/elementConfiguration.js";
import { buildPlanDocument } from "../base44/shared/renderEngine/contracts.js";
import { buildRenderPrompt } from "../base44/shared/renderEngine/prompt.js";

const measure = (key, value, unit = "m") =>
  ({ key, value, unit, source: "declarada", verified: false });

function fixture(typology_key, measurements, technical_meta = {}) {
  return {
    id: "elemento-prueba", label: "Elemento de prueba", typology_key,
    measurements, technical_meta: {
      ...technical_meta,
      functional_geometry: buildFunctionalGeometry({
        typologyKey: typology_key, measurements, technicalMeta: technical_meta,
      }),
    },
  };
}

test("P5: tocador conserva tipología, dimensiones no verificadas y distribución", () => {
  const element = fixture("tocador", [
    measure("ancho", 1.2), measure("altura_funcional", 0.85),
    measure("profundidad", 0.5),
  ], { compartimentos: 4, apoyo: "pared", nicho_vertical: true });
  const configuration = projectElementConfiguration(element);
  assert.equal(configuration.geometry_class, "mueble");
  assert.equal(configuration.typology_key, "tocador");
  assert.equal(configuration.measures.length, 3);
  assert.equal(configuration.measures.every((m) => m.verified === false), true);
  assert.equal(configuration.photo_scale_verified, false);
  assert.equal(configuration.distribution.compartimentos, 4);
  assert.equal(configuration.distribution.nicho_vertical, undefined);
});

test("P5: muro conserva propiedades diferentes del tocador", () => {
  const element = fixture("muro_divisorio", [
    measure("longitud", 3.4), measure("altura_libre", 2.5),
    measure("espesor", 0.12),
  ], { vanos: 2, nicho_vertical: true });
  const configuration = projectElementConfiguration(element);
  assert.equal(configuration.geometry_class, "muro");
  assert.equal(configuration.distribution.vanos, 2);
  assert.equal(configuration.distribution.nicho_vertical, true);
  assert.equal(configuration.measures.some((m) => m.key === "altura_funcional"), false);
});

test("P5: elementos heredados sin tipología permanecen sin proyección", () => {
  assert.equal(projectElementConfiguration({ id: "historico", label: "Anterior" }), null);
});

test("P5: prompt nombra mobiliario y medidas sin afirmar escala calibrada", () => {
  const configuration = projectElementConfiguration(fixture("tocador", [
    measure("ancho", 1.2), measure("altura_funcional", 0.85),
    measure("profundidad", 0.5),
  ], { compartimentos: 4 }));
  const plan = {
    operation: "construct",
    stage_order: 1,
    stage_name: "Estructura",
    visible_elements: [{ label: "Tocador" }],
    geometry: { elements: [{ id: "e1", label: "Tocador", configuration }] },
  };
  const { text, sections } = buildRenderPrompt(plan);
  assert.match(text, /tocador/);
  assert.match(text, /mobiliario funcional/);
  assert.match(text, /altura_funcional: 0.85 m/);
  assert.match(text, /no inferir escala física/);
  assert.ok(sections.s5b_configuracion);
});

test("P5: configuración en geometry.elements modifica huella de plan sin cambiar versión", () => {
  const base = {
    stage_id: "stage-1", scene_id: "scene-1", scene_version: 2,
    stage_key: "estructura", stage_order: 1, operation: "construct",
    source_image_id: "image-1", geometry: {
      elements: [{ id: "e1", configuration: { typology_key: "tocador", width: 1.2 } }],
    },
  };
  const first = buildPlanDocument(base);
  const same = buildPlanDocument(base);
  const changed = buildPlanDocument({
    ...base,
    geometry: { elements: [{ id: "e1", configuration: { typology_key: "tocador", width: 1.4 } }] },
  });
  assert.equal(first.idempotency_key, same.idempotency_key);
  assert.notEqual(first.idempotency_key, changed.idempotency_key);
});

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { buildFunctionalGeometry, deriveDimensions } from "../base44/shared/sceneEngine/functionalGeometry.js";
import { barraMeasuresFromInstruction } from "../base44/shared/visualBarra.js";
import * as intervention from "../base44/shared/visualIntervention.js";
import { fieldsForIntervention } from "../src/lib/configurador/fields.js";

const clientKey = Symbol.for("bid.test.visualV4");
const mockSdk = "data:text/javascript," + encodeURIComponent(
  'export function createClientFromRequest() { return globalThis[Symbol.for("bid.test.visualV4")]; }',
);
const hooks = registerHooks({
  resolve(specifier, context, resolve) {
    if (specifier === "npm:@base44/sdk@0.8.54") return { url: mockSdk, shortCircuit: true };
    if (specifier === "base44:runtime") return { url: "data:text/javascript,export const secrets = {};", shortCircuit: true };
    return resolve(specifier, context);
  },
});
const { default: generate } = await import("../base44/functions/visualStudioGenerar/entry.ts");
hooks.deregister();
const { visualObjectTextDetails, requestedFurnitureTypology } = intervention;

const kitchenInstruction = "Construye una barra de tabla roca que adentro pueda ser usada para guardar cosas y arriba para poner cosas, que mida 1.20 de largo, .90 de ancho y 1.3 alto";
const gymInstruction = "Construye un mueble de tabla roca de 1.50 de ancho por 3 de alto que sería hasta arriba que toque con el techo";
const kitchenMeasures = { width_m: 1.2, depth_m: .9, height_m: 1.3 };
const gymMeasures = { width_m: 1.5, height_m: 3 };
const points = [{ x: .22, y: .41 }, { x: .61, y: .37 }, { x: .67, y: .73 }, { x: .19, y: .91 }];
const measure = (key, value, unit = "m") => ({ key, value, unit, source: "declarada", verified: false });

test("C1 lee decimales con cero omitido y excluye medidas de zonas protegidas", () => {
  assert.deepEqual(barraMeasuresFromInstruction(kitchenInstruction), kitchenMeasures);
  assert.deepEqual(barraMeasuresFromInstruction("Barra de 1.20 de largo .90 ancho y 1.3 alto"), kitchenMeasures);
  const text = "Barra de 120 cm de largo, ,90 m de ancho y 1300 mm alto. Conserva la alacena de 4 m de profundidad.";
  assert.deepEqual(barraMeasuresFromInstruction(text), kitchenMeasures);
});

test("C2 persiste la altura de composición declarada y deja fondo y entrepaños opcionales", () => {
  const measurements = [measure("ancho", 150, "cm"), measure("alto", 3000, "mm")];
  const geometry = buildFunctionalGeometry({ typologyKey: "mueble_tablaroca", measurements });
  assert.deepEqual(geometry.functional, { width_m: 1.5, composition_height_m: 3 });
  assert.deepEqual(deriveDimensions(geometry), gymMeasures);
  assert.equal(geometry.functional_trace.some((trace) => trace.key === "profundidad"), false);
  const { fields } = fieldsForIntervention("mueble_tablaroca");
  for (const key of ["profundidad", "entrepanos"]) {
    assert.equal(fields.find((field) => field.key === key)?.required, false, key);
  }
});

test("C2 interpreta frente y altura en la pareja escrita y mantiene por definir el fondo", () => {
  const details = visualObjectTextDetails("mueble_tablaroca", "Mueble de tablaroca de 1.50 X 3.00 hasta el techo");
  assert.deepEqual(details, { measurements: gymMeasures, material: "Tablaroca", reachesCeiling: true });
});

test("la descripción sugiere tipología solo en una petición afirmativa e inequívoca", () => {
  assert.equal(requestedFurnitureTypology(kitchenInstruction), "barra");
  assert.equal(requestedFurnitureTypology(gymInstruction), "mueble_tablaroca");
  assert.equal(requestedFurnitureTypology("No construyas un mueble de tabla roca"), "");
  assert.equal(requestedFurnitureTypology("Conserva el mueble de tablaroca existente"), "");
  assert.equal(requestedFurnitureTypology("Construye un muro junto al mueble de tabla roca"), "");
  assert.equal(requestedFurnitureTypology("Construye un mueble de tabla roca o un muro"), "");
  assert.equal(requestedFurnitureTypology("Construye un mueble de tabla roca. Construye una barra de tablaroca."), "");
  assert.equal(requestedFurnitureTypology("Construye un mueble de tablaroca y agrega un muro"), "");
});

test("una pareja de medidas admite puntuación y unidad común explícita, y rechaza números parciales", () => {
  const measures = (text) => visualObjectTextDetails("mueble_tablaroca", text).measurements;
  assert.deepEqual(measures("mueble de 1.25 x 2.45, de piso al techo"), { width_m: 1.25, height_m: 2.45 });
  assert.deepEqual(measures("mueble de 125 x 245 cm"), { width_m: 1.25, height_m: 2.45 });
  assert.deepEqual(measures("mueble de 1.25 x 2.45e2"), {});
  assert.deepEqual(measures("mueble de 1.25 m x 245"), {});
});

async function submitFixture(t, { typology, instructions, linked, recorded = [], visualWork, bodyFields = {} }) {
  const source = { id: "photo", visual_session_id: "session", file_uri: "private:photo", width: 120, height: 80 };
  const scene = { id: "scene", visual_session_id: "session", source_image_id: source.id };
  const element = {
    id: "element", visual_scene_id: scene.id, typology_key: typology, label: "Objeto de prueba",
    geometry: { shape: "polygon", points: [{ x: .2, y: .4 }, ...points.slice(1)] },
    measurements: recorded, technical_meta: {},
  };
  const region = {
    id: "selected", visual_session_id: "session", source_image_id: source.id, type: "construccion",
    shape: "polygon", label: `Elemento · ${typology}`, points,
    ...(linked ? { element_id: element.id } : {}),
    ...(visualWork ? { visual_work: visualWork } : {}),
  };
  const protectedRegion = {
    ...region, id: "protected", type: "conservar", label: "Banco existente", shape: "rect",
    points: [{ x: .72, y: .3 }, { x: .92, y: .72 }], element_id: "",
  };
  const unrelated = {
    ...region, id: "unrelated", label: "Vitrina ajena", shape: "rect",
    points: [{ x: .02, y: .2 }, { x: .15, y: .65 }], element_id: "",
  };
  let request, job, usageEvent;
  globalThis[clientKey] = {
    auth: { me: async () => ({ id: "tester", role: "admin" }) },
    entities: { VisualVariant: { create: async (fields) => ({ id: "variant", ...fields }) } },
    integrations: { Core: { UploadPrivateFile: async () => ({ file_uri: "private:fixture-output" }) } },
    asServiceRole: {
      entities: {
        VisualSession: { get: async () => ({ id: "session", visual_project_id: "project" }) },
        VisualProject: { get: async () => ({ id: "project" }) },
        SourceImage: { get: async () => source },
        EditRegion: { filter: async () => [region, protectedRegion, unrelated] },
        BuildingElement: { get: async () => element },
        VisualScene: { get: async () => scene },
        ConstructionTypology: { filter: async ({ key }) => [{ key, label: "Mueble de tablaroca", active: true }] },
        VisualEngineConfig: { list: async () => [] },
        AIProcessingJob: {
          filter: async () => [],
          create: async (fields) => (job = { id: "job", ...fields }),
          update: async () => null,
        },
        VisualUsagePeriod: {
          filter: async ({ period_key }) => [{ id: "period", period_key, max_generations: 10 }],
          update: async () => null,
        },
        VisualUsageEvent: {
          filter: async () => usageEvent ? [usageEvent] : [],
          create: async (fields) => (usageEvent = { id: "usage", ...fields }),
          get: async () => usageEvent,
          update: async () => null,
        },
      },
      integrations: { Core: {
        UploadPrivateFile: async () => ({ file_uri: "private:fixture-mask" }),
        CreateFileSignedUrl: async ({ file_uri }) => ({ signed_url: `signed:${file_uri}` }),
        GenerateImage: async (fields) => { request = fields; return { url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOTsAAAAASUVORK5CYII=" }; },
      } },
    },
  };
  t.after(() => { delete globalThis[clientKey]; });
  const response = await generate(new Request("https://test.invalid/visualStudioGenerar", {
    method: "POST", body: JSON.stringify({
      session_id: "session", source_image_id: source.id, operation: "construct", mask_operation: "construct",
      mask_uri: "private:fixture-mask", mask_width: source.width, mask_height: source.height, instructions,
      target_regions: [region, protectedRegion], ...(linked ? { target_element_id: element.id } : {}),
      ...bodyFields,
    }),
  }));
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.status, "completado");
  assert.equal(result.variant.status, "pendiente");
  assert.deepEqual(request.existing_image_urls, ["signed:private:photo", "signed:private:fixture-mask"]);
  assert.equal(result.variant.design_scope.element.typology_key, typology);
  assert.deepEqual(result.variant.design_scope.element.geometry.points, points);
  assert.deepEqual(result.variant.design_scope.target_regions.map(({ id }) => id), ["selected", "protected"]);
  assert.match(request.prompt, /Banco existente/);
  assert.doesNotMatch(request.prompt, /Vitrina ajena|Vidrio ajeno/);
  return { request, variant: result.variant, configuration: job.engine_meta.design_element_configuration };
}

test("C1 nativo recibe la redacción original, material y medidas coherentes para una barra con ficha parcial", async (t) => {
  const { request, variant, configuration } = await submitFixture(t, {
    typology: "barra", instructions: kitchenInstruction, linked: true, recorded: [measure("longitud", 120, "cm")],
  });
  assert.deepEqual(variant.measurements, kitchenMeasures);
  assert.deepEqual(variant.materials, [{ name: "Tablaroca" }]);
  assert.equal(configuration.distribution.almacenamiento, "abierto");
  assert.deepEqual(configuration.measures.map(({ key, value, unit, verified }) => ({ key, value, unit, verified })), [
    { key: "longitud", value: 120, unit: "cm", verified: false },
    { key: "profundidad", value: .9, unit: "m", verified: false },
    { key: "altura_barra", value: 1.3, unit: "m", verified: false },
  ]);
  assert.ok(request.prompt.includes(kitchenInstruction));
  assert.match(request.prompt, /cubierta superior.*almacenamiento interior abierto, sin puertas ni cajones/);
  assert.match(request.prompt, /largo frontal 1\.2 m.*profundidad 0\.9 m.*alto 1\.3 m/);
});

test("C2 guía envía ancho y alto, identifica mueble funcional y omite fondo ajeno", async (t) => {
  const { request, variant, configuration } = await submitFixture(t, {
    typology: "mueble_tablaroca", instructions: gymInstruction, linked: false,
    bodyFields: { measurements: { width_m: 5, depth_m: 4 }, materials: [{ name: "Vidrio ajeno" }] },
  });
  assert.deepEqual(variant.measurements, gymMeasures);
  assert.deepEqual(variant.materials, [{ name: "Tablaroca" }]);
  assert.deepEqual(configuration.measures.map(({ key, value, unit, verified }) => ({ key, value, unit, verified })), [
    { key: "ancho", value: 1.5, unit: "m", verified: false },
    { key: "alto", value: 3, unit: "m", verified: false },
  ]);
  assert.equal(configuration.distribution.hasta_plafon, true);
  assert.ok(request.prompt.includes(gymInstruction));
  assert.match(request.prompt, /mueble funcional.*(?:muro|cerramiento)/i);
  assert.match(request.prompt, /plafón.*(?:encuadre|perspectiva)/i);
  assert.match(request.prompt, /profundidad.*por definir/i);
  assert.match(request.prompt, /entrepaños.*(?:indicad|declarad)/i);
  assert.doesNotMatch(request.prompt, /profundidad 4 m/);
});

test("C2 vinculado proyecta las medidas de su ficha aunque el cuerpo tenga otros datos", async (t) => {
  const { request, variant, configuration } = await submitFixture(t, {
    typology: "mueble_tablaroca", instructions: "Construye un mueble de tabla roca de 1.50 de ancho por 3 de alto",
    linked: true, recorded: [measure("ancho", 150, "cm"), measure("alto", 3)],
    bodyFields: { measurements: { width_m: 5, depth_m: 4 }, materials: [{ name: "Vidrio ajeno" }] },
  });
  assert.deepEqual(variant.measurements, gymMeasures);
  assert.deepEqual(variant.materials, [{ name: "Tablaroca" }]);
  assert.equal(configuration.measures.find(({ key }) => key === "ancho").unit, "cm");
  assert.doesNotMatch(request.prompt, /hasta el plafón|profundidad 4 m/i);
});

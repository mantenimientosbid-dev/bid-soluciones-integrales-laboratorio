import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { buildProposalScope, loadApprovedProposalDesign, buildProposalGeneration } from "../base44/shared/visualProposalScope.js";
import { buildFunctionalGeometry, deriveDimensions } from "../base44/shared/sceneEngine/functionalGeometry.js";
import { compileRenderPlan } from "../base44/shared/renderEngine/compiler.js";
import { barraMeasuresFromInstruction, resolveBarraStorage } from "../base44/shared/visualBarra.js";
import { buildStagePrompt } from "../base44/shared/visualStudioStagePrompt.js";

const clientKey = Symbol.for("bid.test.visualBarra");
const mockSdk = "data:text/javascript," + encodeURIComponent(
  'export function createClientFromRequest() { return globalThis[Symbol.for("bid.test.visualBarra")]; }',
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

const instruction = "Construye una barra de tablaroca que adentro pueda ser usada para guardar cosas y arriba para poner cosas, que mida 1.20 m de largo, 0.90 m de ancho y 1.30 m de alto";
const points = [{ x: .34, y: .38 }, { x: .6, y: .34 }, { x: .65, y: .74 }, { x: .3, y: .8 }];
const session = { id: "kitchen-session", visual_project_id: "project" };
const source = { id: "kitchen-photo", visual_session_id: session.id, file_uri: "private:kitchen", width: 1200, height: 800 };
const scene = { id: "kitchen-scene", visual_session_id: session.id, source_image_id: source.id };
const barRegion = {
  id: "bar-region", visual_session_id: session.id, source_image_id: source.id,
  type: "construccion", shape: "polygon", points, label: "Elemento · barra", element_id: "bar",
};
const keep = {
  id: "keep", visual_session_id: session.id, source_image_id: source.id,
  type: "conservar", shape: "rect", label: "Ventana de la cocina", points: [{ x: .05, y: .2 }, { x: .2, y: .8 }],
};
const fixture = {
  id: "unrelated-fixture", visual_session_id: session.id, source_image_id: source.id,
  type: "construccion", shape: "rect", label: "Vitrina de aluminio", points: [{ x: .75, y: .2 }, { x: .9, y: .8 }],
};
const measure = (key, value, unit = "m") => ({ key, value, unit, source: "declarada", verified: false });
const element = {
  id: "bar", visual_scene_id: scene.id, visual_session_id: session.id, element_type: "otro", typology_key: "barra",
  label: "Barra de cocina", appears_stage: 1,
  geometry: { shape: "polygon", points: [{ x: .3, y: .3 }, ...points.slice(1)] },
  measurements: [measure("longitud", 120, "cm"), measure("profundidad", .9), measure("altura_barra", 1300, "mm")],
  technical_meta: { visual_material: "Tablaroca" },
};
const body = {
  source_image_id: source.id, source_image_uri: source.file_uri, mask_uri: "private:bar-mask", mask_width: 1200,
  mask_height: 800, mask_operation: "construct", target_regions: [barRegion, keep], target_element_id: element.id,
  instructions: instruction, materials: [{ name: "Aluminio de otra región" }], preserve: ["Piso existente"],
  measurements: { width_m: 4, depth_m: 3, height_m: 2 },
};
const dimensions = { width_m: 1.2, height_m: 1.3, depth_m: .9 };
const scopeArgs = { session, source, scene, body, operation: "construct", element, storedRegions: [fixture, barRegion, keep] };
const stages = [{ id: "stage-1", stage_key: "estructura", stage_name: "Estructura", stage_order: 1, operation: "construct" }];

test("la propuesta de barra acepta su zona protegida y rechaza mezclarla con otra intervención", () => {
  const mixed = { ...body, target_regions: [barRegion, fixture, keep] };
  assert.throws(() => buildProposalScope({ ...scopeArgs, body: mixed }), /Selecciona una sola barra/);
  const guide = { ...barRegion, element_id: "" };
  assert.throws(() => buildProposalScope({ ...scopeArgs, element: null, storedRegions: [guide, fixture, keep],
    body: { ...mixed, target_element_id: undefined, target_regions: [guide, fixture, keep] } }), /Selecciona una sola barra/);
  assert.deepEqual(buildProposalScope(scopeArgs).target_regions.map(({ id }) => id), [barRegion.id, keep.id]);
});

test("la barra convierte sus medidas declaradas a la geometría funcional en metros", () => {
  const geometry = buildFunctionalGeometry({ typologyKey: "barra", measurements: element.measurements });
  assert.deepEqual(deriveDimensions(geometry), { ...dimensions, thickness_m: 0 });
  assert.deepEqual(geometry.functional_trace, [
    { slot: "width_m", ...measure("longitud", 120, "cm") },
    { slot: "depth_m", ...measure("profundidad", .9) },
    { slot: "counter_height_m", ...measure("altura_barra", 1300, "mm") },
  ]);
});

test("la solicitud del proveedor usa el contorno editado, el material real y almacenamiento abierto para la instrucción de cocina", async (t) => {
  let submitted, job, usageEvent;
  globalThis[clientKey] = {
    auth: { me: async () => ({ id: "tester", role: "admin" }) },
    entities: { VisualVariant: { create: async (fields) => ({ id: "new-variant", ...fields }) } },
    integrations: { Core: { UploadPrivateFile: async () => ({ file_uri: "private:render" }) } },
    asServiceRole: {
      entities: {
        VisualSession: { get: async () => session },
        VisualProject: { get: async () => ({ id: session.visual_project_id }) },
        SourceImage: { get: async () => source },
        EditRegion: { filter: async () => scopeArgs.storedRegions },
        BuildingElement: { get: async () => element },
        VisualScene: { get: async () => scene },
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
          create: async (fields) => (usageEvent = { id: "event", ...fields }),
          get: async () => usageEvent,
          update: async () => null,
        },
      },
      integrations: { Core: {
        CreateFileSignedUrl: async ({ file_uri }) => ({ signed_url: `signed:${file_uri}` }),
        GenerateImage: async (request) => { submitted = request; return { url: "data:image/png;base64,AA==" }; },
      } },
    },
  };
  t.after(() => { delete globalThis[clientKey]; });
  const response = await generate(new Request("https://test.invalid/visualStudioGenerar", {
    method: "POST", body: JSON.stringify({ ...body, session_id: session.id, operation: "construct" }),
  }));
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.status, "completado");
  assert.deepEqual(result.variant.design_scope.element.geometry, { shape: "polygon", points });
  assert.deepEqual(result.variant.design_scope.target_regions.map(({ id }) => id), ["bar-region", "keep"]);
  assert.deepEqual(result.variant.measurements, dimensions);
  assert.deepEqual(result.variant.materials, [{ name: "Tablaroca" }]);
  assert.equal(job.engine_meta.design_element_configuration.distribution.almacenamiento, "abierto");
  assert.deepEqual(submitted.existing_image_urls, ["signed:private:kitchen", "signed:private:bar-mask"]);
  assert.ok(submitted.prompt.includes(instruction));
  assert.match(submitted.prompt, /Tablaroca/);
  assert.match(submitted.prompt, /largo frontal 1\.2 m.*profundidad 0\.9 m.*alto 1\.3 m/);
  assert.match(submitted.prompt, /cubierta superior.*almacenamiento interior abierto/i);
  assert.match(submitted.prompt, /sin puertas ni cajones/i);
  assert.match(submitted.prompt, /\(34%, 38%\).*\(60%, 34%\).*\(65%, 74%\).*\(30%, 80%\)/);
  assert.match(submitted.prompt, /Ventana de la cocina/);
  assert.doesNotMatch(submitted.prompt, /Vitrina|Aluminio de otra región/);
});

test("la barra respeta las puertas pedidas y conserva la interpretación aprobada al compilar", async () => {
  const requested = { ...body, instructions: instruction + ". Quiero puertas para el almacenamiento de la barra." };
  const scope = buildProposalScope({ ...scopeArgs, body: requested });
  const generation = buildProposalGeneration({ body: requested, scope, element, operation: "construct" });
  assert.equal(generation.elementConfiguration.distribution.almacenamiento, "puertas");
  assert.match(generation.prompt, /almacenamiento interior con puertas/i);
  assert.doesNotMatch(generation.prompt, /sin puertas ni cajones/i);

  const approvedDesign = await loadApprovedProposalDesign({ entities: {
    AIProcessingJob: { filter: async () => [{
      visual_variant_id: "bar-design", mask_url: body.mask_uri, engine_meta: {
        design_scope: scope, source_image_id: source.id, instructions: generation.instructions,
        materials: generation.materials, preserve_items: generation.preserve, measurements: generation.measurements,
        design_element_configuration: generation.elementConfiguration, design_element_stage: generation.elementStage,
      },
    }] },
    BuildingElement: { get: async () => element },
  } }, { id: "bar-design", visual_session_id: session.id, source_image_id: source.id, status: "aprobada", image_uri: "private:approved" });

  const result = compileRenderPlan({
    scene, session, sourceImage: source, sequence: { id: "seq", stages_total: 1 }, stage: stages[0], stages, provider: "base44_native",
    approvedDesign, elements: [{ ...element, technical_meta: { visual_material: "Acero", almacenamiento: "cajones" } },
      { ...element, id: fixture.id, label: fixture.label, typology_key: "tocador", geometry: fixture }],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.plan.intervention_regions[0].points, points);
  assert.deepEqual(result.plan.geometry.selected_object.geometry, { shape: "polygon", points });
  assert.deepEqual(result.plan.building_element_ids, ["bar"]);
  assert.deepEqual(result.plan.visual_constraints.measurements, dimensions);
  assert.equal(result.plan.geometry.elements[0].configuration.distribution.almacenamiento, "puertas");
  assert.match(result.provider_request.prompt, /almacenamiento interior con puertas/i);
  assert.doesNotMatch(result.provider_request.prompt, /Vitrina|Acero/);
});

test("la guía sin ficha usa su alcance guardado y una tipología activa del catálogo", async () => {
  const guide = {
    ...barRegion, element_id: "",
    visual_work: { instructions: instruction, materials: [{ name: "Tablaroca" }], measurements: dimensions },
  };
  const args = {
    ...scopeArgs, element: null, body: { ...body, target_element_id: undefined }, storedRegions: [guide, keep, fixture],
  };
  const catalog = [{ key: "barra", label: "Barra de tablaroca", active: true }];
  const scope = buildProposalScope({ ...args, typologies: catalog });
  assert.deepEqual(scope.element, {
    guide_region_id: guide.id, label: "Barra de tablaroca", typology_key: "barra", geometry: { shape: "polygon", points },
  });
  assert.equal(buildProposalScope(args).element, null);
  assert.equal(buildProposalScope({ ...args, typologies: [{ ...catalog[0], active: false }] }).element, null);
  const generation = buildProposalGeneration({ body: args.body, scope, operation: "construct", storedRegions: args.storedRegions });
  assert.equal(generation.elementStage, null);
  assert.deepEqual(generation.measurements, dimensions);
  assert.deepEqual(generation.materials, [{ name: "Tablaroca" }]);
  assert.equal(generation.elementConfiguration.distribution.almacenamiento, "abierto");
  const approvedDesign = await loadApprovedProposalDesign({ entities: {
    AIProcessingJob: { filter: async () => [{
      visual_variant_id: "bar-guide", mask_url: body.mask_uri, engine_meta: {
        design_scope: scope, source_image_id: source.id, instructions: generation.instructions,
        materials: generation.materials, preserve_items: generation.preserve, measurements: generation.measurements,
        design_element_configuration: generation.elementConfiguration,
      },
    }] },
  } }, { id: "bar-guide", visual_session_id: session.id, source_image_id: source.id, status: "aprobada", image_uri: "private:approved-guide" });
  const result = compileRenderPlan({
    scene, session, sourceImage: source, sequence: { id: "seq", stages_total: 1 }, stage: stages[0], stages, provider: "base44_native",
    approvedDesign,
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.plan.geometry.selected_object.geometry.points, points);
  assert.deepEqual(result.plan.building_element_ids, []);
  assert.match(result.provider_request.prompt, /almacenamiento interior abierto/i);
});

test("solo un cierre solicitado cambia el almacenamiento abierto de la guía", () => {
  assert.equal(resolveBarraStorage("", "Construye la barra sin puertas y conserva las puertas existentes"), "abierto");
  assert.equal(resolveBarraStorage("", "Construye una barra con cajones"), "cajones");
  assert.equal(resolveBarraStorage("", "Construye una barra con puertas del refrigerador intactas"), "abierto");
  assert.equal(resolveBarraStorage("", "Construye una barra con puertas o cajones"), "abierto");
  assert.equal(resolveBarraStorage("", "Construye una barra tal vez con puertas"), "abierto");
  assert.equal(resolveBarraStorage("", "Construye una barra de tablaroca. Quiero mantener la alacena con puertas"), "abierto");
  assert.equal(resolveBarraStorage("", "Construye una barra de tablaroca sin puertas pero con cajones"), "cajones");
  assert.equal(resolveBarraStorage("", "Instala dos cajones en la barra"), "cajones");
  assert.equal(resolveBarraStorage("", "Haz la barra con puertas, conserva la ventana"), "puertas");
  assert.equal(resolveBarraStorage("", "Construye la barra. Agrega puertas al mueble de cocina"), "abierto");
  assert.equal(resolveBarraStorage("abierto", "Construye una barra con puertas"), "abierto");
  assert.equal(resolveBarraStorage("cajones", instruction), "cajones");
});

test("las medidas de objetos protegidos no sustituyen las medidas de la barra", () => {
  assert.deepEqual(barraMeasuresFromInstruction(`${instruction}. Conserva la alacena que mide 4 m de alto.`), dimensions);
  assert.deepEqual(barraMeasuresFromInstruction(`${instruction}, conserva intacta la alacena.`), dimensions);
});

test("la barra conserva el acabado registrado junto a la tablaroca declarada", () => {
  const finished = { ...element, technical_meta: { acabado: "Pintura blanca" } };
  const scope = buildProposalScope({ ...scopeArgs, element: finished });
  const { materials } = buildProposalGeneration({ body, scope, element: finished, operation: "construct" });
  assert.deepEqual(materials, [{ name: "Tablaroca", finish: "Pintura blanca" }]);
});

test("el flujo heredado de etapas conserva el contorno aprobado y reserva el cierre para su fase", () => {
  const scope = buildProposalScope(scopeArgs);
  const approved = buildProposalGeneration({
    body: { ...body, instructions: instruction + ". Quiero puertas para el almacenamiento de la barra." },
    scope, element, operation: "construct",
  });
  const input = {
    stage_name: "Bastidor", stage_order: 1, total_stages: 4,
    instructions: approved.instructions, materials: approved.materials, measurements: approved.measurements,
  };
  const prompt = buildStagePrompt({ ...input, approvedDesign: { ...approved, scope } });
  assert.match(prompt, /Contorno aprobado.*\(34%, 38%\).*\(65%, 74%\)/);
  assert.match(prompt, /almacenamiento interior con puertas.*fase correspondiente/);
  assert.match(prompt, /largo frontal 1\.2 m.*profundidad 0\.9 m.*alto 1\.3 m/);
  assert.match(prompt, /Ventana de la cocina/);
  assert.doesNotMatch(buildStagePrompt(input), /Contorno aprobado|largo frontal/);
});

test("las etapas conservan el contorno aprobado y solo muestran la barra en su estado visible", () => {
  const scoped = { ...element, appears_stage: 2, partial_stage: 2, closes_stage: 3, removed_stage: 4 };
  const scope = buildProposalScope({ ...scopeArgs, element: scoped });
  const approved = buildProposalGeneration({ body, scope, element: scoped, operation: "construct" });
  const approvedDesign = { ...approved, scope, maskUri: body.mask_uri };
  const sequenceStages = ["Preparación", "Montaje", "Ocultamiento", "Retiro"].map((name, index) => ({
    id: `stage-${index + 1}`, stage_key: `stage-${index + 1}`, stage_name: name, stage_order: index + 1, operation: "construct",
  }));

  for (const stage of sequenceStages) {
    const result = compileRenderPlan({
      scene, session, sourceImage: source, sequence: { id: "seq", stages_total: 4 },
      stages: sequenceStages, stage, provider: "base44_native", approvedDesign, elements: [element],
    });
    assert.equal(result.ok, true, JSON.stringify(result.errors));
    assert.deepEqual(result.plan.geometry.selected_object.geometry.points, points);
    assert.equal(result.plan.binary_mask_reference, body.mask_uri);

    const legacyPrompt = buildStagePrompt({
      ...stage, total_stages: 4, instructions: approvedDesign.instructions, materials: approvedDesign.materials, approvedDesign,
    });
    for (const prompt of [result.provider_request.prompt, legacyPrompt]) {
      assert.match(prompt, /Contorno aprobado.*\(34%, 38%\).*\(65%, 74%\)/);
      if (stage.stage_order === 2) {
        assert.match(prompt, /almacenamiento interior abierto/);
      } else {
        assert.match(prompt, /barra.*(?:no debe aparecer|no debe verse)/i);
        assert.doesNotMatch(prompt, /almacenamiento interior|Construye una barra de tablaroca/);
      }
    }
  }
});


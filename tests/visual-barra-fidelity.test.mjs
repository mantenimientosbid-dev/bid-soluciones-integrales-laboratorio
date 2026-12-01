import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { inflateSync } from "node:zlib";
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
const { default: interpret } = await import("../base44/functions/visualStudioBidai/entry.ts");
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

function proposalClient(t, { photo = source, savedRegions = scopeArgs.storedRegions, catalogAvailable = true,
  output = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOTsAAAAASUVORK5CYII=" } = {}) {
  const captured = { signed: [], updates: [], variants: [], uploads: [] };
  let usageEvent;
  const client = {
    auth: { me: async () => ({ id: "tester", role: "admin" }) },
    entities: { VisualVariant: { create: async (fields) => {
      captured.variants.push(fields);
      return { id: "new-variant", ...fields };
    } } },
    integrations: { Core: { UploadPrivateFile: async ({ file }) => {
      captured.uploads.push(file);
      return { file_uri: file.name.startsWith("mascara-") ? "private:server-mask" : "private:render" };
    } } },
    asServiceRole: {
      entities: {
        VisualSession: { get: async () => session },
        VisualProject: { get: async () => ({ id: session.visual_project_id }) },
        SourceImage: { get: async () => photo },
        EditRegion: { filter: async () => savedRegions, get: async (id) => savedRegions.find((region) => region.id === id) },
        BuildingElement: { get: async () => element },
        VisualScene: { get: async () => scene },
        ConstructionTypology: { filter: async ({ key }) => catalogAvailable ? [{ key, label: "Mueble de tablaroca", active: true }] : [] },
        VisualEngineConfig: { list: async () => [] },
        AIProcessingJob: {
          filter: async () => [],
          create: async (fields) => (captured.job = { id: "job", ...fields }),
          update: async (_id, fields) => captured.updates.push(fields),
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
        CreateFileSignedUrl: async ({ file_uri }) => {
          captured.signed.push(file_uri);
          return { signed_url: `signed:${file_uri}` };
        },
        GenerateImage: async (request) => { captured.submitted = request; return { url: output }; },
        InvokeLLM: async (request) => {
          captured.interpretation = request;
          return { measurements: { height_m: 12, depth_m: 4 }, materials: [{ name: "Concreto" }] };
        },
      } },
    },
  };
  client.asServiceRole.integrations.Core.UploadPrivateFile = client.integrations.Core.UploadPrivateFile;
  globalThis[clientKey] = client;
  t.after(() => { delete globalThis[clientKey]; });
  return captured;
}

const requestProposal = (payload) => generate(new Request("https://test.invalid/visualStudioGenerar", {
  method: "POST", body: JSON.stringify({ ...payload, session_id: session.id, operation: "construct" }),
}));

test("la solicitud del proveedor usa el contorno editado, el material real y almacenamiento abierto para la instrucción de cocina", async (t) => {
  const captured = proposalClient(t);
  const response = await requestProposal(body);
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(result.status, "completado");
  assert.deepEqual(result.variant.design_scope.element.geometry, { shape: "polygon", points });
  assert.deepEqual(result.variant.design_scope.target_regions.map(({ id }) => id), ["bar-region", "keep"]);
  assert.deepEqual(result.variant.measurements, dimensions);
  assert.deepEqual(result.variant.materials, [{ name: "Tablaroca" }]);
  const { job, submitted } = captured;
  assert.equal(job.engine_meta.design_element_configuration.distribution.almacenamiento, "abierto");
  assert.deepEqual(submitted.existing_image_urls, ["signed:private:kitchen", "signed:private:server-mask"]);
  assert.equal(result.variant.mask_uri, "private:server-mask");
  assert.ok(submitted.prompt.includes(instruction));
  assert.match(submitted.prompt, /Tablaroca/);
  assert.match(submitted.prompt, /largo frontal 1\.2 m.*profundidad 0\.9 m.*alto 1\.3 m/);
  assert.match(submitted.prompt, /cubierta superior.*almacenamiento interior abierto/i);
  assert.match(submitted.prompt, /sin puertas ni cajones/i);
  assert.match(submitted.prompt, /\(34%, 38%\).*\(60%, 34%\).*\(65%, 74%\).*\(30%, 80%\)/);
  assert.match(submitted.prompt, /Ventana de la cocina/);
  assert.doesNotMatch(submitted.prompt, /Vitrina|Aluminio de otra región/);
});

test("la máscara enviada de dos superficies proviene de la foto guardada y conserva el solape protegido", async (t) => {
  const photo = { ...source, width: 20, height: 10 };
  const left = { ...fixture, id: "window-left", points: [{ x: .1, y: .2 }, { x: .4, y: .8 }] };
  const right = { ...fixture, id: "window-right", points: [{ x: .6, y: .2 }, { x: .9, y: .8 }] };
  const protectedFrame = { ...keep, points: [{ x: .15, y: .4 }, { x: .25, y: .7 }] };
  const savedRegions = [left, right, protectedFrame];
  const captured = proposalClient(t, { photo, savedRegions });
  const response = await requestProposal({ ...body, target_element_id: undefined, target_regions: savedRegions,
    mask_width: 20, mask_height: 10, mask_uri: "private:unassociated", instructions: "Cubrir ambas superficies y conservar el marco." });
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.deepEqual(captured.signed, ["private:kitchen", "private:server-mask"]);
  assert.deepEqual(result.variant.design_scope.target_regions.map(({ id }) => id), [left.id, right.id, protectedFrame.id]);
  const png = Buffer.from(await captured.uploads[0].arrayBuffer());
  assert.equal(png.readUInt32BE(16), 20);
  assert.equal(png.readUInt32BE(20), 10);
  assert.equal(png[25], 0, "grayscale PNG");
  const compressed = [];
  for (let i = 8; i < png.length;) {
    const length = png.readUInt32BE(i);
    if (png.toString("ascii", i + 4, i + 8) === "IDAT") compressed.push(png.subarray(i + 8, i + 8 + length));
    i += 12 + length;
  }
  const pixels = inflateSync(Buffer.concat(compressed));
  const pixel = (x, y) => pixels[y * 21 + x + 1];
  assert.deepEqual([pixel(6, 5), pixel(14, 5), pixel(3, 5), pixel(10, 5), pixel(0, 0)], [255, 255, 0, 0, 0]);
});

test("una respuesta sin una imagen guardable termina el trabajo sin crear una propuesta", async (t) => {
  const captured = proposalClient(t, { output: "data:text/html,resultado%20no%20disponible" });
  const response = await requestProposal(body);
  assert.equal(response.status, 502);
  assert.equal(captured.variants.length, 0);
  assert.equal(captured.updates.at(-1)?.status, "error");
});

test("una marca rectangular genérica de gimnasio mantiene la identidad explícita del mueble", async (t) => {
  const captured = proposalClient(t, { savedRegions: [fixture] });
  const response = await requestProposal({ ...body, target_element_id: undefined, target_regions: [fixture],
    instructions: "Construye un mueble de tabla roca de 1.50 de ancho por 3 de alto que sería hasta arriba que toque con el techo" });
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(result.variant.design_scope.element?.geometry, { shape: "rect", points: fixture.points });
  assert.equal(result.variant.design_scope.element?.typology_key, "mueble_tablaroca");
  assert.deepEqual(result.variant.measurements, { width_m: 1.5, height_m: 3 });
  assert.match(captured.submitted.prompt, /mueble/i);
});

test("una solicitud de otra fotografía se detiene antes de firmar o enviar imágenes", async (t) => {
  const captured = proposalClient(t);
  const response = await requestProposal({ ...body, source_image_id: "otra-foto" });
  assert.equal(response.status, 400);
  assert.deepEqual(captured.signed, []);
  assert.equal(captured.submitted, undefined);
});

test("una foto histórica sin resolución registrada no genera una máscara a escala supuesta", async (t) => {
  const captured = proposalClient(t, { photo: { ...source, width: 0, height: 0 } });
  const response = await requestProposal(body);
  assert.equal(response.status, 400);
  assert.equal(captured.submitted, undefined);
  assert.deepEqual(captured.signed, []);
});

test("una descripción de mueble no reclasifica una barra elegida ni genera sin un catálogo activo", async (t) => {
  const instructions = "Construye un mueble de tabla roca de 1.50 de ancho por 3 de alto";
  assert.throws(() => buildProposalScope({ ...scopeArgs, body: { ...body, instructions } }), /figura y la descripción/);
  const captured = proposalClient(t, { savedRegions: [fixture], catalogAvailable: false });
  const response = await requestProposal({ ...body, target_element_id: undefined, target_regions: [fixture], instructions });
  assert.equal(response.status, 409);
  assert.equal(captured.submitted, undefined);
});

test("bytes corruptos con cabecera image/png tampoco se publican como propuesta", async (t) => {
  const captured = proposalClient(t, { output: "data:image/png;base64,AA==" });
  const response = await requestProposal(body);
  assert.equal(response.status, 502);
  assert.equal(captured.variants.length, 0);
  assert.equal(captured.updates.at(-1)?.status, "error");
});

test("BIDAI conserva el tipo y deja sin definir el fondo si el modelo lo inventa", async (t) => {
  const guide = { ...barRegion, label: "Elemento · mueble_tablaroca", element_id: "" };
  const captured = proposalClient(t, { savedRegions: [guide] });
  const response = await interpret(new Request("https://test.invalid/visualStudioBidai", { method: "POST", body: JSON.stringify({
    session_id: session.id, source_image_id: source.id, region_id: guide.id, intervention_type: "construccion", has_region: true,
    instructions: "Construye un mueble de tabla roca de 1.50 de ancho por 3 de alto que sería hasta arriba que toque con el techo",
  }) }));
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.deepEqual(result.measurements, { width_m: 1.5, height_m: 3 });
  assert.deepEqual(result.materials, [{ name: "Tablaroca" }]);
  assert.match(captured.interpretation.prompt, /mueble_tablaroca/);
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


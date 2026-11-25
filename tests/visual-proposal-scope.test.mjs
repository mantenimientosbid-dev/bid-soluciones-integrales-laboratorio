import test from "node:test";
import assert from "node:assert/strict";
import { buildVisualPrompt } from "../base44/shared/visualStudioPrompt.js";
import { variantPayloadFromJob } from "../base44/shared/visualEngine/result.js";
import { buildProposalScope, loadApprovedProposalDesign, projectProposalElementStage } from "../base44/shared/visualProposalScope.js";
import { renderMaskDataUrl } from "../src/lib/visualStudio.js";

const left = {
  id: "left", type: "construccion", shape: "polygon", label: "Ventana izquierda",
  points: [{ x: 0.1, y: 0.2 }, { x: 0.35, y: 0.17 }, { x: 0.35, y: 0.8 }, { x: 0.1, y: 0.75 }],
};
const right = {
  id: "right", type: "construccion", shape: "rect", label: "Ventana derecha",
  points: [{ x: 0.55, y: 0.18 }, { x: 0.88, y: 0.82 }],
};
const protectedRegion = {
  id: "preserve", type: "conservar", shape: "rect", label: "Marco lateral",
  points: [{ x: 0.35, y: 0.15 }, { x: 0.5, y: 0.85 }],
};
const element = {
  id: "wall", label: "Muro de cierre", typology_key: "muro_divisorio",
  geometry: { shape: left.shape, points: left.points },
};
const scope = {
  version: 1, source_image_id: "photo", operation: "construct",
  mask_size: { width: 1200, height: 900 }, target_regions: [left, right, protectedRegion], element,
};

test("la propuesta pide cerrar las dos superficies completas con sus contornos y el material solicitado", () => {
  const prompt = buildVisualPrompt({
    operation: "construct",
    instructions: "Construye un muro de tablaroca que tape esas dos ventanas",
    materials: [{ name: "Tablaroca", finish: "Pintura mate" }],
    preserve: ["Piso existente"],
    designScope: scope,
  });
  assert.match(prompt, /Construye un muro de tablaroca que tape esas dos ventanas/);
  assert.match(prompt, /Tablaroca, acabado Pintura mate/);
  assert.match(prompt, /Agrega el elemento constructivo/);
  assert.match(prompt, /2 zonas de intervención/);
  assert.match(prompt, /Zona 1.*Ventana izquierda.*\(10%, 20%\).*\(35%, 17%\)/);
  assert.match(prompt, /Zona 2.*Ventana derecha.*\(55%, 18%\).*\(88%, 82%\)/);
  assert.match(prompt, /cubre cada contorno completo/);
  assert.match(prompt, /Fuera de las zonas.*intacta/);
  assert.match(prompt, /Zona protegida 1.*Marco lateral/);
  assert.match(prompt, /Muro de cierre.*muro_divisorio/);
  assert.match(prompt, /Piso existente/);
  assert.match(prompt, /coordenadas.*fotografía.*no.*metros/i);
  assert.doesNotMatch(prompt, /Medidas declaradas por el usuario/);
});

test("el resultado conserva el alcance exacto de la propuesta aunque la aprobación sea posterior", () => {
  const render = variantPayloadFromJob({
    engine_meta: { design_scope: scope, source_image_id: "photo" },
  }, "private:image");
  assert.deepEqual(render.design_scope, scope);
  assert.equal(render.status, "pendiente");
  assert.equal(render.prompt, undefined);
  assert.equal(variantPayloadFromJob({}, "private:image").design_scope, undefined);
});

const session = { id: "session", visual_project_id: "project" };
const source = {
  id: "photo", visual_session_id: "session", visual_project_id: "project", file_uri: "private:photo",
  width: 1200, height: 900,
};
const scene = { id: "scene", visual_session_id: "session", visual_project_id: "project", source_image_id: "photo" };
const savedElement = {
  ...element, visual_scene_id: "scene", visual_session_id: "session", visual_project_id: "project",
  system_key: "muro_tablaroca", technical_meta: { system: { id: "system-v2", key: "muro_tablaroca" } },
};
const storedRegions = [left, right, protectedRegion].map((region) => ({
  ...region, visual_session_id: "session", source_image_id: "photo",
  ...(region.id === "left" ? { element_id: "wall" } : {}),
}));
const body = {
  source_image_id: "photo", source_image_uri: "private:photo",
  mask_uri: "private:mask", mask_width: 1200, mask_height: 900, mask_operation: "construct",
  target_regions: [left, right, protectedRegion], target_element_id: "wall",
};
const proposalScope = (overrides = {}) => buildProposalScope({
  session, source, scene, body, element: savedElement, storedRegions, operation: "construct", ...overrides,
});

test("el alcance usa los contornos guardados y vincula el objeto y su versión de sistema", () => {
  const result = proposalScope();
  assert.deepEqual(result.target_regions.map((region) => region.id), ["left", "right", "preserve"]);
  assert.deepEqual(result.element, {
    ...element, system_id: "system-v2", system_key: "muro_tablaroca",
  });
  assert.deepEqual(result.mask_size, { width: 1200, height: 900 });
  assert.ok(result.target_regions.every((region) => region.points.every(({ x, y }) => x >= 0 && y >= 0 && x <= 1 && y <= 1)));
});

test("rechaza fotos, contornos y elementos fuera de la sesión o del ángulo seleccionado", () => {
  assert.throws(() => proposalScope({ source: { ...source, visual_session_id: "other" } }), /fotografía/);
  assert.throws(() => proposalScope({ body: { ...body, source_image_uri: "private:other" } }), /fotografía/);
  assert.throws(() => proposalScope({ storedRegions: [
    { ...storedRegions[0], source_image_id: "other-photo" }, ...storedRegions.slice(1),
  ] }), /zona/);
  assert.throws(() => proposalScope({ scene: { ...scene, source_image_id: "other-photo" } }), /objeto/);
  assert.throws(() => proposalScope({ body: { ...body, target_regions: [right, protectedRegion] } }), /objeto/);
});

test("rechaza coordenadas inválidas, cambios sin guardar y máscaras de otra operación o resolución", () => {
  assert.throws(() => proposalScope({ body: { ...body, target_regions: [
    { ...left, points: [{ x: -0.1, y: 0.2 }, ...left.points.slice(1)] }, right,
  ] } }), /geometría/);
  assert.throws(() => proposalScope({ body: { ...body, target_regions: [
    { ...left, points: [{ x: 0.12, y: 0.2 }, ...left.points.slice(1)] }, right,
  ] } }), /zona/);
  assert.throws(() => proposalScope({ body: { ...body, mask_width: 400 } }), /máscara/);
  assert.throws(() => proposalScope({ body: { ...body, mask_operation: "finish" } }), /máscara/);
});

test("la máscara resta la zona protegida después de pintar todas las superficies activas", (t) => {
  const fills = [];
  const context = {
    fillRect: () => {},
    beginPath: () => {},
    rect: (x, y, width, height) => {
      context.path = [x, y, width, height].map(Math.round);
    },
    fill: () => fills.push([context.fillStyle, context.path]),
  };
  const originalDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({ getContext: () => context, toDataURL: () => "image" }),
  };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });
  const contour = (type, left, right) => ({
    type, shape: "rect", points: [{ x: left, y: 0.2 }, { x: right, y: 0.8 }],
  });
  renderMaskDataUrl([
    contour("conservar", 0.4, 0.6),
    contour("construccion", 0.1, 0.45),
    contour("remodelacion", 0.2, 0.4),
    contour("construccion", 0.55, 0.9),
  ], 100, 100, { operation: "construct" });
  assert.deepEqual(fills, [
    ["#FFFFFF", [10, 20, 35, 60]],
    ["#FFFFFF", [55, 20, 35, 60]],
    ["#000000", [40, 20, 20, 60]],
  ]);
});

test("la preparación recupera el diseño original de una copia aprobada, incluso después de editar la ficha", async () => {
  const elementStage = projectProposalElementStage({
    element_type: "muro", appears_stage: 1, partial_stage: 2, closes_stage: 3, removed_stage: 4,
    relations: [{ type: "depende_de", target_id: "original-frame" }],
  });
  assert.deepEqual([
    elementStage.appears_stage, elementStage.partial_stage, elementStage.closes_stage, elementStage.removed_stage,
  ], [1, 2, 3, 4]);
  assert.deepEqual(elementStage.relations, [{ type: "depende_de", target_id: "original-frame" }]);
  const job = {
    visual_session_id: "session", visual_variant_id: "original", output_uri: "private:result", status: "completado",
    mask_url: "private:mask", engine_meta: {
      design_scope: scope, source_image_id: "photo", instructions: "Cierra las dos ventanas",
      materials: [{ name: "Tablaroca" }], preserve_items: ["Marco"], measurements: { width_m: 2.31 },
      design_element_stage: elementStage,
    },
  };
  const sr = { entities: {
    AIProcessingJob: {
      filter: async (criteria) => [job].filter((item) => Object.entries(criteria).every(([key, value]) => item[key] === value)),
    },
    BuildingElement: { get: async () => ({ ...savedElement, appears_stage: 4 }) },
  } };
  const variant = {
    id: "copy", visual_session_id: "session", source_image_id: "photo", image_uri: "private:result",
    status: "aprobada", design_scope: { ...scope, target_regions: [] }, instructions: "Cambia una ventana",
  };
  const design = await loadApprovedProposalDesign(sr, variant);
  assert.deepEqual(design, {
    scope, maskUri: "private:mask", instructions: "Cierra las dos ventanas",
    materials: [{ name: "Tablaroca" }], preserve: ["Marco"], measurements: { width_m: 2.31 },
    elementConfiguration: null,
    elementStage,
  });
  await assert.rejects(loadApprovedProposalDesign(sr, { ...variant, source_image_id: "different" }), /fotografía/);
  assert.equal(await loadApprovedProposalDesign(sr, { ...variant, image_uri: "private:legacy", design_scope: undefined }), null);
  sr.entities.BuildingElement.get = async () => ({ ...savedElement, status: "archivado" });
  await assert.rejects(loadApprovedProposalDesign(sr, variant), /ya no está disponible/);
  delete job.engine_meta.design_element_stage;
  await assert.rejects(loadApprovedProposalDesign(sr, variant), /requiere revisión/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const clientKey = Symbol.for("bid.test.visualBidai");
const mockSdk = "data:text/javascript," + encodeURIComponent(
  'export function createClientFromRequest() { return globalThis[Symbol.for("bid.test.visualBidai")]; }',
);
const hooks = registerHooks({
  resolve(specifier, context, resolve) {
    return specifier === "npm:@base44/sdk@0.8.54" ? { url: mockSdk, shortCircuit: true } : resolve(specifier, context);
  },
});
const { default: interpret } = await import("../base44/functions/visualStudioBidai/entry.ts");
hooks.deregister();

const walls = {
  entrance: {
    id: "entrance", visual_scene_id: "scene-a", label: "Cierre de vano", typology_key: "muro_divisorio",
    technical_meta: { intervention_kind: "cerrar_vano", visual_material: "Tablaroca", acabado: "Pintura negra" },
    measurements: [
      { key: "longitud", value: 0.9, unit: "m", source: "declarada", verified: false },
      { key: "altura_libre", value: 2.2, unit: "m", source: "declarada", verified: false },
      { key: "espesor", value: 0.12, unit: "m", source: "declarada", verified: false },
    ],
  },
  unrelated: { id: "unrelated", visual_scene_id: "scene-b", label: "Otro muro" },
};

function connectFixture(role = "admin") {
  const prompts = [];
  globalThis[clientKey] = {
    auth: { me: async () => ({ id: "tester", role }) },
    asServiceRole: {
      entities: {
        VisualSession: { get: async (id) => ({ id }) },
        SourceImage: { get: async (id) => ({ id, visual_session_id: "session" }) },
        BuildingElement: { get: async (id) => walls[id] },
        VisualScene: { get: async (id) => ({
          id, visual_session_id: "session", source_image_id: id === "scene-a" ? "photo-a" : "photo-b",
        }) },
        OpSettings: { list: async () => [] },
      },
      integrations: { Core: { InvokeLLM: async ({ prompt }) => {
        prompts.push(prompt);
        return {
          intervention_type: "demolicion",
          work_description: "Cerrar el vano con tablaroca y pintura negra.",
          missing_info: ["dirección", "dimensiones", "estructura"],
          measurements: { width_m: 0.8, height_m: 0, depth_m: 0 },
        };
      } } },
    },
  };
  return prompts;
}

const request = (fields) => interpret(new Request("https://test.invalid/visualStudioBidai", {
  method: "POST",
  body: JSON.stringify({
    session_id: "session", source_image_id: "photo-a", element_id: "entrance",
    intervention_type: "construccion", has_region: true, instructions: "Cerrar la puerta y pintar de negro", ...fields,
  }),
}));

test("BIDAI interpreta con ficha persistida y conserva medidas y acción ya elegidas", async () => {
  const prompts = connectFixture();
  const response = await request({ intervention_type: "remodelacion" });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.measurements, { width_m: 0.9, height_m: 2.2, depth_m: 0.12 });
  assert.equal(result.intervention_type, "construccion");
  assert.deepEqual(result.missing_info, []);
  assert.match(prompts[0], /Tablaroca/);
  assert.match(prompts[0], /"width_m":0.9,"height_m":2.2,"depth_m":0.12/);
});

test("un trabajo de otra fotografía se rechaza antes de solicitar interpretación", async () => {
  const prompts = connectFixture();
  const response = await request({ element_id: "unrelated" });
  assert.equal(response.status, 404);
  assert.equal(prompts.length, 0);
});

test("si la descripción y la ficha discrepan, avisa y conserva la ficha", async () => {
  connectFixture();
  const response = await request({ instructions: "Cerrar el vano de 0.90 × 2.00 × 0.12 m" });
  const result = await response.json();
  assert.equal(result.measurements.height_m, 2.2);
  assert.equal(result.missing_info.length, 1);
  assert.match(result.missing_info[0], /difieren de las guardadas/);
});

test("una sesión ajena no envía datos al proveedor", async () => {
  const prompts = connectFixture("user");
  const response = await request({});
  assert.equal(response.status, 403);
  assert.equal(prompts.length, 0);
});

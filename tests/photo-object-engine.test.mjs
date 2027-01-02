import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { makeObjectRegion } from "../src/lib/visualObjectPlacement.js";
import { mergePhotoRegions } from "../base44/shared/sceneEngine/photoObjects.js";

// El handler y las reglas de escena son reales. Solo el SDK usa tablas en memoria.
const clientKey = Symbol.for("bid.test.sceneClient");
const sdk = "data:text/javascript," + encodeURIComponent(
  'export function createClientFromRequest() { return globalThis[Symbol.for("bid.test.sceneClient")]; }',
);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === "npm:@base44/sdk@0.8.54" ? { url: sdk, shortCircuit: true } : nextResolve(specifier, context);
  },
});
const { default: handleScene } = await import("../base44/functions/visualSceneEngine/entry.ts");
hooks.deregister();

function database() {
  const tables = {
    VisualSession: [{ id: "session", active_source_image_id: "photo-a" }],
    SourceImage: [
      { id: "photo-a", visual_session_id: "session", width: 3000, height: 1200, file_uri: "original/a" },
      { id: "photo-b", visual_session_id: "session", width: 1200, height: 3000, file_uri: "original/b" },
    ],
    ConstructionTypology: [{ id: "wall-type", key: "muro_divisorio", active: true }],
    EditRegion: [], OpSettings: [], VisualScene: [], BuildingElement: [], SceneVersion: [],
  };
  const entities = Object.fromEntries(Object.entries(tables).map(([name, rows]) => {
    const filter = async (where) => structuredClone(rows.filter((row) => Object.entries(where).every(([field, value]) => (
      value?.$ne !== undefined ? row[field] !== value.$ne : row[field] === value
    ))));
    return [name, {
      filter,
      list: async () => structuredClone(rows),
      count: async (where) => (await filter(where)).length,
      get: async (id) => {
        const record = rows.find((row) => row.id === id);
        if (!record) throw Object.assign(new Error("Not found"), { status: 404 });
        return structuredClone(record);
      },
      create: async (payload) => {
        const record = structuredClone({ ...payload, id: `${name}-${rows.length + 1}` });
        rows.push(record);
        return structuredClone(record);
      },
      update: async (id, payload) => {
        const record = rows.find((row) => row.id === id);
        if (!record) throw Object.assign(new Error("Not found"), { status: 404 });
        Object.assign(record, structuredClone(payload));
        return structuredClone(record);
      },
    }];
  }));
  globalThis[clientKey] = { auth: { me: async () => ({ id: "architect", role: "admin" }) }, entities, asServiceRole: { entities } };
  return tables;
}

const run = async (body) => {
  const response = await handleScene(new Request("https://test.invalid/scene", {
    method: "POST", body: JSON.stringify(body),
  }));
  return { status: response.status, body: await response.json() };
};

const wall = makeObjectRegion("muro_divisorio");
const saveWall = {
  action: "save_element", session_id: "session", source_image_id: "photo-a",
  photo_object: { id: "8ced6555-140b-4b9a-99d5-f166706c8c7a" },
  element: {
    element_type: "muro", label: "Muro divisorio", typology_key: "muro_divisorio",
    geometry: { shape: wall.shape, points: wall.points },
    measurements: [{ key: "longitud", value: 3, unit: "m", source: "declarada", verified: false }],
    measurement_source: "declarada", appears_stage: 2, closes_stage: 4,
  },
};

test("guarda y vuelve a cargar la geometría y propiedades en el mismo BuildingElement", async () => {
  const tables = database();
  const first = await run(saveWall);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(tables.VisualScene[0].image_width, 3000);
  assert.equal(tables.VisualScene[0].source_image_uri, "original/a");

  const moved = [{ x: 0.43, y: 0.38 }, { x: 0.77, y: 0.38 }, { x: 0.77, y: 0.62 }, { x: 0.43, y: 0.62 }];
  const retry = await run({ ...saveWall, element: { ...saveWall.element, geometry: { shape: "polygon", points: moved } } });
  assert.equal(retry.status, 200, JSON.stringify(retry.body));
  assert.equal(tables.BuildingElement.length, 1);
  assert.equal(retry.body.element.id, first.body.element.id);

  const afterReload = await run({ action: "estado", session_id: "session" });
  const [saved] = afterReload.body.elements;
  assert.deepEqual(mergePhotoRegions([], [saved])[0].points, moved);
  assert.deepEqual(saved.measurements.map(({ key, value, source }) => ({ key, value, source })), [
    { key: "longitud", value: 3, source: "declarada" },
  ]);
  assert.equal(saved.appears_stage, 2);
  assert.equal(saved.closes_stage, 4);
  assert.equal(saved.geometry.area_m2 || 0, 0);
  assert.equal(tables.EditRegion.length, 0);
});

test("usar el ID de un elemento en otra foto no crea ni modifica una escena", async () => {
  const tables = database();
  const first = await run(saveWall);
  assert.equal(first.status, 200);
  const other = await run({ ...saveWall, element_id: first.body.element.id, source_image_id: "photo-b" });
  assert.equal(other.status, 404);
  assert.equal(tables.VisualScene.length, 1);
  assert.equal(tables.BuildingElement.length, 1);
});

test("dos guardados simultáneos del mismo muro comparten escena y elemento", async () => {
  const tables = database();
  const [first, second] = await Promise.all([run(saveWall), run(saveWall)]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(tables.VisualScene.length, 1);
  assert.equal(tables.BuildingElement.length, 1);
  assert.equal(first.body.element.id, second.body.element.id);
});

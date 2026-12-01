import test from "node:test";
import assert from "node:assert/strict";
import { designFields, loadPhotoDesign, proposalTargetRegions, savePhotoDesign, updateDesignRegions } from "../src/lib/visualDesign.js";
import { canTrackVisualWork } from "../base44/shared/visualWorkTracking.js";

test("la ficha serializada conserva las medidas declaradas y omite sugerencias transitorias", () => {
  const stored = designFields({
    operation: "construct", instructions: "Cerrar ambos paños", preserve: "Piso original",
    materials: [{ name: "Tablaroca", finish: "Mate" }], measurements: { width_m: 1.7, height_m: 0 },
    hints: ["temporal"],
  });
  assert.deepEqual(stored, {
    operation: "construct", instructions: "Cerrar ambos paños", preserve: "Piso original",
    materials: [{ name: "Tablaroca", finish: "Mate" }], measurements: { width_m: 1.7 },
  });
});

test("es posible delimitar dos superficies del mismo trabajo y preservar un área marcada", () => {
  const regions = [
    { id: "a", type: "construccion" }, { id: "b", type: "construccion" },
    { id: "protected", type: "conservar" }, { id: "different", type: "demolicion" },
  ];
  assert.deepEqual(proposalTargetRegions(regions, "construccion", "").map(({ id }) => id), ["a", "b", "protected"]);
  assert.deepEqual(proposalTargetRegions(regions, "construccion", "a").map(({ id }) => id), ["a", "protected"]);
  assert.deepEqual(proposalTargetRegions(regions, "construccion", "different"), []);
});

test("guardar modifica la geometría en su fila, conserva el vínculo y elimina solo la figura retirada", async () => {
  const entries = [{ id: "old", editor_key: "saved" }, { id: "retired" }, { id: "another-tab" }];
  const calls = [];
  const entity = {
    filter: async () => entries, update: async (id, body) => { calls.push(["update", id]); assert.equal(body.element_id, "element"); },
    create: async () => { throw new Error("Sacó otra fila"); },
    delete: async (id) => calls.push(["delete", id]),
  };
  const regions = [{ id: "old", localKey: "saved", elementId: "element", type: "construccion", shape: "polygon", points: [] }];
  const saved = await updateDesignRegions(entity, { source_image_id: "photo", visual_session_id: "session" }, regions, () => null, "", ["old", "retired"]);
  assert.deepEqual(saved.map(({ id, localKey }) => [id, localKey]), [["old", "saved"]]);
  assert.deepEqual(calls, [["update", "old"], ["delete", "retired"]]);
});

test("volver a la foto durante el guardado espera su contorno y eliminaciones sin demorar otra foto", async () => {
  const scope = { visual_session_id: "session", source_image_id: "original" };
  const otherScope = { ...scope, source_image_id: "lateral" };
  const original = {
    id: "edited", ...scope, shape: "polygon", points: [
      { x: .14, y: .27 }, { x: .7, y: .18 }, { x: .67, y: .69 }, { x: .15, y: .68 },
    ],
  };
  const unrelated = { id: "lateral-region", ...otherScope, points: [{ x: .8, y: .9 }] };
  const rows = new Map([
    [original.id, original],
    ["removed", { id: "removed", ...scope }],
    [unrelated.id, unrelated],
  ]);
  const edited = { ...original, points: [...original.points] };
  edited.points[1] = { x: .64, y: .31 };
  const entity = {
    filter: async ({ visual_session_id, source_image_id }) => [...rows.values()].filter(
      (region) => region.visual_session_id === visual_session_id && region.source_image_id === source_image_id,
    ),
    update: async (id, fields) => {
      const row = { ...fields, id };
      rows.set(id, row);
      return row;
    },
    delete: async (id) => rows.delete(id),
  };
  let finishUpload;
  const uploaded = new Promise((resolve) => { finishUpload = resolve; });
  const uploadMask = () => uploaded;
  const loadedRegionIds = { current: [original.id, "removed"] };
  const workForRegion = () => null;
  const saving = savePhotoDesign({ entity, scope, regions: [edited], workForRegion, loadedIds: loadedRegionIds.current, uploadMask });
  loadedRegionIds.current = [unrelated.id];
  const pending = { scope, regionsReady: saving };
  const reopenedPhoto = loadPhotoDesign(entity, scope, pending);
  assert.deepEqual(await loadPhotoDesign(entity, otherScope, pending), [unrelated]);
  finishUpload({ file_uri: "private:mask-original" });
  assert.equal((await saving).maskUri, "private:mask-original");

  const reopened = await reopenedPhoto;
  assert.deepEqual(reopened.map(({ id }) => id), [original.id]);
  assert.deepEqual(reopened[0].points, [
    { x: .14, y: .27 }, { x: .64, y: .31 }, { x: .67, y: .69 }, { x: .15, y: .68 },
  ]);
  assert.deepEqual(await entity.filter(otherScope), [unrelated]);
});

test("si falla el guardado pendiente se vuelve a cargar lo último persistido de la foto", async () => {
  const scope = { visual_session_id: "session", source_image_id: "original" };
  const saved = { id: "saved", ...scope };
  const entity = { filter: async () => [saved] };
  const pending = { scope, regionsReady: Promise.reject(new Error("No se pudo guardar")) };
  assert.deepEqual(await loadPhotoDesign(entity, scope, pending), [saved]);
});

test("el seguimiento exige aprobación y trabajo confirmado por la orden u obra vinculada", () => {
  const approved = { status: "aprobada" };
  assert.equal(canTrackVisualWork(approved, { status: "solicitado" }, { status: "programado" }), false);
  assert.equal(canTrackVisualWork(approved, { status: "confirmado" }), true);
  assert.equal(canTrackVisualWork(approved, { status: "cancelado" }, { actual_start: "2026-11-25" }), false);
  assert.equal(canTrackVisualWork(approved, null, { actual_start: "2026-11-25" }), true);
  assert.equal(canTrackVisualWork(null, { status: "confirmado" }), false);
});

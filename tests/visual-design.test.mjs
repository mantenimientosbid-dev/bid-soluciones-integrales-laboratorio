import test from "node:test";
import assert from "node:assert/strict";
import { designFields, proposalTargetRegions, updateDesignRegions } from "../src/lib/visualDesign.js";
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

test("el seguimiento exige aprobación y trabajo confirmado por la orden u obra vinculada", () => {
  const approved = { status: "aprobada" };
  assert.equal(canTrackVisualWork(approved, { status: "solicitado" }, { status: "programado" }), false);
  assert.equal(canTrackVisualWork(approved, { status: "confirmado" }), true);
  assert.equal(canTrackVisualWork(approved, { status: "cancelado" }, { actual_start: "2026-11-25" }), false);
  assert.equal(canTrackVisualWork(approved, null, { actual_start: "2026-11-25" }), true);
  assert.equal(canTrackVisualWork(null, { status: "confirmado" }), false);
});

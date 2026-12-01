import test from "node:test";
import assert from "node:assert/strict";
import { approvedProposalForPhoto, saveProposalApproval } from "../src/lib/visualApproval.js";
import { proposalStageSequence, pendingVisualStages, executableVisualPlans, prepareVisualProcess } from "../src/lib/visualProcess.js";

test("la aprobación termina después de guardar variante, auditoría y estado de sesión", async () => {
  const writes = [];
  const variant = { id: "proposal-1", visual_session_id: "session-1", status: "pendiente", image_uri: "private:result-a" };
  const entities = {
    VisualVariant: { get: async () => variant, update: async (_, patch) => { writes.push("variant"); Object.assign(variant, patch); return variant; } },
    VisualApproval: { filter: async () => [], create: async () => writes.push("history") },
    VisualSession: { update: async () => writes.push("session") },
  };
  const result = await saveProposalApproval({ entities, variant, sessionId: "session-1", user: { email: "qa@example.invalid" } });
  assert.deepEqual(writes, ["history", "session", "variant"]);
  assert.equal(result.status, "aprobada");
});

test("una aprobación interrumpida reusa la auditoría al reintentar", async () => {
  const records = [];
  const variant = { id: "proposal-2", visual_session_id: "session-1", status: "pendiente", image_uri: "private:result-b" };
  let sessionWrites = 0;
  const entities = {
    VisualVariant: { get: async () => ({ ...variant }), update: async (_, patch) => { Object.assign(variant, patch); return variant; } },
    VisualApproval: { filter: async () => records, create: async (data) => records.push(data) },
    VisualSession: { update: async () => { if (++sessionWrites === 1) throw new Error("Sin conexión"); } },
  };
  const request = { entities, variant, sessionId: "session-1", user: { email: "qa@example.invalid" } };
  await assert.rejects(saveProposalApproval(request), /Sin conexión/);
  assert.equal(variant.status, "pendiente");
  await saveProposalApproval(request);
  assert.equal(variant.status, "aprobada");
  assert.equal(records.length, 1);
});

test("una propuesta sin imagen no puede aprobarse ni registrar una decisión", async () => {
  const writes = [];
  const variant = { id: "proposal-empty", visual_session_id: "session-1", status: "pendiente" };
  const entities = {
    VisualVariant: { get: async () => variant, update: async () => writes.push("variant") },
    VisualApproval: { filter: async () => [], create: async () => writes.push("history") },
    VisualSession: { update: async () => writes.push("session") },
  };
  await assert.rejects(saveProposalApproval({ entities, variant, sessionId: "session-1", user: {} }), /imagen disponible/);
  assert.deepEqual(writes, []);
});

test("una secuencia incompleta se repara antes de compilar y conserva las imágenes listas", async () => {
  const existing = { id: "e1", image_uri: "saved" };
  const calls = [];
  await prepareVisualProcess({
    sequenceId: "seq", stages: [existing], needsRepair: true,
    prepare: async () => { calls.push("repair"); return { sequenceId: "seq", stages: [existing, { id: "e2" }] }; },
    compile: async (id, stageIds) => { calls.push([id, stageIds]); return []; },
  });
  assert.deepEqual(calls, ["repair", ["seq", ["e2"]]]);
});

test("el proceso selecciona la variante aprobada de la fotografía activa", () => {
  const sequences = [
    { id: "other-proposal", source_image_id: "a", visual_variant_id: "old" },
    { id: "other-photo", source_image_id: "b", visual_variant_id: "approved" },
    { id: "chosen", source_image_id: "a", visual_variant_id: "approved" },
  ];
  assert.equal(proposalStageSequence(sequences, "a", "approved")?.id, "chosen");
  assert.equal(proposalStageSequence(sequences, "a", "new"), null);
});

test("en una sesión con dos fotos se vinculan propuestas heredadas por el archivo guardado", () => {
  const variants = [
    { id: "legacy-a", status: "aprobada", source_image_uri: "private/a" },
    { id: "unknown", status: "aprobada" },
  ];
  assert.equal(approvedProposalForPhoto(variants, { id: "a", file_uri: "private/a" }, false)?.id, "legacy-a");
  assert.equal(approvedProposalForPhoto(variants, { id: "b", file_uri: "private/b" }, false), null);
});

test("un fallo remoto confirmado se reintenta y uno incierto permanece en revisión", () => {
  const stages = [{ id: "e3", status: "generando" }, { id: "e4", status: "generando" }];
  const plans = {
    e3: { execution_status: "error", execution_job_id: "j3", remote_state: "fallido" },
    e4: { execution_status: "error", execution_job_id: "j4", remote_state: "desconocido" },
  };
  assert.deepEqual(pendingVisualStages(stages, plans).map(({ id }) => id), ["e3"]);
});

test("solo se cuenta la etapa fallida o invalidada y se preserva lo ya generado", () => {
  const stages = [
    { id: "e1", image_uri: "existing" },
    { id: "e2", image_uri: "existing" },
    { id: "e3", status: "error" },
    { id: "e4", status: "generando" },
  ];
  assert.deepEqual(pendingVisualStages(stages, { e2: { result_image_uri: "existing" } }).map((item) => item.id), ["e3"]);
  assert.deepEqual(pendingVisualStages([{ ...stages[0], stale: true }], {}).map((item) => item.id), ["e1"]);
  assert.deepEqual(pendingVisualStages([{ ...stages[0], stale: true }], {}, true), []);
  assert.deepEqual(pendingVisualStages([{ id: "missing" }], { missing: { execution_status: "ejecutando" } }), []);
});

test("solo planes pendientes reales y sin duplicados entran en la confirmación", () => {
  assert.deepEqual(executableVisualPlans([
    { id: "same", stage_id: "e3", execution_status: "planificado" },
    { id: "same", stage_id: "e3", execution_status: "planificado" },
    { id: "done", stage_id: "e1", result_image_uri: "complete" },
  ], ["e3"]).map((plan) => plan.id), ["same"]);
});

test("la primera acción prepara y compila cuatro etapas sin ejecutar imágenes", async () => {
  const calls = [];
  const stages = [1, 2, 3, 4].map((i) => ({ id: `e${i}` }));
  const result = await prepareVisualProcess({
    prepare: async () => { calls.push("prepare"); return { sequenceId: "seq", stages }; },
    compile: async (id, stageIds) => {
      calls.push([id, stageIds]);
      return stageIds.map((stage_id) => ({ id: `p-${stage_id}`, stage_id, execution_status: "planificado" }));
    },
  });
  assert.deepEqual(calls, ["prepare", ["seq", ["e1", "e2", "e3", "e4"]]]);
  assert.equal(result.plans.length, 4);
});

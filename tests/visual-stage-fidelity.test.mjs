import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { compileRenderPlan } from "../base44/shared/renderEngine/compiler.js";

const clientKey = Symbol.for("bid.test.stageFidelity");
const hooks = registerHooks({
  resolve(specifier, context, resolve) {
    if (specifier === "npm:@base44/sdk@0.8.54") {
      return {
        url: "data:text/javascript," + encodeURIComponent(
          'export function createClientFromRequest() { return globalThis[Symbol.for("bid.test.stageFidelity")]; }',
        ),
        shortCircuit: true,
      };
    }
    if (specifier === "base44:runtime") {
      return { url: "data:text/javascript,export const secrets = {};", shortCircuit: true };
    }
    return resolve(specifier, context);
  },
});
const { default: execute } = await import("../base44/functions/renderPlanExecute/entry.ts");
const { default: legacyStage } = await import("../base44/functions/visualStudioEtapas/entry.ts");
hooks.deregister();

const photo = { id: "photo", visual_session_id: "session", width: 1200, height: 800, file_uri: "private:photo" };
const scene = { id: "scene", version: 1, visual_session_id: "session", source_image_id: photo.id };
const session = { id: "session", visual_project_id: "project" };
const sequence = { id: "sequence", visual_session_id: session.id, source_image_id: photo.id,
  scene_id: scene.id, visual_variant_id: "approved", stages_total: 1, mask_uri: "private:approved-mask" };
const stage = { id: "stage", stage_sequence_id: sequence.id, stage_key: "estructura",
  stage_name: "Estructura", stage_order: 1, operation: "construct", status: "pendiente" };
const region = (id, label, type, minX, maxX) => ({
  id, label, type, shape: "rect", points: [{ x: minX, y: 0.2 }, { x: maxX, y: 0.8 }],
});
const approvedDesign = {
  scope: {
    version: 1, source_image_id: photo.id, operation: "construct", mask_size: { width: 1200, height: 800 },
    target_regions: [
      region("left", "Vidrio izquierdo", "construccion", 0.1, 0.35),
      region("right", "Vidrio derecho", "construccion", 0.55, 0.9),
      region("frame", "Marco", "conservar", 0.37, 0.52),
    ],
  },
  maskUri: sequence.mask_uri,
  instructions: "Cubre las dos superficies con tablaroca",
  materials: [{ name: "Tablaroca" }],
  preserve: ["Barandal existente"],
  measurements: {},
};

function compiledPlan(sourceImage = photo) {
  const result = compileRenderPlan({
    scene, sequence, stage, stages: [stage], sourceImage, session,
    approvedDesign, provider: "base44_native", operation: "construct",
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  return { ...result.plan, id: "plan" };
}

function request(action, fields) {
  return new Request("https://test.invalid/stage", {
    method: "POST", body: JSON.stringify({ action, ...fields }),
  });
}

function stageFixture(t, {
  compiled = true, structured = true, maskSigned = true, planListAvailable = true, compiledAfterGuard = false,
  stageFields = {}, sequenceFields = {}, planFields = {}, linkedJob = null, output,
} = {}) {
  const currentStage = { ...stage, ...stageFields };
  const currentSequence = { ...sequence, ...sequenceFields };
  const currentPlan = { ...compiledPlan(), ...planFields };
  const variant = { id: "approved", status: "aprobada", visual_session_id: session.id,
    source_image_id: photo.id, image_uri: "private:proposal", ...(structured ? { design_scope: approvedDesign.scope } : {}) };
  const proposalJob = {
    visual_session_id: session.id, output_uri: variant.image_uri, status: "completado", visual_variant_id: variant.id,
    mask_url: approvedDesign.maskUri,
    engine_meta: { design_scope: approvedDesign.scope, source_image_id: photo.id },
  };
  const calls = { sign: [], submit: [], reservations: 0, jobs: 0 };
  let planReads = 0;
  let createdJob;
  let usageEvent;
  const uploads = { UploadPrivateFile: async () => ({ file_uri: "private:rendered-stage" }) };
  globalThis[clientKey] = {
    auth: { me: async () => ({ id: "admin", role: "admin" }) },
    integrations: { Core: uploads },
    asServiceRole: {
      entities: {
        VisualSession: { get: async () => session },
        VisualProject: { get: async () => ({ id: "project" }) },
        SourceImage: { get: async () => photo },
        VisualScene: { get: async () => scene },
        VisualVariant: { get: async () => variant },
        VisualStage: {
          get: async () => currentStage, filter: async () => [currentStage],
          update: async (_, fields) => Object.assign(currentStage, fields),
        },
        StageSequence: {
          get: async () => currentSequence,
          update: async (_, fields) => Object.assign(currentSequence, fields),
        },
        RenderPlan: {
          get: async () => currentPlan,
          filter: async () => {
            if (!planListAvailable) throw new Error('No se pudieron consultar los planes.');
            return compiled || (compiledAfterGuard && ++planReads > 1) ? [currentPlan] : [];
          },
          update: async (_, fields) => Object.assign(currentPlan, fields),
        },
        ConstructionStageTemplate: { filter: async () => [] },
        VisualEngineConfig: { list: async () => [] },
        AIProcessingJob: {
          get: async () => createdJob || linkedJob,
          filter: async ({ output_uri } = {}) => output_uri === variant.image_uri && structured ? [proposalJob] : [],
          create: async (fields) => {
            calls.jobs += 1;
            createdJob = { id: "stage-job", ...fields };
            return createdJob;
          },
          update: async (_, fields) => Object.assign(createdJob || linkedJob, fields),
        },
        VisualUsagePeriod: {
          filter: async ({ period_key }) => [{ id: "period", period_key, max_generations: 10 }],
          update: async () => null,
        },
        VisualUsageEvent: {
          filter: async () => usageEvent ? [usageEvent] : [],
          create: async (fields) => {
            calls.reservations += 1;
            usageEvent = { id: "event", ...fields };
            return usageEvent;
          },
          get: async () => usageEvent,
          update: async (_, fields) => Object.assign(usageEvent, fields),
        },
      },
      integrations: { Core: {
        ...uploads,
        CreateFileSignedUrl: async ({ file_uri }) => {
          calls.sign.push(file_uri);
          return { signed_url: !maskSigned && file_uri === approvedDesign.maskUri ? "" : "signed:" + file_uri };
        },
        GenerateImage: async (payload) => {
          calls.submit.push(payload);
          return { url: output || "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOTsAAAAASUVORK5CYII=" };
        },
      } },
    },
  };
  t.after(() => { delete globalThis[clientKey]; });
  return { calls, currentPlan, currentStage };
}

test("dos superficies sin elementos modelados mantienen ambas instrucciones y el contorno protegido de la etapa", () => {
  const plan = compiledPlan();
  assert.deepEqual(plan.intervention_regions.map(({ label }) => label), ["Vidrio izquierdo", "Vidrio derecho"]);
  assert.match(plan.prompt_text, /Cubre las dos superficies con tablaroca/);
  assert.doesNotMatch(plan.prompt_text, /la zona se mantiene tal como está/);
  assert.match(plan.prompt_text, /Vidrio izquierdo.*\(10%, 20%\)/);
  assert.match(plan.prompt_text, /Vidrio derecho.*\(55%, 20%\)/);
  assert.match(plan.prompt_text, /Marco.*\(37%, 20%\)/);
});

test("el flujo administrativo remite a la ejecución del plan vigente sin reservar ni generar", async (t) => {
  const { calls } = stageFixture(t);
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 409, JSON.stringify(await response.clone().json()));
  assert.equal((await response.json()).plan_id, "plan");
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("una propuesta estructurada sin compilar queda pendiente al invocar el flujo heredado", async (t) => {
  const { calls, currentStage } = stageFixture(t, { compiled: false });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 409, JSON.stringify(await response.clone().json()));
  assert.equal(currentStage.status, "pendiente");
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("una secuencia genuinamente heredada conserva el flujo síncrono", async (t) => {
  const { calls, currentStage } = stageFixture(t, { compiled: false, structured: false });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 200, JSON.stringify(await response.clone().json()));
  assert.equal(currentStage.image_uri, "private:rendered-stage");
  assert.equal(calls.reservations, 1);
  assert.deepEqual(calls.submit.map(({ existing_image_urls }) => existing_image_urls), [
    ["signed:private:photo", "signed:private:approved-mask"],
  ]);
});

test("una etapa heredada deja de generar si el proveedor devuelve bytes inválidos", async (t) => {
  const { calls, currentStage } = stageFixture(t, { compiled: false, structured: false, output: "data:image/png;base64,AA==" });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 502);
  assert.equal(currentStage.status, "error");
  assert.equal(currentStage.image_uri, undefined);
  assert.equal(calls.submit.length, 1);
});

test("el plan conserva la referencia pública guardada de una fotografía histórica", () => {
  const file_url = "https://test.invalid/archivos/foto-historica.jpg";
  assert.equal(compiledPlan({ ...photo, file_uri: "", file_url }).source_image_reference, file_url);
});

test("una etapa heredada sin máscara no inicia una generación nativa", async (t) => {
  const { calls, currentStage } = stageFixture(t, {
    compiled: false, structured: false, sequenceFields: { mask_uri: "" },
  });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 400);
  assert.equal(currentStage.status, "pendiente");
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("una etapa heredada terminada se puede revisar aunque su máscara histórica falte", async (t) => {
  const { calls } = stageFixture(t, {
    compiled: false, structured: false, sequenceFields: { mask_uri: "" },
    stageFields: { status: "completado", image_uri: "private:already-rendered" },
  });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.already_done, true);
  assert.equal(data.stage.image_uri, "private:already-rendered");
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("un plan nativo sin máscara no consume cuota ni inicia un trabajo", async (t) => {
  const { calls, currentStage } = stageFixture(t, {
    structured: false, sequenceFields: { mask_uri: "" }, planFields: { binary_mask_reference: "" },
  });
  const response = await execute(request("execute", { plan_id: "plan" }));
  assert.equal(response.status, 400);
  assert.equal(currentStage.status, "pendiente");
  assert.equal(calls.reservations, 0);
  assert.equal(calls.jobs, 0);
  assert.deepEqual(calls.submit, []);
});

test("el fallo al firmar la máscara aprobada impide envío nativo, reserva y trabajo", async (t) => {
  const { calls, currentStage } = stageFixture(t, { maskSigned: false });
  const response = await execute(request("execute", { plan_id: "plan" }));
  assert.equal(response.status, 400, JSON.stringify(await response.clone().json()));
  assert.ok(calls.sign.includes(approvedDesign.maskUri));
  assert.equal(currentStage.status, "pendiente");
  assert.equal(calls.reservations, 0);
  assert.equal(calls.jobs, 0);
  assert.deepEqual(calls.submit, []);
});

test("un plan cuyo alcance aprobado tiene otra máscara queda bloqueado antes de firmar", async (t) => {
  const { calls } = stageFixture(t, { planFields: { binary_mask_reference: "private:other-mask" } });
  const response = await execute(request("execute", { plan_id: "plan" }));
  assert.equal(response.status, 409, JSON.stringify(await response.clone().json()));
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.sign, []);
  assert.deepEqual(calls.submit, []);
});

test("el estado solo confirma una imagen que quedó vinculada al plan", async (t) => {
  const { calls } = stageFixture(t, {
    planFields: { execution_status: "completado", execution_job_id: "job" },
    linkedJob: { id: "job", status: "completado", output_uri: "private:unattached" },
  });
  const response = await execute(request("status", { plan_id: "plan" }));
  const data = await response.json();
  assert.equal(data.status, "error");
  assert.equal(data.image_uri, undefined);
  assert.equal(calls.reservations, 0);
});

test("la ejecución válida entrega foto y máscara aprobada y conserva una sola generación al repetirse", async (t) => {
  const { calls, currentStage } = stageFixture(t);
  const first = await execute(request("execute", { plan_id: "plan" }));
  assert.equal(first.status, 200, JSON.stringify(await first.clone().json()));
  assert.equal((await first.json()).image_uri, currentStage.image_uri);
  assert.deepEqual(calls.submit[0].existing_image_urls, ["signed:private:photo", "signed:private:approved-mask"]);
  const second = await execute(request("execute", { plan_id: "plan" }));
  assert.equal(second.status, 409);
  assert.equal(calls.reservations, 1);
  assert.equal(calls.jobs, 1);
  assert.equal(calls.submit.length, 1);
});

test("una etapa heredada marcada como completa sin imagen queda para revisión y no repite el envío", async (t) => {
  const { calls } = stageFixture(t, { compiled: false, structured: false, stageFields: { status: "completado" } });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 409);
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("un error al leer los planes no habilita la generación heredada", async (t) => {
  const { calls } = stageFixture(t, { structured: false, planListAvailable: false });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 500);
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("una etapa heredada en curso no duplica la generación", async (t) => {
  const { calls } = stageFixture(t, { compiled: false, structured: false, stageFields: { status: "generando" } });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 409);
  assert.equal(calls.reservations, 0);
  assert.deepEqual(calls.submit, []);
});

test("un plan que aparece durante el reclamo heredado evita el envío", async (t) => {
  const { calls, currentStage } = stageFixture(t, { compiled: false, structured: false, compiledAfterGuard: true });
  const response = await legacyStage(request("generar", { stage_id: stage.id }));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).plan_id, "plan");
  assert.equal(currentStage.status, "pendiente");
  assert.deepEqual(calls.submit, []);
});

test("una referencia anterior del mismo proyecto no reemplaza la propuesta aprobada del plan", async (t) => {
  const { calls } = stageFixture(t, { planFields: {
    reference_images: [{ kind: "variant", id: "previous-design", reference: "private:previous-design" }],
  } });
  const response = await execute(request("execute", { plan_id: "plan" }));
  assert.equal(response.status, 409);
  assert.deepEqual(calls.sign, []);
  assert.deepEqual(calls.submit, []);
  assert.equal(calls.reservations, 0);
});

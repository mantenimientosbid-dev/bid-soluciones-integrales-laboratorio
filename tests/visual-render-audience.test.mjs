import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { publicRenderPlan, publicRenderExecution, publicVisualStage } from "../base44/shared/renderEngine/presentation.js";
import { submit as submitNative } from "../base44/shared/visualEngine/base44Native.js";

async function handler(name, bindings) {
  const source = await readFile(new URL(`../base44/functions/${name}/entry.ts`, import.meta.url), "utf8");
  const script = source
    .replace(/^import[\s\S]+? from ['"][^'"]+['"];\r?\n/gm, "")
    .replace("let claimState: any", "let claimState")
    .replace("export default async function (req)", "return async function (req)");
  return new Function(...Object.keys(bindings), script)(...Object.values(bindings));
}

const request = (action, more) => new Request("https://local.invalid", {
  method: "POST",
  headers: { "X-Data-Env": "dev" },
  body: JSON.stringify({ action, ...more }),
});

test("los prompts y modelos históricos de variantes requieren permiso de campo administrativo", async () => {
  const json = await readFile(new URL("../base44/entities/VisualVariant.jsonc", import.meta.url), "utf8");
  const { properties, rls } = JSON.parse(json);
  for (const key of ["model", "prompt"]) {
    assert.deepEqual(properties[key].rls.read, { user_condition: { role: "admin" } });
  }
  assert.ok(rls.read.$or.some((rule) => rule["data.client_email"] === "{{user.email}}"));
  assert.equal(properties.image_uri.rls, undefined);
});

test("el proceso común recibe el estado y la etapa sin proveedor, costo, prompt ni coordenadas", () => {
  const result = publicRenderPlan({
    id: "record", stage_id: "stage", stage_name: "Colocación de paneles",
    stage_order: 2, execution_status: "ejecutando", execution_job_id: "internal-job",
    provider_id: "private-provider", derived_prompt: "private-prompt", estimated_cost: 25,
    geometry: { x: 0.13 }, plan_code: "internal-plan", result_image_uri: "private-uri",
  });
  assert.deepEqual(result, {
    id: "record", stage_id: "stage", stage_name: "Colocación de paneles", stage_order: 2,
    execution_status: "ejecutando", created_date: undefined,
    has_result: true, in_flight: true, needs_review: false, retryable: false,
  });
});

test("la ejecución pública omite trabajos, imágenes privadas, cuotas y errores del proveedor", () => {
  assert.deepEqual(publicRenderExecution({
    status: "completado", image_uri: "private-uri", quota: { available: 3 },
    job: { id: "internal" }, plan: { derived_prompt: "private" },
  }), { status: "completado", image_ready: true });
  assert.deepEqual(publicRenderExecution({
    status: "error", error: "Proveedor X y otros detalles internos",
    detail: "presupuesto", usage: {},
  }), { status: "error", error: "No se pudo generar la imagen." });
});

test("un fallo confirmado se distingue de un trabajo remoto incierto", () => {
  const confirmed = publicRenderPlan({ execution_status: "error", execution_job_id: "j-1", remote_state: "fallido" });
  const uncertain = publicRenderPlan({ execution_status: "error", execution_job_id: "j-2", remote_state: "desconocido" });
  assert.equal(confirmed.retryable, true);
  assert.equal(confirmed.needs_review, false);
  assert.equal(uncertain.retryable, false);
  assert.equal(uncertain.needs_review, true);
});

test("la ficha de obra omite los diagnósticos aunque existan en la etapa persistida", () => {
  const stage = publicVisualStage({
    id: "stage", stage_name: "Bastidor", status: "completado", image_uri: "file",
    prompt: "interno", provider: "interno", error_message: "interno", cost_value: 42,
  });
  assert.equal(stage.image_uri, "file");
  assert.equal(JSON.stringify(stage).includes("interno"), false);
  assert.equal(Object.hasOwn(stage, "cost_value"), false);
});

test("el API restringe herramientas y cuota, y mantiene la verificación de entorno", async () => {
  let role = "arquitecto";
  const createClientFromRequest = () => ({ auth: { me: async () => ({ role }) }, asServiceRole: {} });
  const execute = await handler("renderPlanExecute", {
    createClientFromRequest, publicRenderExecution,
    quotaSnapshot: async () => ({ available: 3 }),
  });
  assert.equal((await execute(request("quota"))).status, 403);
  assert.equal((await execute(request("jobs"))).status, 403);
  assert.deepEqual(await (await execute(request("environment"))).json(), {
    environment: { code: "test", label: "TEST", verified: true },
  });
  const engine = await handler("renderPlanEngine", { createClientFromRequest, publicRenderPlan });
  for (const action of ["detail", "quality_check", "invalidate", "preflight", "capabilities"]) {
    assert.equal((await engine(request(action))).status, 403, action);
  }
  role = "admin";
  assert.deepEqual((await (await execute(request("quota"))).json()).quota, { available: 3 });
});

test("el API solo entrega el plan interno al administrador de una sesión autorizada", async () => {
  let role = "user";
  let allowed = true;
  const plan = { id: "plan", stage_id: "stage", execution_status: "planificado", prompt_text: "interno", provider_id: "privado" };
  const session = { id: "session" };
  const engine = await handler("renderPlanEngine", {
    createClientFromRequest: () => ({
      auth: { me: async () => ({ role }) },
      asServiceRole: { entities: {
        StageSequence: { get: async () => ({ id: "seq", visual_session_id: session.id }) },
        VisualScene: { filter: async () => [] },
        VisualStage: { filter: async () => [] },
        RenderPlan: { filter: async () => [plan] },
      } },
    }),
    publicRenderPlan, RENDERPLAN_CONTRACT_VERSION: "test",
    resolveVisualTarget: async () => allowed ? { session } : { status: 403, error: "Forbidden" },
  });
  const list = () => engine(request("list", { session_id: "session", sequence_id: "seq" }));
  const common = await (await list()).json();
  assert.equal(common.plans[0].id, "plan");
  assert.equal(Object.hasOwn(common.plans[0], "prompt_text"), false);
  assert.equal(Object.hasOwn(common.plans[0], "provider_id"), false);
  allowed = false;
  assert.equal((await list()).status, 403);
  role = "admin";
  allowed = true;
  assert.equal((await (await list()).json()).plans[0].prompt_text, "interno");
});

test("el adaptador nativo conserva la foto base y agrega la referencia de diseño de la etapa", async () => {
  let input;
  const Core = { GenerateImage: async (args) => { input = args; return { url: "fixture:result" }; } };
  await submitNative({
    base44: { asServiceRole: { integrations: { Core } } },
    request: { imageUrl: "fixture:base", designReferenceUrl: "fixture:approved", maskUrl: "fixture:mask", prompt: "Bastidor" },
  });
  assert.deepEqual(input.existing_image_urls, ["fixture:base", "fixture:approved", "fixture:mask"]);
});

test("el estado ya completado conserva la confirmación de imagen para el perfil común", async () => {
  const execute = await handler("renderPlanExecute", {
    createClientFromRequest: () => ({
      auth: { me: async () => ({ role: "arquitecto" }) },
      asServiceRole: { entities: {
        RenderPlan: { get: async () => ({ execution_job_id: "job", visual_session_id: "s", result_image_uri: "private" }) },
        AIProcessingJob: { get: async () => ({ status: "completado" }) },
      } },
    }),
    resolveVisualTarget: async () => ({ session: { id: "s" } }),
    loadEngineConfig: async () => ({}),
    publicRenderExecution,
  });
  const response = await execute(request("status", { plan_id: "plan" }));
  assert.deepEqual(await response.json(), { status: "completado", image_ready: true });
});

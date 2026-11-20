// Selector de motor de generación visual.
// Un solo punto de entrada para la app: la función de generación no conoce el
// proveedor, solo pide "ejecuta esta operación". Cambiar de motor es cambiar el
// registro VisualEngineConfig, no el código del editor.

import * as nativeEngine from "./base44Native.js";
import * as comfyEngine from "./comfyui.js";
import * as replicateEngine from "./replicate.js";

export const PROVIDERS = ["base44_native", "comfyui_self_hosted", "replicate_api"];

// Operaciones habilitadas por motor. Replicate arranca solo con `remove` hasta
// validar el resultado real de la máscara.
export const OPERATIONS_BY_PROVIDER = {
  base44_native: ["remove", "finish", "construct", "repair"],
  comfyui_self_hosted: ["remove", "finish", "construct", "repair"],
  replicate_api: ["remove"],
};

export function providerSupportsOperation(provider, operation) {
  return (OPERATIONS_BY_PROVIDER[provider] || OPERATIONS).includes(operation);
}

export const OPERATIONS = ["remove", "finish", "construct", "repair"];

export const OPERATION_LABELS = {
  remove: "Eliminar",
  finish: "Acabados",
  construct: "Construir",
  repair: "Reparar",
};

export const INTERVENTION_BY_OPERATION = {
  remove: "demolicion",
  finish: "remodelacion",
  construct: "construccion",
  repair: "reparacion",
};

export const OPERATION_BY_INTERVENTION = {
  demolicion: "remove",
  remodelacion: "finish",
  construccion: "construct",
  reparacion: "repair",
};

// Calidad real por motor y operación:
//  mask      = recibe máscara binaria y reconstruye la zona (LaMa / SDXL inpaint)
//  guided    = edición guiada por instrucciones, sin máscara vinculante
//  approximate = guiada por instrucciones; NO reconstruye geometría
export const OPERATION_QUALITY = {
  base44_native: {
    remove: "approximate",
    finish: "guided",
    construct: "guided",
    repair: "guided",
  },
  comfyui_self_hosted: {
    remove: "mask",
    finish: "mask",
    construct: "mask",
    repair: "mask",
  },
  replicate_api: {
    remove: "mask",
  },
};

const ADAPTERS = {
  base44_native: nativeEngine,
  comfyui_self_hosted: comfyEngine,
  replicate_api: replicateEngine,
};

export function adapterFor(provider) {
  return ADAPTERS[provider] || nativeEngine;
}

export function isProviderConfigured(provider) {
  return adapterFor(provider).isConfigured();
}

export async function loadEngineConfig(base44) {
  let record = null;
  try {
    const rows = await base44.asServiceRole.entities.VisualEngineConfig.list("-created_date", 1);
    record = Array.isArray(rows) ? rows[0] || null : rows?.items?.[0] || null;
  } catch (_) {
    record = null;
  }

  const provider = PROVIDERS.includes(record?.provider) ? record.provider : "base44_native";
  return {
    provider,
    enabled: record?.enabled !== false,
    models: record?.models || {},
    config_id: record?.id || "",
    notes: record?.notes || "",
    configured: isProviderConfigured(provider),
    replicate_model: record?.replicate_model || replicateEngine.DEFAULT_MODEL,
    replicate_version: record?.replicate_version || replicateEngine.DEFAULT_VERSION,
    mask_polarity: record?.mask_polarity || "white_is_hole",
    // Sin registro guardado aplican límites prudentes; un 0 explícito significa sin tope.
    monthly_generations_per_user: record
      ? Number(record.monthly_generations_per_user) || 0
      : 10,
    monthly_spend_limit_usd: record
      ? Number(record.monthly_spend_limit_usd) || 0
      : 5,
    // Precio por segundo de GPU para la estimación (T4 de Replicate por defecto).
    gpu_price_per_second: Number(record?.gpu_price_per_second) || 0.000225,
  };
}

export async function submitJob({ base44, config, request }) {
  const engine = adapterFor(config?.provider);
  return engine.submit({ base44, request });
}

export async function pollJob({ config, job }) {
  const engine = adapterFor(config?.provider || job?.provider);
  return engine.poll({ jobId: job?.provider_job_id || "" });
}

export async function cancelJob({ config, job }) {
  const engine = adapterFor(config?.provider || job?.provider);
  return engine.cancel({ jobId: job?.provider_job_id || "" });
}
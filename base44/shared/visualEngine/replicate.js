// Adaptador de Replicate para BID Visual Studio AI.
//
// Contrato con el resto del módulo (idéntico a cualquier motor externo):
//   submit() -> { status: "processing"|"completed"|"failed", provider_job_id, ... }
//   poll()   -> mismo contrato
//   cancel() -> { status: "cancelled"|"failed" }
//
// Modelo inicial: LaMa (inpainting con máscara real), SOLO operación `remove`.
// Entradas diferenciadas y obligatorias:
//   image -> fotografía original
//   mask  -> máscara binaria alineada a la fotografía (no es una segunda foto)
//
// Privacidad:
//   - El token vive únicamente en el backend (secreto REPLICATE_API_TOKEN).
//   - Al proveedor se le entregan URLs firmadas de corta duración, nunca los
//     archivos privados de BID ni el token en el navegador.
//   - El resultado se descarga y se guarda de inmediato en almacenamiento
//     privado; no se conserva ninguna URL pública del proveedor en la app.
//   - Nunca se registran tokens ni URLs firmadas completas en logs o mensajes.

import { secrets } from "base44:runtime";

export const provider = "replicate_api";
export const API_BASE = "https://api.replicate.com/v1";

// Modelo LaMa empaquetado para Replicate. La versión se fija por hash: el mapeo
// de entradas (`image`, `mask`) queda atado a una versión concreta.
export const DEFAULT_MODEL = "allenhooo/lama";
export const DEFAULT_VERSION = "cdac78a1bec5b23c07fd29692fb70baa513ea403a39e643c48ec5edadb15fe72";
export const DEFAULT_HARDWARE = "gpu-t4";

// Solo eliminación con este proveedor hasta validar el resultado real.
export const SUPPORTED_OPERATIONS = ["remove"];

// Condiciones del proveedor que deben quedar documentadas para el cliente.
export const PRIVACY = {
  input_retention: "Replicate elimina entradas, salidas y logs de cada predicción después de 1 hora (comportamiento por defecto de la API).",
  transfer: "La foto y la máscara se envían como URLs firmadas de 15 minutos; el proveedor las descarga al iniciar el trabajo.",
  output: "El resultado se descarga con el token y se guarda en almacenamiento privado de BID antes de crear la variante.",
  logs: "No se registran tokens ni URLs firmadas completas en logs de la app.",
  billing: "El consumo se factura en la cuenta de Replicate del propietario del token.",
};

function readSecret(name) {
  try {
    return secrets.get(name) || "";
  } catch (_) {
    return "";
  }
}

function token() {
  return String(readSecret("REPLICATE_API_TOKEN")).trim();
}

export function credentialsStatus() {
  return { token: !!token() };
}

export function isConfigured() {
  return !!token();
}

function authHeaders(extra = {}) {
  const value = token();
  return {
    ...(value ? { Authorization: `Bearer ${value}` } : {}),
    ...extra,
  };
}

// Cabeceras para descargar la salida del proveedor (replicate.delivery exige
// autorización). Se usan solo en el backend, dentro de la descarga inmediata.
export function downloadHeaders() {
  return authHeaders();
}

async function api(path, { method = "GET", body, timeout = 20000 } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  }).catch((error) => ({ ok: false, status: 0, statusText: error?.message || "sin conexión" }));

  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, statusText: res.statusText || "", data };
}

// Esquema oficial de entrada del modelo. Sin ejecutar predicciones: solo lectura
// de metadatos, no consume créditos.
export async function fetchInputSchema({ model = DEFAULT_MODEL, version = DEFAULT_VERSION } = {}) {
  const modelPath = `/${String(model).replace(/^\/+/, "")}`;
  const target = version
    ? `/models${modelPath}/versions/${encodeURIComponent(version)}`
    : `/models${modelPath}`;

  const res = await api(target, { timeout: 15000 });
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: res.status === 401
        ? "El token de Replicate no es válido."
        : `No se pudo leer el esquema del modelo (${res.status || "sin respuesta"}).`,
    };
  }

  const payload = res.data?.latest_version && !version ? res.data.latest_version : res.data;
  const schema = payload?.openapi_schema || {};
  const input = schema?.components?.schemas?.Input || schema?.components?.schemas?.Input1 || schema;
  const properties = input?.properties || {};
  const required = Array.isArray(input?.required) ? input.required : [];

  return {
    ok: true,
    version_id: payload?.id || version || "",
    properties,
    required,
    hardware: payload?.hardware || "",
  };
}

// Mapeo de entradas del experimento: foto original + máscara binaria.
export function buildInput({ imageUrl, maskUrl }) {
  return { image: imageUrl, mask: maskUrl };
}

export function validateInputAgainstSchema(schema, input) {
  const properties = schema?.properties || {};
  const required = schema?.required || [];
  const keys = Object.keys(input || {});
  const missingRequired = required.filter((key) => !keys.includes(key));
  const unknown = keys.filter((key) => !Object.prototype.hasOwnProperty.call(properties, key));
  const acceptsFiles = ["image", "mask"].every((key) => {
    if (!properties[key]) return false;
    const format = properties[key]?.format || "";
    const type = properties[key]?.type || "";
    return format === "uri" || type === "string";
  });
  return {
    ok: missingRequired.length === 0 && unknown.length === 0 && acceptsFiles,
    missing_required: missingRequired,
    unknown,
    accepts_files: acceptsFiles,
    required,
    available: Object.keys(properties),
  };
}

const STATUS_MAP = {
  starting: "processing",
  processing: "processing",
  succeeded: "completed",
  failed: "failed",
  canceled: "cancelled",
};

function firstOutput(output) {
  if (typeof output === "string") return output;
  if (Array.isArray(output)) return output.find((item) => typeof item === "string") || "";
  return "";
}

export async function healthCheck() {
  if (!token()) return { configured: false, status: "no_configurado" };
  const res = await api("/account", { timeout: 8000 });
  if (res.status === 401) return { configured: true, status: "credencial_invalida" };
  if (!res.ok) return { configured: true, status: res.status ? `http_${res.status}` : "sin_respuesta" };
  return {
    configured: true,
    status: "ok",
    username: res.data?.username || "",
    name: res.data?.name || "",
  };
}

// Envío asíncrono: se crea la predicción y se devuelve su identificador remoto.
// Sin reintentos: un reintento aquí podría cobrar dos veces la misma generación.
export async function submit({ request }) {
  if (!token()) {
    return { status: "failed", error: "Replicate no está configurado: falta el secreto REPLICATE_API_TOKEN." };
  }
  if (!SUPPORTED_OPERATIONS.includes(request.operation)) {
    return { status: "failed", error: "Replicate solo ejecuta la operación Eliminar por ahora." };
  }

  const version = request.modelVersion || DEFAULT_VERSION;
  const input = buildInput({ imageUrl: request.imageUrl, maskUrl: request.maskUrl });

  const res = await api("/predictions", {
    method: "POST",
    timeout: 30000,
    body: { version, input },
  });

  if (!res.ok) {
    const detail = res.data?.detail || res.data?.title || "";
    return {
      status: "failed",
      error: `Replicate rechazó el trabajo (${res.status || "sin respuesta"})${detail ? `: ${detail}` : "."}`,
    };
  }

  const data = res.data || {};
  if (!data.id) return { status: "failed", error: "Replicate no devolvió identificador de trabajo." };

  return {
    status: data.status === "succeeded" ? "completed" : "processing",
    provider_job_id: String(data.id),
    result_url: firstOutput(data.output),
    model: data.model || request.model || DEFAULT_MODEL,
    model_version: data.version || version,
    meta: { replicate_status: data.status || "starting", async: true },
  };
}

export async function poll({ jobId }) {
  if (!token() || !jobId) {
    return { status: "failed", error: "Replicate no está configurado o el trabajo no tiene identificador." };
  }

  const res = await api(`/predictions/${encodeURIComponent(jobId)}`, { timeout: 15000 });

  if (!res.ok) {
    // 5xx o red: se reintenta la consulta; nunca se marca error definitivo aquí.
    if (res.status === 0 || res.status >= 500 || res.status === 429) {
      return { status: "processing", transient: true, meta: { poll_error: res.status || "sin_respuesta" } };
    }
    return { status: "failed", error: `No se pudo consultar el trabajo en Replicate (${res.status}).` };
  }

  const data = res.data || {};
  const internal = STATUS_MAP[data.status] || "processing";

  if (internal === "failed") {
    return { status: "failed", error: String(data.error || "Replicate reportó un fallo de inferencia.").slice(0, 900) };
  }

  if (internal === "cancelled") {
    return { status: "cancelled", meta: { replicate_status: data.status } };
  }

  if (internal === "completed") {
    const url = firstOutput(data.output);
    if (!url) {
      return { status: "failed", error: "Replicate completó sin devolver imagen." };
    }
    const predictTime = Number(data.metrics?.predict_time);
    return {
      status: "completed",
      result_url: url,
      model: data.model || DEFAULT_MODEL,
      model_version: data.version || "",
      gpu_seconds: Number.isFinite(predictTime) ? predictTime : undefined,
      cost: {
        // Replicate no devuelve un importe: solo tiempo de cómputo.
        value: null,
        unit: "gpu_second",
        currency: "USD",
        note: Number.isFinite(predictTime) ? `GPU ${predictTime.toFixed(2)} s` : "",
      },
      meta: {
        replicate_status: data.status,
        predict_time: Number.isFinite(predictTime) ? predictTime : null,
        total_time: Number(data.metrics?.total_time) || null,
      },
    };
  }

  return {
    status: "processing",
    meta: { replicate_status: data.status || "starting" },
  };
}

export async function cancel({ jobId }) {
  if (!token() || !jobId) {
    return { status: "failed", error: "No se puede cancelar: Replicate no está configurado." };
  }
  const res = await api(`/predictions/${encodeURIComponent(jobId)}/cancel`, {
    method: "POST",
    timeout: 15000,
  });
  if (!res.ok) return { status: "failed", error: "Replicate no confirmó la cancelación." };
  return { status: "cancelled" };
}

// Estimación de BID: segundos facturables × precio configurado. Nunca se
// presenta como costo real del proveedor.
export function estimateCost(gpuSeconds, pricePerSecond) {
  const seconds = Number(gpuSeconds);
  const price = Number(pricePerSecond);
  if (!Number.isFinite(seconds) || !Number.isFinite(price) || seconds <= 0 || price <= 0) return null;
  return Number((seconds * price).toFixed(6));
}
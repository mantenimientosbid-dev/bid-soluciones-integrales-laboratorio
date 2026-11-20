// Adaptador del motor externo autohospedado (ComfyUI + LaMa / SDXL Inpainting).
//
// Contrato mínimo que debe exponer el servidor de inferencia (envoltorio de
// ComfyUI con los flujos ya armados):
//   POST {COMFYUI_BASE_URL}/bid/inpaint
//     { image_url, mask_url, operation, prompt, model, project_id, session_id }
//     -> { job_id, status, model? }
//   GET  {COMFYUI_BASE_URL}/bid/jobs/{job_id}
//     -> { status: queued|processing|completed|failed, image_url?, model?,
//          cost_value?, cost_unit?, cost_currency?, error? }
//   POST {COMFYUI_BASE_URL}/bid/jobs/{job_id}/cancel -> { status }
//
// El servidor descarga la foto y la máscara desde las URLs firmadas que recibe.
// Las credenciales viven solo en el backend (secretos), nunca en el navegador.

import { secrets } from "base44:runtime";

export const provider = "comfyui_self_hosted";

// Lectura tolerante: si el secreto aún no existe, el motor externo queda como
// "no configurado" en lugar de romper la generación nativa.
function readSecret(name) {
  try {
    return secrets.get(name) || "";
  } catch (_) {
    return "";
  }
}

export function credentialsStatus() {
  return {
    base_url: !!readSecret("COMFYUI_BASE_URL"),
    api_key: !!readSecret("COMFYUI_API_KEY"),
  };
}

function baseUrl() {
  const value = readSecret("COMFYUI_BASE_URL");
  return value ? String(value).trim().replace(/\/+$/, "") : "";
}

function authHeaders() {
  const key = readSecret("COMFYUI_API_KEY");
  return {
    "Content-Type": "application/json",
    ...(key ? { Authorization: `Bearer ${key}` } : {}),
  };
}

export function isConfigured() {
  return !!baseUrl();
}

export async function submit({ request }) {
  const base = baseUrl();
  if (!base) {
    return {
      status: "failed",
      error: "Motor externo no configurado: falta el secreto COMFYUI_BASE_URL.",
    };
  }

  const res = await fetch(`${base}/bid/inpaint`, {
    method: "POST",
    headers: authHeaders(),
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      image_url: request.imageUrl,
      mask_url: request.maskUrl,
      operation: request.operation,
      prompt: request.prompt,
      model: request.model || "",
      project_id: request.projectId || "",
      session_id: request.sessionId || "",
    }),
  }).catch((error) => ({ ok: false, status: 0, statusText: error?.message || "sin conexión" }));

  if (!res.ok) {
    return {
      status: "failed",
      error: `El servidor de inferencia respondió ${res.status}${res.statusText ? ` (${res.statusText})` : ""}.`,
    };
  }

  const data = await res.json().catch(() => ({}));
  if (!data?.job_id) {
    return { status: "failed", error: "El servidor de inferencia no devolvió identificador de trabajo." };
  }

  return {
    status: data.status === "completed" ? "completed" : "processing",
    provider_job_id: String(data.job_id),
    result_url: data.image_url || "",
    model: data.model || request.model || "",
    meta: { async: true },
  };
}

export async function poll({ jobId }) {
  const base = baseUrl();
  if (!base || !jobId) {
    return { status: "failed", error: "Motor externo no configurado o trabajo sin identificador." };
  }

  const res = await fetch(`${base}/bid/jobs/${encodeURIComponent(jobId)}`, {
    headers: authHeaders(),
    signal: AbortSignal.timeout(15000),
  }).catch((error) => ({ ok: false, status: 0, statusText: error?.message || "sin conexión" }));

  if (!res.ok) {
    return { status: "processing", error: `Consulta de estado falló (${res.status}).` };
  }

  const data = await res.json().catch(() => ({}));
  const status = data?.status || "processing";

  if (status === "failed") {
    return { status: "failed", error: data?.error || "El servidor reportó un fallo de inferencia." };
  }
  if (status === "completed") {
    if (!data?.image_url) {
      return { status: "failed", error: "El servidor completó sin devolver imagen." };
    }
    return {
      status: "completed",
      result_url: data.image_url,
      model: data.model || "",
      cost: {
        value: typeof data.cost_value === "number" ? data.cost_value : null,
        unit: data.cost_unit || "",
        currency: data.cost_currency || "",
      },
    };
  }
  return { status: "processing", meta: { provider_status: status } };
}

// Comprobación de conexión para el panel de administración. Nunca devuelve
// credenciales: solo si está configurado y si el servidor responde.
export async function healthCheck() {
  const base = baseUrl();
  if (!base) return { configured: false, status: "no_configurado" };
  try {
    const res = await fetch(`${base}/health`, {
      headers: authHeaders(),
      signal: AbortSignal.timeout(4000),
    });
    return { configured: true, status: res.ok ? "ok" : `http_${res.status}` };
  } catch (_) {
    return { configured: true, status: "sin_respuesta" };
  }
}

export async function cancel({ jobId }) {
  const base = baseUrl();
  if (!base || !jobId) {
    return { status: "failed", error: "No se puede cancelar: motor externo no configurado." };
  }
  const res = await fetch(`${base}/bid/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: "POST",
    headers: authHeaders(),
    signal: AbortSignal.timeout(15000),
  }).catch(() => ({ ok: false }));
  return res.ok ? { status: "cancelled" } : { status: "failed", error: "El servidor no confirmó la cancelación." };
}
// Utilidades compartidas para cerrar un trabajo de generación: guardar el
// resultado en almacenamiento privado y construir la variante visual con el
// mismo contrato que ya usa el editor.

export async function storePrivateImage(base44, sourceUrl, name, { headers = {} } = {}) {
  const resp = await fetch(sourceUrl, { headers, signal: AbortSignal.timeout(90000) });
  if (!resp.ok) throw new Error(`No se pudo descargar el render generado (${resp.status})`);
  const buf = await resp.arrayBuffer();
  const type = resp.headers.get("content-type") || "image/png";
  const ext = type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png";
  const up = await base44.integrations.Core.UploadPrivateFile({
    file: new File([buf], `${name}.${ext}`, { type }),
  });
  const uri = up?.file_uri || up?.data?.file_uri || "";
  if (!uri) throw new Error("No se pudo guardar el render en almacenamiento privado");
  return uri;
}

// La variante conserva exactamente los campos que ya consume VariantsPanel,
// el comparador y la cotización.
export function variantPayloadFromJob(job, imageUri) {
  const meta = job?.engine_meta || {};
  return {
    visual_session_id: job?.visual_session_id || "",
    visual_project_id: meta.visual_project_id || "",
    client_email: job?.client_email || "",
    variant_label: meta.variant_label || "Propuesta",
    image_uri: imageUri,
    image_url: "",
    source_image_id: meta.source_image_id || "",
    source_image_uri: meta.source_image_uri || "",
    source_image_url: meta.source_image_url || "",
    mask_uri: job?.mask_url || "",
    mask_url: "",
    intervention_type: meta.intervention_type || "remodelacion",
    instructions: meta.instructions || "",
    materials: meta.materials || [],
    preserve_items: meta.preserve_items || [],
    measurements: meta.measurements || {},
    ...(meta.design_scope ? { design_scope: meta.design_scope } : {}),
    status: "pendiente",
    ...(!meta.design_scope ? { model: job?.model || "", prompt: job?.prompt || "" } : {}),
    generation_round: 1,
    created_by_name: job?.created_by_name || "",
  };
}

export function durationMs(startedAt) {
  const start = startedAt ? new Date(startedAt).getTime() : NaN;
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Date.now() - start);
}

// Adaptador del motor nativo de Base44 (Core.GenerateImage).
//
// Limitación conocida y documentada: la integración solo acepta prompt +
// existing_image_urls. NO recibe una máscara binaria: la máscara viaja como
// segunda imagen de referencia. Por eso la eliminación es aproximada y no una
// reconstrucción real del fondo.

export const provider = "base44_native";

export function isConfigured() {
  return true;
}

export async function submit({ base44, request }) {
  const { prompt, imageUrl, maskUrl, designReferenceUrl } = request;
  if (!imageUrl) {
    return { status: "failed", error: "No hay fotografía original para enviar al motor." };
  }

  const urls = [imageUrl];
  if (designReferenceUrl && designReferenceUrl !== imageUrl) urls.push(designReferenceUrl);
  if (maskUrl) urls.push(maskUrl);

  const result = await base44.asServiceRole.integrations.Core.GenerateImage({
    prompt,
    existing_image_urls: urls,
  });

  const url = result?.url || result?.data?.url;
  if (!url) {
    return { status: "failed", error: "El proveedor no devolvió ninguna imagen." };
  }

  return {
    status: "completed",
    result_url: url,
    provider_job_id: "",
    model: "automatic",
    cost: {
      value: null,
      unit: "integration_credit",
      currency: null,
      note: "1 generación Core.GenerateImage. La plataforma no expone el costo numérico.",
    },
    meta: { mask_delivered_as: "reference_image", async: false },
  };
}

export async function poll() {
  return { status: "failed", error: "base44_native no usa trabajos asíncronos." };
}

export async function cancel() {
  return { status: "failed", error: "base44_native no permite cancelar: la generación es síncrona." };
}

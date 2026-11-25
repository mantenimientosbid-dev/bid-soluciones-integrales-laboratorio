import { base44 } from "@/api/base44Client";
import { renderMaskDataUrl, dataUrlToFile } from "@/lib/visualStudio";

// Prepara la secuencia de etapas de una sesión: sube la máscara privada y crea
// la secuencia con sus etapas pendientes. No genera ninguna imagen ni consume
// cuota de IA: solo estructura el proceso constructivo.
export async function ensureStageSequence({
  sessionId, session, activeImage, regions, finalVariant,
  systemKey, systemId, instructions, materials, preserve, measurements, existingSequence,
}) {
  if (!finalVariant?.id) throw new Error("Genera primero la propuesta final: las etapas se vinculan a esa variante.");

  const snapshot = finalVariant.design_scope;
  const maskWidth = existingSequence?.mask_width || snapshot?.mask_size?.width || activeImage?.width || 1200;
  const maskHeight = existingSequence?.mask_height || snapshot?.mask_size?.height || activeImage?.height || 900;
  let maskUri = existingSequence?.mask_uri || (snapshot ? finalVariant.mask_uri : "");
  if (!existingSequence && !snapshot) {
    const maskData = renderMaskDataUrl(regions, maskWidth, maskHeight);
    const maskFile = dataUrlToFile(maskData, `mascara-etapas-${sessionId}.png`);
    maskUri = (await base44.integrations.Core.UploadPrivateFile({ file: maskFile })).file_uri;
  }

  const res = await base44.functions.invoke("visualStudioEtapas", {
    action: "plan",
    session_id: sessionId,
    visual_variant_id: finalVariant.id,
    system_key: existingSequence?.system_key || systemKey,
    system_id: existingSequence?.system_id || systemId || "",
    instructions: instructions || "",
    materials: materials || [],
    preserve: (preserve || "").split(",").map((item) => item.trim()).filter(Boolean),
    measurements: measurements || {},
    source_image_id: activeImage?.id || "",
    mask_uri: maskUri || "",
    mask_width: maskWidth,
    mask_height: maskHeight,
    zone: session?.zone_name || "",
  });

  const data = res?.data ?? res;
  if (data?.error) throw new Error(data.detail || data.error);
  return data;
}

import { base44 } from "@/api/base44Client";
import { renderMaskDataUrl, dataUrlToFile } from "@/lib/visualStudio";

// Prepara la secuencia de etapas de una sesión: sube la máscara privada y crea
// la secuencia con sus etapas pendientes. No genera ninguna imagen ni consume
// cuota de IA: solo estructura el proceso constructivo.
export async function ensureStageSequence({
  sessionId, session, activeImage, regions, finalVariant,
  systemKey, systemId, instructions, materials, preserve, measurements,
}) {
  if (!finalVariant?.id) throw new Error("Genera primero la propuesta final: las etapas se vinculan a esa variante.");

  const maskWidth = activeImage?.width || 1200;
  const maskHeight = activeImage?.height || 900;
  const maskData = renderMaskDataUrl(regions, maskWidth, maskHeight);
  const maskFile = dataUrlToFile(maskData, `mascara-etapas-${sessionId}.png`);
  const uploaded = await base44.integrations.Core.UploadPrivateFile({ file: maskFile });

  const res = await base44.functions.invoke("visualStudioEtapas", {
    action: "plan",
    session_id: sessionId,
    visual_variant_id: finalVariant.id,
    system_key: systemKey,
    system_id: systemId || "",
    instructions: instructions || "",
    materials: materials || [],
    preserve: (preserve || "").split(",").map((item) => item.trim()).filter(Boolean),
    measurements: measurements || {},
    source_image_id: activeImage?.id || "",
    mask_uri: uploaded.file_uri,
    mask_width: maskWidth,
    mask_height: maskHeight,
    zone: session?.zone_name || "",
  });

  const data = res?.data ?? res;
  if (data?.error) throw new Error(data.detail || data.error);
  return data;
}
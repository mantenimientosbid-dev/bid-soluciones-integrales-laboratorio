import { signVisualFile } from './visualStudioAccess.js';

// Imágenes privadas de una propuesta visual dentro de su cotización.
// La asociación es por identificador interno: VisualVariant.cotizacion_id.
// Los bytes se obtienen en el backend con permiso y se entregan de dos formas:
//  - inline: incrustados como data URL (para el documento y el PDF, sin URLs).
//  - url: enlace firmado de 15 minutos (solo para visualización renovable).
// Nunca se guarda un enlace firmado en un registro permanente.

const DEFAULT_MAX_BYTES = 3 * 1024 * 1024;

function toBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function inlinePrivateFile(base44, fileUri, maxBytes) {
  const signed = await signVisualFile(base44, fileUri, 300);
  if (!signed) return "";
  try {
    const resp = await fetch(signed, { signal: AbortSignal.timeout(30000) });
    if (!resp.ok) return "";
    const buf = await resp.arrayBuffer();
    if (buf.byteLength > maxBytes) return "";
    const type = resp.headers.get("content-type") || "image/jpeg";
    return `data:${type};base64,${toBase64(new Uint8Array(buf))}`;
  } catch (_) {
    return "";
  }
}

export async function visualQuotePhotos(base44, cotizacion, opts = {}) {
  const inline = opts.inline !== false;
  const maxBytes = opts.maxBytes || DEFAULT_MAX_BYTES;
  const out = { variant_id: "", photos: [], inlined: false, skipped: [] };
  if (!cotizacion?.id) return out;

  const variants = await base44.asServiceRole.entities.VisualVariant
    .filter({ cotizacion_id: cotizacion.id })
    .catch(() => []);
  const variant = (variants || []).find((v) => !v.is_deleted);
  if (!variant) return out;
  out.variant_id = variant.id;

  const items = [];
  if (variant.source_image_uri) items.push({ label: "Fotografía original", uri: variant.source_image_uri });
  else if (variant.source_image_url) items.push({ label: "Fotografía original", url: variant.source_image_url });
  if (variant.image_uri) items.push({ label: "Propuesta visual aprobada", uri: variant.image_uri });
  else if (variant.image_url) items.push({ label: "Propuesta visual aprobada", url: variant.image_url });

  for (const item of items) {
    if (item.uri && inline) {
      const dataUrl = await inlinePrivateFile(base44, item.uri, maxBytes);
      if (dataUrl) {
        out.photos.push(dataUrl);
        continue;
      }
    }
    const url = item.uri ? await signVisualFile(base44, item.uri, 900) : item.url;
    if (url) out.photos.push(url);
    else out.skipped.push(item.label);
  }

  out.inlined = out.photos.length > 0 && out.photos.every((p) => p.startsWith("data:"));
  return out;
}

// Inserta las imágenes (ya en bytes) dentro del documento de la cotización,
// respetando el estilo visual de BID. No modifica la plantilla original: solo
// agrega la sección de referencias antes del cierre del documento.
export function injectVisualGallery(html, photos) {
  if (!html || !Array.isArray(photos) || !photos.length) return html;
  const section = `
  <div style="max-width:794px;margin:0 auto;padding:0 20mm 14mm;font-family:Arial,Helvetica,sans-serif;">
    <div style="border-top:2px solid #013144;padding-top:8px;">
      <div style="font-weight:bold;font-size:11px;color:#013144;margin-bottom:6px;letter-spacing:1px;">REFERENCIAS VISUALES DE LA PROPUESTA</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${photos.map((p) => `<img src="${p}" alt="Referencia visual" style="width:48%;height:120px;object-fit:cover;border-radius:6px;border:1px solid #e5e7eb;" />`).join("")}
      </div>
      <div style="font-size:9px;color:#666;margin-top:6px;line-height:1.5;">
        Visualización conceptual sujeta a validación técnica, materiales, medidas y condiciones de obra. No constituye plano ni representación dimensionalmente exacta.
      </div>
    </div>
  </div>`;
  return html.includes("</body>") ? html.replace("</body>", `${section}\n</body>`) : html + section;
}
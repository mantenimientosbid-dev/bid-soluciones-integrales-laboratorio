// Diagnóstico de una generación con máscara.
// Solo lee archivos ya existentes y calcula métricas en el navegador:
// no envía nada a ningún proveedor ni consume créditos.

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo cargar la imagen"));
    img.src = url;
  });
}

function sample(img, max) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

const lum = (data, i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];

export async function measureGeneration({ sourceUrl, renderUrl, maskUrl }) {
  const out = { mask_pct: null, changed_pct: null, mean_diff: null, overlap_pct: null, dims: {}, error: "" };
  try {
    if (!maskUrl || !sourceUrl || !renderUrl) {
      out.error = "Faltan archivos de esta generación";
      return out;
    }
    const [maskImg, sourceImg, renderImg] = await Promise.all([
      loadImage(maskUrl),
      loadImage(sourceUrl),
      loadImage(renderUrl),
    ]);

    out.dims = {
      source: `${sourceImg.naturalWidth}x${sourceImg.naturalHeight}`,
      mask: `${maskImg.naturalWidth}x${maskImg.naturalHeight}`,
      render: `${renderImg.naturalWidth}x${renderImg.naturalHeight}`,
    };

    const size = 360;
    const mask = sample(maskImg, size);
    const source = sample(sourceImg, size);
    const render = sample(renderImg, size);

    let white = 0;
    for (let i = 0; i < mask.data.length; i += 4) {
      if (lum(mask.data, i) > 128) white += 1;
    }
    out.mask_pct = Number(((100 * white) / (mask.width * mask.height)).toFixed(2));

    const w = Math.min(source.width, render.width, mask.width);
    const h = Math.min(source.height, render.height, mask.height);
    let total = 0;
    let changed = 0;
    let changedInMask = 0;
    let sum = 0;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const iS = (y * source.width + x) * 4;
        const iR = (y * render.width + x) * 4;
        const iM = (y * mask.width + x) * 4;
        const diff = Math.abs(lum(source.data, iS) - lum(render.data, iR));
        total += 1;
        sum += diff;
        if (diff > 10) {
          changed += 1;
          if (lum(mask.data, iM) > 128) changedInMask += 1;
        }
      }
    }

    out.changed_pct = Number(((100 * changed) / total).toFixed(2));
    out.mean_diff = Number((sum / total).toFixed(2));
    out.overlap_pct = changed ? Number(((100 * changedInMask) / changed).toFixed(1)) : null;
  } catch (_) {
    out.error = "No se pudieron medir los píxeles de estos archivos.";
  }
  return out;
}

export function verdictFor(metrics) {
  if (!metrics) return { tone: "gray", title: "Midiendo…", detail: "" };
  if (metrics.error) return { tone: "gray", title: "Sin medición", detail: metrics.error };
  if (metrics.mask_pct === 0) {
    return {
      tone: "red",
      title: "Máscara vacía",
      detail: "La máscara no tenía ningún píxel blanco: el modelo no tenía nada que reconstruir.",
    };
  }
  if (metrics.changed_pct !== null && metrics.changed_pct < 0.1) {
    return {
      tone: "red",
      title: "Sin cambios en la imagen",
      detail: "El render es prácticamente igual a la fotografía original.",
    };
  }
  if (metrics.overlap_pct !== null && metrics.overlap_pct < 30) {
    return {
      tone: "amber",
      title: "Cambios fuera de la máscara",
      detail: "La mayor parte del cambio ocurrió fuera de la zona marcada: polaridad invertida o máscara desalineada.",
    };
  }
  return {
    tone: "blue",
    title: "Cambios dentro de la máscara",
    detail: "El modelo sí reconstruyó la zona marcada. Si la pared sigue visible, la limitación es del modelo, no de la máscara.",
  };
}
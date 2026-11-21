// Diferencias visuales entre dos imágenes, en el navegador.
//
// No hay visión artificial en el backend: esta comparación es una herramienta de
// revisión. Un porcentaje de píxeles distintos NO demuestra que la geometría sea
// correcta ni que las medidas sean exactas.
//
// Las imágenes deben ser accesibles (URL firmada de corta vida ya resuelta por
// useVisualFiles). Nunca se guarda nada: el resultado vive en memoria.

const MAX_SIDE = 900;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("No se pudo cargar una de las imágenes."));
    image.src = url;
  });
}

export async function compareImages(urlA, urlB, { threshold = 22 } = {}) {
  if (!urlA || !urlB) throw new Error("Faltan las dos imágenes para comparar.");

  const [a, b] = await Promise.all([loadImage(urlA), loadImage(urlB)]);
  const ratio = Math.min(1, MAX_SIDE / Math.max(a.naturalWidth || 1, a.naturalHeight || 1));
  const width = Math.max(1, Math.round((a.naturalWidth || 1) * ratio));
  const height = Math.max(1, Math.round((a.naturalHeight || 1) * ratio));

  const canvasA = document.createElement("canvas");
  canvasA.width = width;
  canvasA.height = height;
  const ctxA = canvasA.getContext("2d", { willReadFrequently: true });
  ctxA.drawImage(a, 0, 0, width, height);

  const canvasB = document.createElement("canvas");
  canvasB.width = width;
  canvasB.height = height;
  const ctxB = canvasB.getContext("2d", { willReadFrequently: true });
  ctxB.drawImage(b, 0, 0, width, height);

  const dataA = ctxA.getImageData(0, 0, width, height).data;
  const dataB = ctxB.getImageData(0, 0, width, height).data;

  const diffCanvas = document.createElement("canvas");
  diffCanvas.width = width;
  diffCanvas.height = height;
  const diffCtx = diffCanvas.getContext("2d");
  const diffImage = diffCtx.createImageData(width, height);

  let changed = 0;
  for (let index = 0; index < dataA.length; index += 4) {
    const delta = (Math.abs(dataA[index] - dataB[index])
      + Math.abs(dataA[index + 1] - dataB[index + 1])
      + Math.abs(dataA[index + 2] - dataB[index + 2])) / 3;
    if (delta > threshold) {
      changed += 1;
      diffImage.data[index] = 255;
      diffImage.data[index + 1] = 56;
      diffImage.data[index + 2] = 56;
      diffImage.data[index + 3] = 210;
    } else {
      // Base tenue para ubicar el cambio dentro de la escena.
      diffImage.data[index] = dataA[index];
      diffImage.data[index + 1] = dataA[index + 1];
      diffImage.data[index + 2] = dataA[index + 2];
      diffImage.data[index + 3] = 60;
    }
  }
  diffCtx.putImageData(diffImage, 0, 0);

  const total = width * height;
  return {
    width,
    height,
    changed_pixels: changed,
    total_pixels: total,
    ratio: Number(((changed / total) * 100).toFixed(2)),
    diff_data_url: diffCanvas.toDataURL("image/png"),
    disclaimer:
      "La diferencia es informativa: indica cuánto cambió la imagen, no si la obra representada es correcta.",
  };
}
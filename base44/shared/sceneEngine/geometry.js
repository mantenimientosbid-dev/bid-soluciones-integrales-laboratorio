// BID Scene Engine — geometría de la escena maestra.
//
// Todas las coordenadas se guardan normalizadas (0 a 1) respecto a la imagen
// original, igual que las regiones del editor. Aquí no hay DOM: este módulo lo
// usan las funciones del backend y se puede portar a cualquier runtime.
//
// Regla de honestidad dimensional: una sola fotografía NO permite deducir
// medidas reales. `area_m2` y `perimeter_m` solo se calculan cuando la escena
// trae una escala calibrada (píxeles por metro); si no, quedan en null.

export const COORDINATE_SYSTEM = "normalized_0_1";
export const GEOMETRY_SHAPES = ["brush", "rect", "polygon", "line"];

const SHAPE_ALIASES = {
  linea: "line",
  pincel: "brush",
  rectangulo: "rect",
  rectángulo: "rect",
  poligono: "polygon",
  polígono: "polygon",
};

const round = (value, digits = 5) => Number(Number(value).toFixed(digits));
const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

export function normalizeShape(shape) {
  const key = String(shape || "").toLowerCase();
  return SHAPE_ALIASES[key] || key;
}

export function normalizePoints(points = []) {
  return (Array.isArray(points) ? points : [])
    .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
    .map((p) => ({ x: round(clamp01(p.x)), y: round(clamp01(p.y)) }));
}

// Devuelve un mensaje de error, o cadena vacía si la geometría es utilizable.
export function validateGeometry(shape, points) {
  const key = normalizeShape(shape);
  if (!GEOMETRY_SHAPES.includes(key)) return "Forma de geometría no soportada";
  const list = normalizePoints(points);
  if (key === "brush" && list.length < 2) return "La marca no tiene trazo";
  if (key === "rect" && list.length < 2) return "El rectángulo necesita dos esquinas";
  if (key === "line" && list.length < 2) return "La línea necesita dos puntos";
  if (key === "polygon" && list.length < 3) return "El polígono necesita al menos tres puntos";
  return "";
}

export function boundsOf(points = []) {
  const list = normalizePoints(points);
  if (!list.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = list.map((p) => p.x);
  const ys = list.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: round(minX),
    y: round(minY),
    w: round(Math.max(...xs) - minX),
    h: round(Math.max(...ys) - minY),
  };
}

// Área con la fórmula del cordón (shoelace) en espacio normalizado.
export function polygonAreaNorm(points = []) {
  const list = normalizePoints(points);
  if (list.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    const b = list[(i + 1) % list.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

// Perímetro en píxeles: la coordenada normalizada es anisótropa (ancho y alto
// distintos), así que se convierte cada tramo a píxeles antes de sumar.
function perimeterPx(points, widthPx, heightPx, closed) {
  const list = normalizePoints(points);
  if (list.length < 2 || !widthPx || !heightPx) return 0;
  let total = 0;
  const limit = closed ? list.length : list.length - 1;
  for (let i = 0; i < limit; i += 1) {
    const a = list[i];
    const b = list[(i + 1) % list.length];
    total += Math.hypot((b.x - a.x) * widthPx, (b.y - a.y) * heightPx);
  }
  return total;
}

export function orientationFor(width, height) {
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  if (!w || !h) return "cuadrada";
  if (Math.abs(w - h) / Math.max(w, h) < 0.05) return "cuadrada";
  return w > h ? "horizontal" : "vertical";
}

// Geometría lista para guardar: forma normalizada, puntos, envolvente y
// medidas reales solo cuando existe escala.
export function geometrySummary({ shape, points, imageWidth, imageHeight, pixelsPerMeter }) {
  const key = normalizeShape(shape);
  const list = normalizePoints(points);
  const bounds = boundsOf(list);
  const widthPx = Number(imageWidth) || 0;
  const heightPx = Number(imageHeight) || 0;
  const ppm = Number(pixelsPerMeter) || 0;

  let areaNorm = null;
  if (key === "rect") areaNorm = bounds.w * bounds.h;
  else if (key === "polygon") areaNorm = polygonAreaNorm(list);

  const areaPx = areaNorm !== null && widthPx && heightPx ? areaNorm * widthPx * heightPx : null;
  const perimeter = key === "brush" || key === "line"
    ? perimeterPx(list, widthPx, heightPx, false)
    : perimeterPx(list, widthPx, heightPx, true);

  return {
    shape: key,
    points: list,
    bounds,
    area_norm: areaNorm === null ? null : round(areaNorm),
    area_m2: areaPx && ppm ? round(areaPx / (ppm * ppm), 3) : null,
    perimeter_m: perimeter && ppm ? round(perimeter / ppm, 3) : null,
    pixels_per_meter: ppm || null,
  };
}
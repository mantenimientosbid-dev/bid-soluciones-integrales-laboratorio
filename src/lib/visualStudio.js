// Utilidades del editor visual de BID Visual Studio AI.
// Las coordenadas de todas las regiones se guardan normalizadas (0 a 1)
// respecto a la imagen original, así la máscara conserva su precisión
// cuando cambia el tamaño de pantalla o el zoom del editor.

export const REGION_TYPES = [
  { key: "construccion", label: "Construir", color: "#2563EB", hint: "Agregar muros, bardas, techumbres, pérgolas, habitaciones…" },
  { key: "demolicion", label: "Demoler", color: "#E03131", hint: "Quitar un muro, puerta, barda, mueble fijo…" },
  { key: "remodelacion", label: "Acabados", color: "#7048E8", hint: "Pintura, piso, recubrimientos, plafones…" },
  { key: "reparacion", label: "Reparar", color: "#F59E0B", hint: "Señalar daño visible y mostrar el área reparada" },
  { key: "conservar", label: "Conservar", color: "#2E9E5B", hint: "Elementos que deben permanecer intactos" },
];

export const REGION_COLOR = REGION_TYPES.reduce((acc, t) => ({ ...acc, [t.key]: t.color }), {});

// Operaciones del motor (contrato compartido con el backend).
// La marca del lienzo y el modo de intervención deben ir siempre sincronizados.
export const OPERATION_LABELS = {
  remove: "Eliminar",
  finish: "Acabados",
  construct: "Construir",
  repair: "Reparar",
};

export const OPERATION_HINTS = {
  remove: "Quita el elemento y reconstruye el fondo que queda detrás.",
  finish: "Cambia acabado, color o recubrimiento de la superficie marcada.",
  construct: "Agrega un elemento nuevo dentro de la zona marcada.",
  repair: "Muestra la zona marcada reparada y en buen estado.",
};

export const OPERATION_BY_REGION = {
  demolicion: "remove",
  remodelacion: "finish",
  construccion: "construct",
  reparacion: "repair",
};

export const REGION_BY_OPERATION = {
  remove: "demolicion",
  finish: "remodelacion",
  construct: "construccion",
  repair: "reparacion",
};

export const INTERVENTION_BY_OPERATION = {
  remove: "demolicion",
  finish: "remodelacion",
  construct: "construccion",
  repair: "reparacion",
};

export function operationForRegion(type) {
  return OPERATION_BY_REGION[type] || null;
}

export function interventionForOperation(operation) {
  return INTERVENTION_BY_OPERATION[operation] || "remodelacion";
}

export const TYPE_LABEL = {
  construccion: "Construcción y ampliación",
  demolicion: "Demolición y eliminación",
  remodelacion: "Remodelación y acabados",
  reparacion: "Reparación y mantenimiento",
};

export const MATERIAL_PRESETS = [
  { group: "Pintura", items: ["Blanco cálido", "Blanco hueso", "Beige", "Gris claro", "Verde salvia", "Azul profundo", "Terracota"] },
  { group: "Piso", items: ["Porcelanato gris claro", "Porcelanato mármol", "Madera natural", "Loseta cerámica", "Concreto pulido", "Vinílico nogal"] },
  { group: "Muro", items: ["Concreto aparente", "Tablaroca lisa", "Texturizado fino", "Ladrillo aparente", "Cantera", "Panel de yeso"] },
  { group: "Plafón", items: ["Plafón liso", "Tablaroca con luz indirecta", "Duela de madera", "Panel acústico"] },
  { group: "Estructura", items: ["Acero estructural negro", "Herrería forjada", "Aluminio natural", "Madera tratada"] },
];

const NAME_COLOR = {
  "Blanco cálido": "#F5F1E8",
  "Blanco hueso": "#F7F4EC",
  Beige: "#E3D5C1",
  "Gris claro": "#D9D9D9",
  "Verde salvia": "#A8B5A2",
  "Azul profundo": "#22415F",
  Terracota: "#B5623C",
  "Porcelanato gris claro": "#CFCFCF",
  "Porcelanato mármol": "#EDEDEA",
  "Madera natural": "#B58A5E",
  "Loseta cerámica": "#C9BFAE",
  "Concreto pulido": "#9C9C99",
  "Vinílico nogal": "#7A5637",
  "Concreto aparente": "#A6A29B",
  "Tablaroca lisa": "#F2F1EE",
  "Texturizado fino": "#E6E1D8",
  "Ladrillo aparente": "#A65B44",
  Cantera: "#C2B49A",
  "Panel de yeso": "#F4F3F0",
  "Plafón liso": "#F6F5F2",
  "Tablaroca con luz indirecta": "#FAF8F2",
  "Duela de madera": "#9A6B42",
  "Panel acústico": "#D8D3C8",
  "Acero estructural negro": "#22252A",
  "Herrería forjada": "#2C2A28",
  "Aluminio natural": "#C9CDD2",
  "Madera tratada": "#8A6236",
};

export function colorForMaterial(name) {
  return NAME_COLOR[name] || "#9CA3AF";
}

export function regionBounds(region) {
  const pts = region.points || [];
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY };
}

// Los nombres de forma deben ser uno solo. La herramienta «Línea» guardaba
// "linea" y el dibujo/máscara esperaban "line": esas marcas no pintaban nada y
// la máscara salía vacía. Se normaliza también al leer registros antiguos.
const SHAPE_ALIASES = {
  linea: "line",
  pincel: "brush",
  rectangulo: "rect",
  rectángulo: "rect",
  poligono: "polygon",
  polígono: "polygon",
};

export function normalizeShape(shape) {
  const key = String(shape || "").toLowerCase();
  return SHAPE_ALIASES[key] || key;
}

export function pathFor(ctx, region, w, h) {
  const pts = region.points || [];
  if (!pts.length) return;
  const shape = normalizeShape(region.shape);
  ctx.beginPath();
  if (shape === "rect" && pts.length >= 2) {
    const a = pts[0];
    const b = pts[1];
    ctx.rect(a.x * w, a.y * h, (b.x - a.x) * w, (b.y - a.y) * h);
    return;
  }
  if (shape === "line" && pts.length >= 2) {
    ctx.moveTo(pts[0].x * w, pts[0].y * h);
    ctx.lineTo(pts[1].x * w, pts[1].y * h);
    return;
  }
  pts.forEach((p, i) => {
    const x = p.x * w;
    const y = p.y * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  if (shape === "polygon") ctx.closePath();
}

export function drawRegions(ctx, regions, w, h, { draft, selectedIndex } = {}) {
  ctx.clearRect(0, 0, w, h);

  const paint = (region, isDraft, index) => {
    const color = REGION_COLOR[region.type] || "#2563EB";
    const pts = region.points || [];
    if (!pts.length) return;
    const shape = normalizeShape(region.shape);

    if (shape === "brush" || shape === "line") {
      pathFor(ctx, region, w, h);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = isDraft ? `${color}99` : color;
      ctx.lineWidth = shape === "line" ? Math.max(3, h * 0.006) : Math.max(8, h * 0.035);
      ctx.stroke();
      return;
    }

    pathFor(ctx, region, w, h);
    ctx.fillStyle = isDraft ? `${color}33` : `${color}47`;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, h * 0.004);
    ctx.stroke();

    if (!isDraft && selectedIndex === index) {
      const b = regionBounds(region);
      ctx.setLineDash([10, 6]);
      ctx.strokeStyle = "#013144";
      ctx.lineWidth = Math.max(2, h * 0.005);
      ctx.strokeRect(b.x * w - 4, b.y * h - 4, b.w * w + 8, b.h * h + 8);
      ctx.setLineDash([]);
    }
  };

  regions.forEach((r, i) => paint(r, false, i));
  if (draft) paint(draft, true, -1);
}

export function regionAtPoint(regions, point) {
  for (let i = regions.length - 1; i >= 0; i -= 1) {
    const b = regionBounds(regions[i]);
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) return i;
  }
  return -1;
}

export function translateRegion(region, dx, dy) {
  return {
    ...region,
    points: (region.points || []).map((p) => ({ x: Math.min(1, Math.max(0, p.x + dx)), y: Math.min(1, Math.max(0, p.y + dy)) })),
  };
}

// Máscara binaria para el proveedor de IA: blanco = intervenir, negro = conservar.
// Se genera a la medida EXACTA de la fotografía original (sin reescalar), para
// que un motor con inpainting real reciba píxeles alineados.
// `operation` limita la máscara a las zonas de esa operación: así la máscara de
// demolición queda separada de las de acabados, construcción o reparación.
export function renderMaskDataUrl(regions, width, height, { operation = null } = {}) {
  const w = Math.max(1, Math.round(width || 1));
  const h = Math.max(1, Math.round(height || 1));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#FFFFFF";

  const paint = (region) => {
    if (!(region.points || []).length) return;
    const shape = normalizeShape(region.shape);
    pathFor(ctx, { ...region, shape }, w, h);
    if (shape === "brush" || shape === "line") {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = shape === "line" ? Math.max(3, h * 0.008) : Math.max(10, h * 0.04);
      ctx.stroke();
    } else {
      ctx.fill();
    }
  };
  for (const region of regions || []) {
    if (region.type !== "conservar" && (!operation || OPERATION_BY_REGION[region.type] === operation)) paint(region);
  }
  // Las marcas protegidas recortan cualquier intervención que se superponga.
  ctx.fillStyle = "#000000";
  ctx.strokeStyle = "#000000";
  for (const region of regions || []) {
    if (region.type === "conservar") paint(region);
  }

  return canvas.toDataURL("image/png");
}

// Cobertura real de la máscara: porcentaje de píxeles blancos (zona a intervenir).
// Se usa como salvaguarda antes de enviar un trabajo a un motor externo: una
// máscara vacía no tiene nada que reconstruir y solo consumiría créditos.
export async function measureMaskCoverage(dataUrl) {
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("No se pudo leer la máscara"));
    image.src = dataUrl;
  });
  const scale = Math.min(1, 400 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let white = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 128) white += 1;
  }
  return Number(((100 * white) / (canvas.width * canvas.height)).toFixed(3));
}

export function dataUrlToFile(dataUrl, filename) {
  const [meta, b64] = dataUrl.split(",");
  const mime = /:(.*?);/.exec(meta)?.[1] || "image/png";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], filename, { type: mime });
}

export function regionSummary(regions) {
  const count = (key) => regions.filter((r) => r.type === key).length;
  return {
    total: regions.length,
    construir: count("construccion"),
    demoler: count("demolicion"),
    acabados: count("remodelacion"),
    reparar: count("reparacion"),
    conservar: count("conservar"),
  };
}

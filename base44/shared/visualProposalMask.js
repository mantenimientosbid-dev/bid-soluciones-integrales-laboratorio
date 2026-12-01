const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 16_384;

function span(mask, y, left, right, color) {
  const start = Math.max(0, Math.ceil(left - 0.5));
  const end = Math.min(mask.width, Math.ceil(right - 0.5));
  if (end <= start) return;
  const row = y * mask.stride + 1;
  mask.bytes.fill(color, row + start, row + end);
}

function fillPolygon(mask, points, color) {
  const starts = new Map();
  let first = mask.height;
  let last = 0;
  for (let i = 0; i < points.length; i += 1) {
    const from = points[i];
    const to = points[(i + 1) % points.length];
    if (from.y === to.y) continue;
    const [top, bottom] = from.y < to.y ? [from, to] : [to, from];
    const start = Math.max(0, Math.ceil(top.y - 0.5));
    const end = Math.min(mask.height, Math.ceil(bottom.y - 0.5));
    if (end <= start) continue;
    const dx = (bottom.x - top.x) / (bottom.y - top.y);
    const edge = { x: top.x + dx * (start + 0.5 - top.y), dx, end, direction: from === top ? 1 : -1 };
    if (!starts.has(start)) starts.set(start, []);
    starts.get(start).push(edge);
    first = Math.min(first, start);
    last = Math.max(last, end);
  }

  let active = [];
  for (let y = first; y < last; y += 1) {
    active = active.filter((edge) => edge.end > y);
    active.push(...(starts.get(y) || []));
    active.sort((a, b) => a.x - b.x);
    let winding = 0;
    let left = 0;
    for (const edge of active) {
      if (winding) span(mask, y, left, edge.x, color);
      left = edge.x;
      winding += edge.direction;
      edge.x += edge.dx;
    }
  }
}

function fillCircle(mask, center, radius, color) {
  const start = Math.max(0, Math.ceil(center.y - radius - 0.5));
  const end = Math.min(mask.height, Math.ceil(center.y + radius - 0.5));
  for (let y = start; y < end; y += 1) {
    const dy = y + 0.5 - center.y;
    const dx = Math.sqrt(Math.max(0, radius * radius - dy * dy));
    span(mask, y, center.x - dx, center.x + dx, color);
  }
}

function paintRegion(mask, region, color) {
  const points = region.points.map(({ x, y }) => ({ x: x * mask.width, y: y * mask.height }));
  if (region.shape === "rect") {
    const [a, b] = points;
    fillPolygon(mask, [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], color);
  } else if (region.shape === "polygon") {
    fillPolygon(mask, points, color);
  } else {
    // Mismo grosor y extremos redondos que las herramientas del lienzo.
    const radius = (region.shape === "line" ? Math.max(3, mask.height * 0.008) : Math.max(10, mask.height * 0.04)) / 2;
    points.forEach((point, index) => {
      fillCircle(mask, point, radius, color);
      const previous = points[index - 1];
      if (!previous) return;
      const dx = point.x - previous.x;
      const dy = point.y - previous.y;
      const length = Math.hypot(dx, dy);
      if (!length) return;
      const offsetX = -dy * radius / length;
      const offsetY = dx * radius / length;
      fillPolygon(mask, [
        { x: previous.x + offsetX, y: previous.y + offsetY },
        { x: point.x + offsetX, y: point.y + offsetY },
        { x: point.x - offsetX, y: point.y - offsetY },
        { x: previous.x - offsetX, y: previous.y - offsetY },
      ], color);
    });
  }
}

function pngChunk(type, bytes = new Uint8Array()) {
  const chunk = new Uint8Array(bytes.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, bytes.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(bytes, 8);
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, -4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
  return chunk;
}

export async function proposalMaskPng({ mask_size: { width, height }, target_regions }) {
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    throw new Error("La fotografía es demasiado grande para preparar su máscara.");
  }

  // PNG grayscale con un byte de filtro cero al inicio de cada fila.
  const stride = width + 1;
  const bytes = new Uint8Array(stride * height);
  const mask = { width, height, stride, bytes };
  for (const region of target_regions) if (region.type !== "conservar") paintRegion(mask, region, 255);
  for (const region of target_regions) if (region.type === "conservar") paintRegion(mask, region, 0);
  if (!bytes.includes(255)) throw new Error("Las marcas no dejan una zona disponible para intervenir.");

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header), pngChunk("IDAT", compressed), pngChunk("IEND"),
  ], { type: "image/png" });
}

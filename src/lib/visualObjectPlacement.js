import {
  isObjectRegion, objectRegionLabel, objectTypologyFromRegion,
} from "../../base44/shared/sceneEngine/photoObjects.js";

export { isObjectRegion, objectTypologyFromRegion };

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value) => Math.round(value * 100000) / 100000;

export function makeObjectRegion(key) {
  if (!/^[-a-zA-Z0-9_]{1,60}$/.test(key || "")) throw new Error("Selecciona una tipología válida.");
  return {
    type: "construccion", shape: "polygon", label: objectRegionLabel(key),
    points: [{ x: 0.33, y: 0.38 }, { x: 0.67, y: 0.38 }, { x: 0.67, y: 0.62 }, { x: 0.33, y: 0.62 }],
  };
}

export function objectCenter(region) {
  return {
    x: region.points.reduce((sum, point) => sum + point.x, 0) / 4,
    y: region.points.reduce((sum, point) => sum + point.y, 0) / 4,
  };
}

export function objectRegionAtPoint(regions, point) {
  for (let index = regions.length - 1; index >= 0; index--) {
    const region = regions[index];
    if (!isObjectRegion(region)) continue;
    let inside = false;
    for (let corner = 0; corner < 4; corner++) {
      const a = region.points[corner];
      const b = region.points[(corner + 1) % 4];
      if ((a.y > point.y) !== (b.y > point.y)
        && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    if (inside) return index;
  }
  return -1;
}

function withPoints(region, points) {
  return {
    ...region,
    points: points.map(({ x, y }) => ({ x: round(clamp(x, 0, 1)), y: round(clamp(y, 0, 1)) })),
  };
}

export function moveObjectRegion(region, dx, dy) {
  if (!isObjectRegion(region)) return region;
  const xs = region.points.map(({ x }) => x);
  const ys = region.points.map(({ y }) => y);
  const x = clamp(dx || 0, -Math.min(...xs), 1 - Math.max(...xs));
  const y = clamp(dy || 0, -Math.min(...ys), 1 - Math.max(...ys));
  return withPoints(region, region.points.map((point) => ({ x: point.x + x, y: point.y + y })));
}

// Se usa la relación de aspecto de la foto para operar en su plano de imagen.
function frame(region, width, height) {
  const points = region.points.map(({ x, y }) => ({ x: x * width, y: y * height }));
  const [a, b, , d] = points;
  const unitFrom = (origin, end) => {
    const x = end.x - origin.x;
    const y = end.y - origin.y;
    const length = Math.hypot(x, y);
    return length ? { x: x / length, y: y / length } : null;
  };
  return { points, horizontal: unitFrom(a, b), vertical: unitFrom(a, d) };
}

export function transformObjectRegion(region, { scaleX = 1, scaleY = 1, degrees = 0 } = {}, photo = {}) {
  if (!isObjectRegion(region)) return region;
  const { width = 1, height = 1 } = photo;
  const { points, horizontal, vertical } = frame(region, width, height);
  if (!horizontal || !vertical) return region;

  const center = objectCenter(region);
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const vectors = points.map((point) => {
    const x = point.x - center.x * width;
    const y = point.y - center.y * height;
    // Usar la base de los lados conserva también los contornos heredados oblicuos.
    const determinant = horizontal.x * vertical.y - horizontal.y * vertical.x;
    if (Math.abs(determinant) < 0.00001) return { x, y };
    const u = (x * vertical.y - y * vertical.x) / determinant * clamp(scaleX, 0.2, 4);
    const v = (y * horizontal.x - x * horizontal.y) / determinant * clamp(scaleY, 0.2, 4);
    const sx = u * horizontal.x + v * vertical.x;
    const sy = u * horizontal.y + v * vertical.y;
    return { x: (sx * cos - sy * sin) / width, y: (sx * sin + sy * cos) / height };
  });

  const xs = vectors.map(({ x }) => x);
  const ys = vectors.map(({ y }) => y);
  const fit = Math.min(1, 1 / (Math.max(...xs) - Math.min(...xs)), 1 / (Math.max(...ys) - Math.min(...ys)));
  const x = clamp(center.x, -Math.min(...xs) * fit, 1 - Math.max(...xs) * fit);
  const y = clamp(center.y, -Math.min(...ys) * fit, 1 - Math.max(...ys) * fit);
  return withPoints(region, vectors.map((point) => ({ x: x + point.x * fit, y: y + point.y * fit })));
}

export function resizeObjectFromCorner(region, index, point, { width, height }, minimum = 1) {
  if (!isObjectRegion(region)) return region;
  const { points, horizontal, vertical } = frame(region, width, height);
  if (!horizontal || !vertical) return region;

  const opposite = (index + 2) % 4;
  const anchor = points[opposite];
  const x = point.x * width - anchor.x;
  const y = point.y * height - anchor.y;
  const determinant = horizontal.x * vertical.y - horizontal.y * vertical.x;
  if (Math.abs(determinant) < 0.00001) return region;
  const signX = index === 1 || index === 2 ? 1 : -1;
  const signY = index >= 2 ? 1 : -1;
  const u = signX * Math.max(minimum, signX * (x * vertical.y - y * vertical.x) / determinant);
  const v = signY * Math.max(minimum, signY * (y * horizontal.x - x * horizontal.y) / determinant);

  const vertices = points.map((_, vertex) => {
    const hasWidth = vertex === index || vertex === (opposite ^ 1);
    const hasHeight = vertex === index || vertex === (opposite ^ 3);
    return {
      x: (anchor.x + (hasWidth ? horizontal.x * u : 0) + (hasHeight ? vertical.x * v : 0)) / width,
      y: (anchor.y + (hasWidth ? horizontal.y * u : 0) + (hasHeight ? vertical.y * v : 0)) / height,
    };
  });

  // Interpola el gesto hasta el borde sin mover la esquina opuesta.
  let fit = 1;
  vertices.forEach((vertex, at) => {
    const start = region.points[at];
    for (const axis of ["x", "y"]) {
      if (vertex[axis] < 0) fit = Math.min(fit, start[axis] / (start[axis] - vertex[axis]));
      if (vertex[axis] > 1) fit = Math.min(fit, (1 - start[axis]) / (vertex[axis] - start[axis]));
    }
  });
  return withPoints(region, vertices.map((vertex, at) => {
    const start = region.points[at];
    return { x: start.x + (vertex.x - start.x) * fit, y: start.y + (vertex.y - start.y) * fit };
  }));
}

function rotationHandle(region, width, height) {
  const ys = region.points.map((point) => point.y * height);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const above = top >= 41 || height - bottom < 41 && top >= height - bottom;
  const edge = above ? top : bottom;
  return {
    x: clamp(objectCenter(region).x * width, 11, width - 11),
    y: clamp(edge + (above ? -30 : 30), 11, height - 11),
    edge,
  };
}

export function hitObjectHandle(region, point, width, height) {
  if (!isObjectRegion(region) || !width || !height) return null;
  const rotation = rotationHandle(region, width, height);
  const handles = [
    { mode: "object-rotate", x: rotation.x, y: rotation.y },
    ...region.points.map(({ x, y }, index) => ({ mode: "object-resize", index, x: x * width, y: y * height })),
  ];
  let hit = null;
  let nearest = 22;
  for (const handle of handles) {
    const distance = Math.hypot(point.x * width - handle.x, point.y * height - handle.y);
    if (distance >= nearest) continue;
    nearest = distance;
    hit = { mode: handle.mode, index: handle.index };
  }
  return hit;
}

export function drawObjectHandles(ctx, region, width, height, displayWidth, displayHeight) {
  if (!isObjectRegion(region) || !displayWidth || !displayHeight) return;
  const rotation = rotationHandle(region, displayWidth, displayHeight);
  ctx.save();
  ctx.scale(width / displayWidth, height / displayHeight);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#fff";
  ctx.fillStyle = "#013144";
  for (const point of region.points) {
    ctx.beginPath();
    ctx.rect(point.x * displayWidth - 7, point.y * displayHeight - 7, 14, 14);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(rotation.x, rotation.edge);
  ctx.lineTo(rotation.x, rotation.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(rotation.x, rotation.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

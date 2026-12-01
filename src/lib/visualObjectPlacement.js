// Overlay conceptual en coordenadas normalizadas (0-1).
// No extrapola metros ni perspectiva desde una sola fotografía.
import { normalizeShape, regionAtPoint, regionBounds } from "./visualStudio.js";
import { getObjectGuide } from "./visualObjectGuides.js";

const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const round=v=>Math.round(v*100000)/100000;

export function isEditablePolygon(region) {
  return normalizeShape(region?.shape) === "polygon" && Array.isArray(region.points) &&
    region.points.length >= 3 && region.points.every((point) => Number.isFinite(point?.x) && Number.isFinite(point?.y));
}

export function moveRegionVertex(region, index, point) {
  if (!isEditablePolygon(region) || !region.points[index] || !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return region;
  const original = region.points[index];
  const x = round(clamp(point.x, 0, 1));
  const y = round(clamp(point.y, 0, 1));
  if (original.x === x && original.y === y) return region;
  const points = [...region.points];
  points[index] = { ...original, x, y };
  return { ...region, points };
}

export function mergeRegionGesture(current, original, edited) {
  if (current === original) return edited;
  const key = original.localKey || original.id;
  if (edited === original || !current || !key || (current.localKey || current.id) !== key
    || current.points !== original.points || current.shape !== original.shape || current.type !== original.type) return current;
  return { ...current, points: edited.points };
}

export function hitRegionVertex(region, point, width, height, radius = 22) {
  if (!isEditablePolygon(region) || !width || !height) return -1;
  let closest = -1;
  let minDistance = radius;
  region.points.forEach((vertex, index) => {
    const distance = Math.hypot((point.x - vertex.x) * width, (point.y - vertex.y) * height);
    if (distance < minDistance) {
      minDistance = distance;
      closest = index;
    }
  });
  return closest;
}

export function moveRegion(region, dx, dy) {
  if (!region?.points?.length) return region;
  const bounds = regionBounds(region);
  const x = clamp(Number(dx) || 0, -bounds.x, 1 - bounds.x - bounds.w);
  const y = clamp(Number(dy) || 0, -bounds.y, 1 - bounds.y - bounds.h);
  if (Math.abs(x) < 0.000005 && Math.abs(y) < 0.000005) return region;
  return { ...region, points: region.points.map((point) => ({
    ...point,
    x: round(clamp(point.x + x, 0, 1)),
    y: round(clamp(point.y + y, 0, 1)),
  })) };
}

function polygonContains(points, point) {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const a = points[previous];
    const b = points[index];
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    if (Math.abs(cross) < 1e-10 && point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x) &&
      point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y)) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function editableRegionAtPoint(regions, point) {
  for (let index = regions.length - 1; index >= 0; index -= 1) {
    const region = regions[index];
    const hit = isEditablePolygon(region) ? polygonContains(region.points, point) : regionAtPoint([region], point) !== -1;
    if (hit) return index;
  }
  return -1;
}

export const OBJECT_PREFIX = "Elemento · ";
export const objectTypologyFromRegion = (region) => String(region?.label || "").startsWith(OBJECT_PREFIX)
  ? String(region.label).slice(OBJECT_PREFIX.length) : "";

export function isObjectRegion(region) {
  return region?.type === "construccion" && isEditablePolygon(region) && region.points.length === 4
    && !!objectTypologyFromRegion(region);
}

const PLACEMENT_CENTERS = [
  [0.5, 0.5], [0.60, 0.64], [0.4, 0.36], [0.64, 0.4], [0.36, 0.6],
  [0.73, 0.71], [0.27, 0.29], [0.29, 0.73], [0.71, 0.27],
];

export function makeObjectRegion(key, regions = []) {
  if (!key || !/^[-a-zA-Z0-9_]{1,80}$/.test(key)) throw Error("Selecciona una tipología válida.");
  const { width, height } = getObjectGuide(key);
  const existingCenters = regions.filter(isObjectRegion).map(objectCenter);
  const [x, y] = PLACEMENT_CENTERS.find(([x, y]) => (
    existingCenters.every((center) => Math.hypot(x - center.x, y - center.y) >= 0.12)
  )) || PLACEMENT_CENTERS[0];
  const left = round(x - width / 2);
  const right = round(x + width / 2);
  const top = round(y - height / 2);
  const bottom = round(y + height / 2);
  return {
    type: "construccion", shape: "polygon", label: OBJECT_PREFIX + key,
    points: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }],
  };
}

export function objectCenter(region) {
  return {
    x: region.points.reduce((sum, point) => sum + point.x, 0) / 4,
    y: region.points.reduce((sum, point) => sum + point.y, 0) / 4,
  };
}

export function moveObjectRegion(region, dx, dy) {
  return isObjectRegion(region) ? moveRegion(region, dx, dy) : region;
}

export function transformObjectRegion(region, { scaleX = 1, scaleY = 1, degrees = 0, aspectRatio = 1 } = {}) {
  if (!isObjectRegion(region)) return region;
  const numericDegrees = Number(degrees);
  const rotation = Number.isFinite(numericDegrees) ? numericDegrees % 360 : 0;
  const sx = clamp(Number(scaleX) || 1, 0.2, 4);
  const sy = clamp(Number(scaleY) || 1, 0.2, 4);
  if (!rotation && sx === 1 && sy === 1) return region;
  const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1;
  const center = objectCenter(region);
  const angle = rotation * Math.PI / 180;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const offsets = region.points.map((point) => {
    const x = (point.x - center.x) * sx * ratio;
    const y = (point.y - center.y) * sy;
    return { x: (x * cos - y * sin) / ratio, y: x * sin + y * cos };
  });
  const extent = regionBounds({ points: offsets });
  const fit = Math.min(1, 1 / extent.w, 1 / extent.h);
  const points = offsets.map(({ x, y }) => ({ x: center.x + x * fit, y: center.y + y * fit }));
  const bounds = regionBounds({ points });
  const dx = clamp(0, -bounds.x, 1 - bounds.x - bounds.w);
  const dy = clamp(0, -bounds.y, 1 - bounds.y - bounds.h);
  const next = points.map(({ x, y }, index) => ({
    ...region.points[index], x: round(clamp(x + dx, 0, 1)), y: round(clamp(y + dy, 0, 1)),
  }));
  return next.every(({ x, y }, index) => x === region.points[index].x && y === region.points[index].y)
    ? region : { ...region, points: next };
}

export function objectRotationHandle(region, width, height) {
  if (!isObjectRegion(region) || !width || !height) return null;
  const bounds = regionBounds(region);
  const { x, y } = objectCenter(region);
  const insetX = Math.min(0.5, 22 / width);
  const insetY = Math.min(0.5, 22 / height);
  const candidates = [
    { x, y: bounds.y - 34 / height },
    { x: bounds.x + bounds.w + 34 / width, y },
    { x, y: bounds.y + bounds.h + 34 / height },
    { x: bounds.x - 34 / width, y },
  ];
  const clamped = candidates.map((point) => ({
    x: clamp(point.x, insetX, 1 - insetX),
    y: clamp(point.y, insetY, 1 - insetY),
  }));
  const clearance = (point) => Math.min(...region.points.map((vertex) => (
    Math.hypot((point.x - vertex.x) * width, (point.y - vertex.y) * height)
  )));
  return clamped.find((point, index) => point.x === candidates[index].x && point.y === candidates[index].y)
    || clamped.reduce((best, point) => clearance(point) > clearance(best) ? point : best);
}

export function hitObjectHandle(region, point, width, height) {
  const rotation = objectRotationHandle(region, width, height);
  if (!rotation) return null;
  if (Math.hypot((point.x - rotation.x) * width, (point.y - rotation.y) * height) < 22) {
    return { mode: "object-rotate" };
  }
  const index = hitRegionVertex(region, point, width, height, 20);
  return index >= 0 ? { mode: "object-resize", index } : null;
}

const GUIDE_COLORS = {
  front: "#DBEAFEAD",
  side: "#60A5FA8F",
  top: "#EFF6FFC2",
  opening: "#17305DD9",
  reveal: "#5D7DA8DD",
};

export function objectGuideGeometry(region, storage = region?.storage) {
  if (!isObjectRegion(region)) return null;
  const guide = getObjectGuide(objectTypologyFromRegion(region), storage);
  const [topLeft, topRight, bottomRight, bottomLeft] = region.points;
  const axisValue = (u, v, axis) => (1 - v) * ((1 - u) * topLeft[axis] + u * topRight[axis]) +
    v * ((1 - u) * bottomLeft[axis] + u * bottomRight[axis]);
  const project = ([u, v]) => ({ x: axisValue(u, v, "x"), y: axisValue(u, v, "y") });
  return {
    ...guide,
    faces: guide.faces.map(({ points, tone }) => ({ tone, points: points.map(project) })),
    lines: guide.lines.map((points) => points.map(project)),
  };
}

export function drawObjectGuide(ctx, region, width, height, storage) {
  const guide = objectGuideGeometry(region, storage);
  if (!guide) return;
  const trace = (points) => {
    ctx.beginPath();
    points.forEach(({ x, y }, index) => {
      if (index === 0) ctx.moveTo(x * width, y * height);
      else ctx.lineTo(x * width, y * height);
    });
  };
  ctx.save();
  ctx.lineWidth = Math.max(2, Math.min(width, height) * 0.003);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#1E3A8ACC";
  for (const { points, tone } of guide.faces) {
    trace(points);
    ctx.closePath();
    ctx.fillStyle = GUIDE_COLORS[tone];
    ctx.fill();
    ctx.stroke();
  }
  for (const line of guide.lines) {
    trace(line);
    ctx.stroke();
  }
  ctx.restore();
}

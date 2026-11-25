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

export const OBJECT_PREFIX="Elemento · ";
export const objectTypologyFromRegion=r=>String(r?.label||"").startsWith(OBJECT_PREFIX) ? String(r.label).slice(OBJECT_PREFIX.length) : "";
export function isObjectRegion(r){
 return r?.type==="construccion"&&r.shape==="polygon"&&r.points?.length===4
 && !!objectTypologyFromRegion(r)
 && r.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
}
export function makeObjectRegion(key){
 if(!key||!/^[-a-zA-Z0-9_]{1,80}$/.test(key)) throw Error("Selecciona una tipología válida.");
 const { width, height } = getObjectGuide(key);
 const left = round((1 - width) / 2);
 const right = round((1 + width) / 2);
 const top = round((1 - height) / 2);
 const bottom = round((1 + height) / 2);
 return {type:"construccion",shape:"polygon",label:OBJECT_PREFIX+key,points:[
 {x:left,y:top},{x:right,y:top},{x:right,y:bottom},{x:left,y:bottom}]};
}
export function objectCenter(r){
 return {x:r.points.reduce((s,p)=>s+p.x,0)/4,y:r.points.reduce((s,p)=>s+p.y,0)/4};
}
export function moveObjectRegion(r,dx,dy){
 return isObjectRegion(r) ? moveRegion(r,dx,dy) : r;
}
export function transformObjectRegion(r,{scaleX=1,scaleY=1,degrees=0}={}){
 if(!isObjectRegion(r))return r;
 const c=objectCenter(r),a=(Number(degrees)||0)*Math.PI/180;
 const sx=clamp(Number(scaleX)||1,.2,4),sy=clamp(Number(scaleY)||1,.2,4);
 const vectors=r.points.map(p=>{const x=(p.x-c.x)*sx,y=(p.y-c.y)*sy;return{x:x*Math.cos(a)-y*Math.sin(a),y:x*Math.sin(a)+y*Math.cos(a)}});
 const mx=Math.max(.00001,...vectors.map(p=>Math.abs(p.x))),my=Math.max(.00001,...vectors.map(p=>Math.abs(p.y)));
 const fit=Math.min(1,c.x/mx,(1-c.x)/mx,c.y/my,(1-c.y)/my);
 return {...r,points:vectors.map(p=>({x:round(clamp(c.x+p.x*fit,0,1)),y:round(clamp(c.y+p.y*fit,0,1))}))};
}
export function hitObjectHandle(r,p,w,h){
 if(!isObjectRegion(r)||!w||!h)return null;
 const index = hitRegionVertex(r, p, w, h, 20);
 if (index >= 0) return {mode:"object-resize",index};
 const c=objectCenter(r),top=Math.min(...r.points.map(p=>p.y));
 if(Math.hypot((p.x-c.x)*w,(p.y-(top-27/h))*h)<20)return {mode:"object-rotate"};
 return null;
}
const GUIDE_COLORS = {
  front: "#DBEAFEAD",
  side: "#60A5FA8F",
  top: "#EFF6FFC2",
  opening: "#1E40AF70",
};

export function drawObjectGuide(ctx, region, width, height) {
  if (!isObjectRegion(region)) return;
  const guide = getObjectGuide(objectTypologyFromRegion(region));
  const [topLeft, topRight, bottomRight, bottomLeft] = region.points;
  const project = ([u, v], axis) => (1 - v) * ((1 - u) * topLeft[axis] + u * topRight[axis]) +
    v * ((1 - u) * bottomLeft[axis] + u * bottomRight[axis]);
  const trace = (points) => {
    ctx.beginPath();
    points.forEach((point, index) => {
      const x = project(point, "x") * width;
      const y = project(point, "y") * height;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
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

// Overlay conceptual en coordenadas normalizadas (0-1).
// No extrapola metros ni perspectiva desde una sola fotografía.
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const round=v=>Math.round(v*100000)/100000;
export const OBJECT_PREFIX="Elemento · ";
export const objectTypologyFromRegion=r=>String(r?.label||"").startsWith(OBJECT_PREFIX) ? String(r.label).slice(OBJECT_PREFIX.length) : "";
export function isObjectRegion(r){
 return r?.type==="construccion"&&r.shape==="polygon"&&r.points?.length===4
 && !!objectTypologyFromRegion(r)
 && r.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
}
export function makeObjectRegion(key){
 if(!key||!/^[-a-zA-Z0-9_]{1,80}$/.test(key)) throw Error("Selecciona una tipología válida.");
 return {type:"construccion",shape:"polygon",label:OBJECT_PREFIX+key,points:[
 {x:.33,y:.38},{x:.67,y:.38},{x:.67,y:.62},{x:.33,y:.62}]};
}
export function objectCenter(r){
 return {x:r.points.reduce((s,p)=>s+p.x,0)/4,y:r.points.reduce((s,p)=>s+p.y,0)/4};
}
export function moveObjectRegion(r,dx,dy){
 if(!isObjectRegion(r)) return r;
 const xs=r.points.map(p=>p.x),ys=r.points.map(p=>p.y);
 const x=clamp(Number(dx)||0,-Math.min(...xs),1-Math.max(...xs));
 const y=clamp(Number(dy)||0,-Math.min(...ys),1-Math.max(...ys));
 return {...r,points:r.points.map(p=>({x:round(p.x+x),y:round(p.y+y)}))};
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
 for(let i=0;i<4;i++)if(Math.hypot((p.x-r.points[i].x)*w,(p.y-r.points[i].y)*h)<20)return {mode:"object-resize",index:i};
 const c=objectCenter(r),top=Math.min(...r.points.map(p=>p.y));
 if(Math.hypot((p.x-c.x)*w,(p.y-(top-27/h))*h)<20)return {mode:"object-rotate"};
 return null;
}
export function drawObjectHandles(ctx,r,w,h){
 if(!isObjectRegion(r))return;
 const c=objectCenter(r),top=Math.min(...r.points.map(p=>p.y));
 ctx.save();ctx.lineWidth=2;ctx.strokeStyle="#fff";ctx.fillStyle="#013144";
 r.points.forEach(p=>{ctx.beginPath();ctx.rect(p.x*w-7,p.y*h-7,14,14);ctx.fill();ctx.stroke()});
 ctx.beginPath();ctx.moveTo(c.x*w,top*h);ctx.lineTo(c.x*w,top*h-27);ctx.stroke();
 ctx.beginPath();ctx.arc(c.x*w,top*h-27,8,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.restore();
}

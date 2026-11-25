import test from "node:test";
import assert from "node:assert/strict";
import {
  editableRegionAtPoint, hitObjectHandle, isObjectRegion, makeObjectRegion, moveObjectRegion,
  objectGuideGeometry, objectRotationHandle, objectTypologyFromRegion, transformObjectRegion,
} from "../src/lib/visualObjectPlacement.js";
const valid=r=>r.points.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
test("tipología persistida y región compatible con EditRegion",()=>{const r=makeObjectRegion("muro_divisorio");assert.equal(objectTypologyFromRegion(r),"muro_divisorio");assert.equal(isObjectRegion(r),true);assert.equal(r.points.length,4)});
test("requiere clave de catálogo",()=>assert.throws(()=>makeObjectRegion("")));
test("desplazamiento mantiene objeto dentro de la fotografía",()=>{const r=moveObjectRegion(makeObjectRegion("tocador"),20,-20);assert.ok(valid(r));assert.equal(r.type,"construccion")});
test("escala y rotación mantienen vértices válidos",()=>{let r=makeObjectRegion("piso");for(let i=0;i<12;i++)r=transformObjectRegion(r,{degrees:30,scaleX:1.1,scaleY:1.1});assert.ok(valid(r));assert.equal(r.shape,"polygon")});
test("señal de controles en coordenadas de pantalla",()=>{const r=makeObjectRegion("muro_divisorio");assert.equal(hitObjectHandle(r,r.points[0],400,300)?.mode,"object-resize")});
test("marcas libres no se convierten en objetos",()=>{const r={type:"construccion",shape:"polygon",points:makeObjectRegion("muro").points,label:"Marca normal"};assert.equal(isObjectRegion(r),false);assert.equal(transformObjectRegion(r,{degrees:90}),r)});

test("girar en una fotografía rectangular conserva la forma en pantalla", () => {
  const region = { ...makeObjectRegion("barra"), id: "barra-1", points: [
    { x: .4, y: .3 }, { x: .6, y: .3 }, { x: .6, y: .7 }, { x: .4, y: .7 },
  ] };
  assert.deepEqual(transformObjectRegion(region, { degrees: 90, aspectRatio: 2 }), {
    ...region,
    points: [{ x: .6, y: .3 }, { x: .6, y: .7 }, { x: .4, y: .7 }, { x: .4, y: .3 }],
  });
  assert.equal(transformObjectRegion(region, { degrees: 360, aspectRatio: 2 }), region);
});

test("el control de giro cabe junto a la barra pegada al borde superior de una foto móvil", () => {
  const region = moveObjectRegion(makeObjectRegion("barra"), 0, -1);
  const width = 330;
  const height = 132;
  const point = objectRotationHandle(region, width, height);
  assert.ok(point, "el control debe estar disponible al tocar la barra");
  assert.ok(point.x * width >= 22 && (1 - point.x) * width >= 22);
  assert.ok(point.y * height >= 22 && (1 - point.y) * height >= 22);
  assert.equal(hitObjectHandle(region, point, width, height)?.mode, "object-rotate");
});

test("la guía se proyecta sobre los cuatro vértices ajustados y mantiene la abertura", () => {
  const region = { ...makeObjectRegion("barra"), points: [
    { x: .1, y: .2 }, { x: .7, y: .1 }, { x: .9, y: .8 }, { x: .2, y: .9 },
  ] };
  const guide = objectGuideGeometry(region);
  assert.ok(guide, "la foto y la vista previa necesitan el mismo contorno");
  const top = guide.faces.find(({ tone }) => tone === "top");
  assert.ok(Math.abs(top.points[0].x - .1489) < 1e-10);
  assert.ok(Math.abs(top.points[0].y - .407) < 1e-10);
  assert.ok(guide.faces.some(({ tone }) => tone === "opening"));
  assert.ok(!objectGuideGeometry({ ...region, storage: "puertas" }).faces.some(({ tone }) => tone === "opening"));
});

test("colocar otra barra aparta el centro para poder seleccionar cada objeto", () => {
  const first = makeObjectRegion("barra");
  const second = makeObjectRegion("barra", [first]);
  assert.notDeepEqual(second.points, first.points);
  assert.equal(editableRegionAtPoint([first, second], first.points[0]), 0);
  assert.equal(editableRegionAtPoint([first, second], second.points[2]), 1);
});

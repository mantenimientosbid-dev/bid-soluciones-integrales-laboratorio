import test from "node:test";
import assert from "node:assert/strict";
import {
  hitObjectHandle, makeObjectRegion, objectRegionAtPoint, resizeObjectFromCorner, transformObjectRegion,
} from "../src/lib/visualObjectPlacement.js";
import { mergePhotoRegions, photoObjectTarget } from "../base44/shared/sceneEngine/photoObjects.js";
import { buildAutoProposal } from "../base44/shared/sceneEngine/autoScene.js";

const id = "8ced6555-140b-4b9a-99d5-f166706c8c7a";
const nextId = "8ced6555-140b-4b9a-99d5-f166706c8c7b";
const wall = makeObjectRegion("muro_divisorio");
const photo = { width: 1000, height: 400 };
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.001, `${actual} ≠ ${expected}`);

test("90° conserva el largo físico de pantalla en una fotografía panorámica", () => {
  const rotated = transformObjectRegion(wall, { degrees: 90 }, photo);
  closeTo(rotated.points[1].x, rotated.points[0].x);
  closeTo((rotated.points[1].y - rotated.points[0].y) * photo.height, 340);
});

test("arrastrar una esquina fija la opuesta y modifica ancho y alto de forma independiente", () => {
  const resized = resizeObjectFromCorner(wall, 2, { x: 0.78, y: 0.55 }, photo);
  assert.deepEqual(resized.points[0], { x: 0.33, y: 0.38 });
  assert.deepEqual(resized.points[2], { x: 0.78, y: 0.55 });
  assert.deepEqual(resized.points[1], { x: 0.78, y: 0.38 });
});

test("el control de rotación se mantiene dentro de una foto angosta si toca el borde superior", () => {
  const atTop = { ...wall, points: wall.points.map(({ x, y }) => ({ x, y: y - 0.38 })) };
  assert.equal(hitObjectHandle(atTop, { x: 0.5, y: 0.24 + 30 / 160 }, 280, 160)?.mode, "object-rotate");
});

test("un rectángulo girado no intercepta toques fuera de su contorno", () => {
  const rotated = transformObjectRegion(wall, { degrees: 45 });
  assert.equal(objectRegionAtPoint([wall, rotated], { x: 0.35, y: 0.39 }), 0);
  assert.equal(objectRegionAtPoint([wall, rotated], { x: 0.5, y: 0.5 }), 1);
});

test("recargar usa la geometría guardada y reemplaza solo la marca heredada vinculada", () => {
  const legacy = { ...wall, id: "old-region" };
  const brush = { id: "brush", type: "conservar", shape: "brush", points: [{ x: 0, y: 0 }] };
  const geometry = { shape: "polygon", points: [{ x: 0.2, y: 0.1 }, { x: 0.5, y: 0.2 }, { x: 0.4, y: 0.4 }, { x: 0.1, y: 0.3 }] };
  const persisted = JSON.parse(JSON.stringify({
    id: "wall-element", typology_key: "muro_divisorio", geometry, appears_stage: 2, closes_stage: 4,
    technical_meta: { photo_object_id: id, photo_object_legacy_region_id: legacy.id },
    measurements: [{ key: "longitud", value: 3, unit: "m", source: "declarada" }],
  }));
  const [mark, object] = mergePhotoRegions([brush, legacy], [persisted]);
  assert.equal(mark, brush);
  assert.equal(object.elementId, persisted.id);
  assert.equal(object.photoObjectId, id);
  assert.deepEqual(object.points, geometry.points);
  const [retainedZone] = mergePhotoRegions([legacy], [{ ...persisted, is_deleted: true }]);
  assert.equal(retainedZone.id, legacy.id);
  assert.equal(retainedZone.elementId, undefined);
  assert.equal(retainedZone.label, "muro_divisorio");
});

test("las marcas heredadas solo enlazan elementos compatibles sin apropiarse de los demás", () => {
  const legacy = { ...wall, id: "old-region" };
  const geometry = { shape: "polygon", points: wall.points };
  const wrong = { id: "other", element_type: "muro", typology_key: "muro_exterior", geometry };
  const right = { ...wrong, id: "old-wall", typology_key: "muro_divisorio" };
  assert.equal(mergePhotoRegions([legacy], [wrong, right])[0].elementId, right.id);
  assert.equal(mergePhotoRegions([legacy], [wrong, right, { ...right, id: "ambiguous" }])[0].elementId, undefined);
});

test("reintentar guardar un objeto resuelve el mismo elemento aunque falte su id de Base44", () => {
  const existing = { id: "wall-element", technical_meta: { photo_object_id: id } };
  assert.equal(photoObjectTarget([existing], id, "")?.id, "wall-element");
  assert.equal(photoObjectTarget([existing], nextId, ""), null);
  assert.throws(() => photoObjectTarget([existing], nextId, existing.id), /identificador/);
});

test("la misma marca heredada conserva su elemento si se reabre tras un guardado sin respuesta", () => {
  const existing = {
    id: "wall-element", technical_meta: { photo_object_id: id, photo_object_legacy_region_id: "old-region" },
  };
  assert.equal(photoObjectTarget([existing], nextId, "", "old-region"), existing);
});

test("una zona de borrador conserva su identificador al guardar zonas y recargar", () => {
  const draft = { ...wall, id: "recreated-zone", photo_object_id: id };
  assert.equal(mergePhotoRegions([draft], [])[0].photoObjectId, id);
  const saved = { id: "wall-element", typology_key: "muro_divisorio", geometry: wall, technical_meta: { photo_object_id: id } };
  assert.deepEqual(mergePhotoRegions([draft, { id: "ordinary-zone" }], [saved]).map((region) => region.id), ["recreated-zone", "ordinary-zone"]);
});

test("preparar la escena reserva la marca de un objeto guardado y conserva el índice de las demás", () => {
  const plainRegion = { ...wall, label: "zona libre" };
  const result = buildAutoProposal({
    regions: [wall, plainRegion],
    occupiedRegionIndexes: [0],
    systemElements: [{ element_key: "muro_base", element_type: "muro" }],
  });
  assert.deepEqual(result.proposals.map((proposal) => proposal.region_index), [1]);
});

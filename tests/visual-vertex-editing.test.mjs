import assert from "node:assert/strict";
import test from "node:test";
import { editableRegionAtPoint, hitRegionVertex, isObjectRegion, mergeRegionGesture, moveRegion, moveRegionVertex } from "../src/lib/visualObjectPlacement.js";

const polygon = {
  id: "opening-a",
  type: "construccion",
  shape: "polygon",
  label: "Elemento · muro_divisorio",
  points: [{ x: 0.1, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.6, y: 0.8 }, { x: 0.3, y: 0.8 }],
};

test("each corner moves independently without replacing the shape identity", () => {
  for (let index = 0; index < polygon.points.length; index += 1) {
    const changed = moveRegionVertex(polygon, index, { x: -0.1, y: 0.45 });
    assert.deepEqual(changed, {
      ...polygon,
      points: polygon.points.map((point, i) => i === index ? { x: 0, y: 0.45 } : point),
    });
  }
  assert.deepEqual(polygon.points[0], { x: 0.1, y: 0.2 });
});

test("legacy polygon marks can edit a corner without becoming catalogue objects", () => {
  const mark = { ...polygon, shape: "poligono", type: "demolicion", label: "Ventanas" };
  const changed = moveRegionVertex(mark, 1, { x: 0.84, y: 0.22 });
  assert.deepEqual(changed, {
    ...mark,
    points: [mark.points[0], { x: 0.84, y: 0.22 }, mark.points[2], mark.points[3]],
  });
  assert.equal(isObjectRegion(changed), false);
});

test("touch near two handles resolves to the nearest vertex in screen pixels", () => {
  const triangle = { shape: "polygon", points: [{ x: 0.15, y: 0.2 }, { x: 0.21, y: 0.2 }, { x: 0.4, y: 0.8 }] };
  assert.equal(hitRegionVertex(triangle, { x: 0.205, y: 0.23 }, 320, 260), 1);
  assert.equal(hitRegionVertex(triangle, { x: 0.205, y: 0.23 }, 320, 900), -1);
});

test("moving a trapezoid against a photo boundary preserves its shape", () => {
  assert.deepEqual(moveRegion(polygon, -0.3, 0.4).points, [
    { x: 0, y: 0.4 }, { x: 0.7, y: 0.4 }, { x: 0.5, y: 1 }, { x: 0.2, y: 1 },
  ]);
});

test("selection uses the trapezoid interior and reaches a mark underneath", () => {
  const underlying = { shape: "rect", points: [{ x: 0.05, y: 0.5 }, { x: 0.3, y: 0.85 }] };
  assert.equal(editableRegionAtPoint([underlying, polygon], { x: 0.2, y: 0.7 }), 0);
  assert.equal(editableRegionAtPoint([underlying, polygon], { x: 0.5, y: 0.7 }), 1);
  assert.equal(editableRegionAtPoint([polygon], { x: 0.2, y: 0.7 }), -1);
});

test("completar un arrastre conserva la asociación guardada mientras los vértices siguen vigentes", () => {
  const original = { ...polygon, id: undefined, localKey: "new-object" };
  const duringSave = { ...original, id: "saved", elementId: "building-element" };
  const edited = moveRegionVertex(original, 1, { x: .75, y: .31 });
  assert.deepEqual(mergeRegionGesture(duringSave, original, edited), { ...duringSave, points: edited.points });
  const anotherEdit = moveRegionVertex(duringSave, 0, { x: .04, y: .48 });
  assert.equal(mergeRegionGesture(anotherEdit, original, edited), anotherEdit);
  const anotherObject = { ...duringSave, localKey: "another" };
  assert.equal(mergeRegionGesture(anotherObject, original, edited), anotherObject);
});

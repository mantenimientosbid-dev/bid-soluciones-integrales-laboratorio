import test from "node:test";
import assert from "node:assert/strict";
import { buildVisualCatalog } from "../src/lib/visualTypologyCatalog.js";
import { getObjectGuide } from "../src/lib/visualObjectGuides.js";

test("los grupos muestran hojas activas con el nombre del catálogo y permiten nuevas familias", () => {
  const catalog = buildVisualCatalog([
    { key: "muros", label: "Muros", active: true },
    { key: "muro_divisorio", label: "Muro divisorio", parent_key: "muros", active: true },
    { key: "muro_oculto", label: "Muro oculto", parent_key: "muros", active: false },
    { key: "mueble_tablaroca", label: "Mueble de tablaroca", active: true },
    { key: "equipamiento", label: "Equipamiento", active: true },
    { key: "lavadero", label: "Lavadero", parent_key: "equipamiento", active: true },
  ]);

  assert.deepEqual(catalog.slice(0, 8).map(({ label }) => label), [
    "Muros", "Puertas y vanos", "Pisos", "Plafones", "Muebles", "Barras", "Pérgolas", "Elementos personalizados",
  ]);
  assert.deepEqual(catalog.filter(({ items }) => items.length).map(({ label, items }) => [
    label, items.map(({ key, label: name }) => [key, name]),
  ]), [
    ["Muros", [["muro_divisorio", "Muro divisorio"]]],
    ["Muebles", [["mueble_tablaroca", "Mueble de tablaroca"]]],
    ["Equipamiento", [["lavadero", "Lavadero"]]],
  ]);
});

test("los bocetos reconocibles comparten coordenadas con el lienzo y tienen una alternativa genérica", () => {
  const wall = getObjectGuide("muro_divisorio");
  const cabinet = getObjectGuide("mueble_tablaroca");
  const pergola = getObjectGuide("pergola");
  const unknown = getObjectGuide("lavadero");

  assert.equal(wall.label, "Muro divisorio");
  assert.equal(cabinet.label, "Mueble de tablaroca");
  assert.notDeepEqual(cabinet.faces, wall.faces);
  assert.ok(cabinet.lines.length > 0);
  assert.ok(pergola.faces.length > 3);
  assert.equal(unknown.id, "personalizado");
  for (const guide of [wall, cabinet, pergola, unknown]) {
    assert.ok(guide.faces.every(({ points }) => points.length >= 3));
    const lines = [...guide.faces.map(({ points }) => points), ...guide.lines];
    assert.ok(lines.flat(2).every((coordinate) => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1));
  }
});

test("la barra tiene cubierta y acceso abierto, con puertas y cajones solamente al indicarlos", () => {
  const guide = getObjectGuide("barra_tablaroca");
  const open = getObjectGuide("barra_tablaroca", "abierto");
  const doors = getObjectGuide("barra_tablaroca", "puertas");
  const drawers = getObjectGuide("barra_tablaroca", "cajones");

  assert.equal(guide.category, "barras");
  assert.ok(guide.faces.some(({ tone }) => tone === "top"));
  assert.ok(guide.faces.some(({ tone }) => tone === "side"));
  assert.ok(guide.faces.some(({ tone }) => tone === "opening"));
  assert.deepEqual(open, guide);
  assert.ok(!doors.faces.some(({ tone }) => tone === "opening"));
  assert.ok(!drawers.faces.some(({ tone }) => tone === "opening"));
  assert.notDeepEqual(doors.faces, drawers.faces);
});

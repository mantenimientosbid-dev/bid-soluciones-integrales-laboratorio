import assert from "node:assert/strict";
import test from "node:test";
import { fieldsForTypology, measurementsFromValues, technicalMetaFromValues, valuesFromElement } from "../src/lib/configurador/fields.js";

test("la ficha de barra conserva sus tres medidas declaradas sin deducirlas de la figura", () => {
  const { fields } = fieldsForTypology("barra");
  const dimensions = [
    { key: "longitud", value: 1.2, unit: "m", source: "declarada", verified: false },
    { key: "profundidad", value: .9, unit: "m", source: "declarada", verified: false },
    { key: "altura_barra", value: 1.3, unit: "m", source: "declarada", verified: false },
  ];
  const element = {
    geometry: { shape: "polygon", points: [{ x: .18, y: .31 }, { x: .62, y: .2 }, { x: .69, y: .8 }, { x: .21, y: .91 }] },
    measurements: dimensions,
  };
  const result = new Map(measurementsFromValues(fields, valuesFromElement(element, fields)).map((value) => [value.key, value]));
  assert.deepEqual(dimensions.map(({ key }) => result.get(key)), dimensions);
});

test("la ficha diferencia una preferencia de almacenamiento de un campo sin especificar", () => {
  const { fields } = fieldsForTypology("barra");
  const storage = fields.find(({ key }) => key === "almacenamiento");
  assert.deepEqual(storage.options.map(({ value }) => value), ["abierto", "puertas", "cajones"]);
  assert.equal(storage.required, false);
  assert.equal(technicalMetaFromValues(fields, { almacenamiento: "" }).almacenamiento, undefined);
  assert.equal(technicalMetaFromValues(fields, { almacenamiento: "cajones" }).almacenamiento, "cajones");
});

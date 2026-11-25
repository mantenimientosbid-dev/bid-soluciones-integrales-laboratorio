import test from "node:test";
import assert from "node:assert/strict";
import {
  defaultVisualDescription, getInterventionElement, mergeSuggestedMeasures, missingVisualInputs, regionsForVisualProposal, registeredConstructionSystem,
  summarizeIntervention, visualMeasures,
} from "../base44/shared/visualIntervention.js";
import { fieldsForIntervention } from "../src/lib/configurador/fields.js";

const measurement = (key, value, unit = "m") => ({ key, value, unit, source: "declarada", verified: false });

test("cerrar un vano conserva los campos de geometría que usa el motor y presenta las medidas pertinentes", () => {
  const { fields } = fieldsForIntervention("muro_divisorio", "cerrar_vano");
  assert.deepEqual(fields.map(({ key }) => key), ["longitud", "altura_libre", "espesor", "visual_material", "retirar_marco", "tratamiento_juntas", "acabado"]);
  assert.equal(fields[0].label, "Ancho del hueco");
  assert.ok(fields.every(({ required }) => !required));
});

test("las sugerencias vacías o en cero conservan las medidas humanas", () => {
  const registered = { width_m: 0.9, height_m: 2.2, depth_m: 0.12 };
  assert.deepEqual(mergeSuggestedMeasures(registered, {}), registered);
  assert.deepEqual(mergeSuggestedMeasures(registered, { width_m: 0.8, height_m: 0, depth_m: 0 }), registered);
});

test("dos elementos de una foto se mantienen separados y no prestan medidas a una marca libre", () => {
  const regions = [
    { elementId: "wall-a", shape: "polygon" },
    { elementId: "wall-b", shape: "polygon" },
    { shape: "rect" },
  ];
  const elements = [{ id: "wall-a" }, { id: "wall-b" }];
  assert.equal(getInterventionElement(elements, regions, 1).id, "wall-b");
  assert.equal(getInterventionElement(elements, regions, 2), null);
  assert.equal(getInterventionElement(elements, regions, -1), null);
  assert.equal(getInterventionElement([{ id: "other-photo" }], regions, 1), null);
  assert.deepEqual(regionsForVisualProposal(regions, 1, elements[1]), [regions[1]]);
  assert.deepEqual(regionsForVisualProposal(regions, -1, null), regions);
});

test("las medidas en el trabajo se proyectan sin convertir coordenadas de la foto", () => {
  const wall = summarizeIntervention({
    id: "wall-a", label: "Cierre del vano", typology_key: "muro_divisorio",
    technical_meta: { intervention_kind: "cerrar_vano", visual_material: "Tablaroca", acabado: "Pintura negra" },
    geometry: { width: 0.51085 },
    measurements: [measurement("longitud", 90, "cm"), measurement("altura_libre", 2.2), measurement("espesor", 120, "mm")],
  });
  assert.equal(wall.material, "Tablaroca");
  assert.equal(wall.finish, "Pintura negra");
  assert.deepEqual(visualMeasures(wall.measurements), { width_m: 0.9, height_m: 2.2, depth_m: 0.12 });
  assert.deepEqual(visualMeasures(summarizeIntervention({ geometry: { width: 0.51085 } }).measurements), {});
});

test("preparar una propuesta no pide ubicación, medidas ni estructura para cotizar", () => {
  assert.deepEqual(missingVisualInputs(["ubicacion", "medidas", "estructura", "zona", "objetivo"], {
    hasRegion: true, description: "Cerrar el hueco con tablaroca",
  }), []);
  assert.deepEqual(missingVisualInputs(["ubicacion", "zona"], { hasRegion: false }), ["Marca el área de la fotografía que quieres intervenir."]);
});

test("reutiliza la versión elegida del sistema y no adivina la versión si falta ese registro", () => {
  const v1 = { key: "tablaroca", systemId: "sys-1" };
  const v2 = { key: "tablaroca", systemId: "sys-2" };
  assert.equal(registeredConstructionSystem([v2, v1], { systemKey: "tablaroca", systemId: "sys-1" }), v1);
  assert.equal(registeredConstructionSystem([v2], { systemKey: "tablaroca", systemId: "sys-1" }), null);
});

test("las medidas de tipologías anteriores no confunden el muro completo con un vano", () => {
  assert.deepEqual(visualMeasures([measurement("longitud", 3), measurement("ancho_vano", 0.9)], "muro_divisorio"), { width_m: 3 });
  assert.deepEqual(visualMeasures([measurement("ancho_hueco", 0.8), measurement("altura_hueco", 2.2)], "puerta_vano"), { width_m: 0.8, height_m: 2.2 });
  assert.deepEqual(visualMeasures([measurement("altura_funcional", 1.1)], "tocador"), { height_m: 1.1 });
  assert.deepEqual(visualMeasures([measurement("area_ancho", 3), measurement("area_largo", 4)], "piso"), { width_m: 3, depth_m: 4 });
});

test("la ficha guardada ofrece una descripción editable sin volver a pedir el trabajo", () => {
  assert.equal(defaultVisualDescription({ kind: "cerrar_vano", material: "Tablaroca", finish: "Pintura negra" }),
    "Cerrar el hueco existente con tablaroca. Acabado previsto: Pintura negra.");
});

test("un acabado borrado en la ficha no reaparece desde el campo anterior", () => {
  assert.equal(summarizeIntervention({
    finish: "Pintura negra", technical_meta: { intervention_kind: "cerrar_vano", acabado: "" },
  }).finish, "");
});

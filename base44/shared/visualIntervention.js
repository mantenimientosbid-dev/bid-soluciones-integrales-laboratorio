import { geometryClassFor } from "./sceneEngine/functionalGeometry.js";
import {
  BARRA_MEASURE_KEYS, barraMaterialFromInstruction, barraMeasure, barraMeasuresFromInstruction,
} from "./visualBarra.js";
import { furnitureMeasurePair, interventionClauses, measureInMeters, namedVisualMeasures } from "./visualDeclaredMeasures.js";

const VISUAL_DIMENSIONS = {
  width_m: ["longitud", "ancho_total", "ancho", "width_m"],
  height_m: ["altura_libre", "altura", "alto", "height_m"],
  depth_m: ["espesor", "profundidad", "depth_m"],
};
const DIMENSIONS_BY_CLASS = {
  muro: { width_m: ["longitud"], height_m: ["altura_libre", "altura"], depth_m: ["espesor"] },
  vano: { width_m: ["ancho_hueco"], height_m: ["altura_hueco"], depth_m: ["espesor_muro"] },
  mueble: { width_m: ["ancho", "ancho_total"], height_m: ["altura_funcional", "altura_total", "altura_barra", "altura"], depth_m: ["profundidad"] },
  plano: { width_m: ["area_ancho"], height_m: ["altura_libre"], depth_m: ["area_largo"] },
};
const MEASURE_DIVISOR = { m: 1, cm: 100, mm: 1000 };
const OPERATIONS = ["construccion", "demolicion", "remodelacion", "reparacion"];
const positive = (value) => (typeof value === "number" || (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value.trim())))
  && Number.isFinite(Number(value)) && Number(value) > 0;
const clean = (value, max = 120) => typeof value === "string" ? value.trim().slice(0, max) : "";
const list = (value) => Array.isArray(value) ? value : [];

export const MUEBLE_MEASURE_KEYS = { width_m: "ancho", height_m: "alto", depth_m: "profundidad" };

export function requestedFurnitureTypology(instructions) {
  const types = new Set();
  for (const clause of interventionClauses(instructions)) {
    const match = /^(?:(?:por favor|quiero que|necesito que)\s+)?(?:construye|construyas|agrega|agregues|instala|instales)\s+(?:(?:un|una|el|la)\s+)?(barra|mueble)\s+(?:de|en)\s+tabla\s*roca\b/.exec(clause);
    if (!match) continue;
    if (/\b(?:y|o)\s+(?:(?:construye|agrega|instala|coloca)\s+)?(?:un|una|el|la)\s+(?:barra|mueble|muro|gabinete)\b/.test(clause.slice(match[0].length))) return "";
    types.add(match[1] === "barra" ? "barra" : "mueble_tablaroca");
  }
  return types.size === 1 ? [...types][0] : "";
}

export function visualObjectTextDetails(typology, instructions) {
  if (typology === "barra") return {
    measurements: barraMeasuresFromInstruction(instructions),
    material: barraMaterialFromInstruction(instructions),
    reachesCeiling: false,
  };
  if (typology !== "mueble_tablaroca") return { measurements: {}, material: "", reachesCeiling: false };

  const clauses = interventionClauses(instructions);
  const named = namedVisualMeasures(clauses);
  const measures = {
    width_m: named.get("ancho") ?? named.get("largo") ?? named.get("longitud"),
    height_m: named.get("alto") ?? named.get("altura"),
    depth_m: named.get("profundidad") ?? named.get("fondo"),
  };
  return {
    measurements: mergeSuggestedMeasures(measures, furnitureMeasurePair(clauses)),
    material: clauses.some((clause) => /\bmueble\s+(?:de|en)\s+tabla\s*roca\b/.test(clause)) ? "Tablaroca" : "",
    reachesCeiling: clauses.some((clause) => /\b(?:hasta\s+|to(?:ca|que|car)\s+(?:con\s+)?)(?:el\s+)?(?:techo|plafon)\b/.test(clause)
      && !/\b(?:no|sin|evita)\b/.test(clause)),
  };
}

export function getInterventionElement(elements, regions, selectedIndex) {
  if (selectedIndex < 0 && regions.length === 1) return getInterventionElement(elements, regions, 0);
  const region = regions[selectedIndex];
  if (!region) return null;
  if (region.elementId) return elements.find((element) => element.id === region.elementId) || null;
  if (region.localKey && !region.id) return null;
  const matches = elements.filter((element) => {
    const points = element.geometry?.points;
    return region.shape === element.geometry?.shape && region.points?.length > 0 && region.points.length === points?.length
      && region.points.every((point, index) => Math.abs(point.x - points[index].x) < 0.0001 && Math.abs(point.y - points[index].y) < 0.0001);
  });
  const indexed = matches.filter((element) => element.technical_meta?.region_index === selectedIndex);
  if (indexed.length === 1) return indexed[0];
  return matches.length === 1 ? matches[0] : null;
}

export function summarizeIntervention(element) {
  const meta = element?.technical_meta || {};
  const typology = clean(element?.typology_key);
  return {
    elementId: clean(element?.id),
    label: clean(element?.label),
    typology,
    ...(typology === "barra" ? { storage: clean(meta.almacenamiento) } : {}),
    kind: clean(meta.intervention_kind),
    operation: OPERATIONS.includes(meta.intervention_type) ? meta.intervention_type
      : meta.intervention_kind === "cerrar_vano" ? "construccion" : "",
    material: clean(meta.visual_material ?? element?.material),
    finish: clean(meta.acabado ?? element?.finish),
    frame: clean(meta.retirar_marco),
    jointTreatment: clean(meta.tratamiento_juntas),
    systemKey: clean(element?.system_key),
    systemId: clean(meta.system?.id),
    systemLabel: clean(element?.system_label),
    components: list(meta.components).map((item) => clean(item?.component_key)).filter(Boolean).slice(0, 20),
    measurements: list(element?.measurements).filter((item) => positive(item?.value) && MEASURE_DIVISOR[item?.unit])
      .slice(0, 40).map(({ key, value, unit, source, verified }) => ({
        key: clean(key, 60), value: Number(value), unit, source: clean(source, 20), verified: verified === true,
      })),
  };
}

export function visualMeasures(measurements, typology) {
  const registered = new Map(list(measurements).map((measure) => [measure.key, measure]));
  if (typology === "barra") {
    return Object.fromEntries(Object.keys(BARRA_MEASURE_KEYS).flatMap((key) => {
      const measure = barraMeasure(registered, key);
      return measure ? [[key, measureInMeters(measure)]] : [];
    }));
  }
  const dimensions = typology === "mueble_tablaroca"
    ? { width_m: ["ancho", "ancho_total"], height_m: ["alto", "altura_total"], depth_m: ["profundidad"] }
    : DIMENSIONS_BY_CLASS[geometryClassFor(typology)] || VISUAL_DIMENSIONS;
  return Object.fromEntries(Object.entries(dimensions).flatMap(([dimension, keys]) => {
    const measure = keys.map((key) => registered.get(key)).find((item) => positive(item?.value) && MEASURE_DIVISOR[item?.unit]);
    return measure ? [[dimension, Number(measure.value) / MEASURE_DIVISOR[measure.unit]]] : [];
  }));
}

export function defaultVisualDescription(work) {
  if (work?.kind !== "cerrar_vano") return "";
  return [
    work.material ? `Cerrar el hueco existente con ${work.material.toLowerCase()}.` : "Cerrar el hueco existente.",
    work.finish ? `Acabado previsto: ${work.finish}.` : "",
  ].filter(Boolean).join(" ");
}

export function mergeSuggestedMeasures(registered, suggestions) {
  return Object.fromEntries(Object.keys(VISUAL_DIMENSIONS).flatMap((key) => {
    const value = positive(registered?.[key]) ? registered[key] : suggestions?.[key];
    return positive(value) ? [[key, Number(value)]] : [];
  }));
}

export function regionsForVisualProposal(regions, selectedIndex, registeredElement) {
  const region = regions[selectedIndex < 0 && registeredElement ? 0 : selectedIndex];
  return region && region.type !== "conservar" ? [region] : regions;
}

export function interventionOperation(value) {
  return OPERATIONS.includes(value) ? value : "remodelacion";
}

export function registeredConstructionSystem(systems, recorded) {
  if (recorded?.systemId) {
    return systems.find((system) => system.systemId === recorded.systemId && system.key === recorded.systemKey) || null;
  }
  if (!recorded?.systemKey) return null;
  return systems.find((system) => system.key === recorded.systemKey) || null;
}

export function missingVisualInputs(codes, { hasRegion, description }) {
  const hints = [];
  if (!hasRegion && list(codes).includes("zona")) hints.push("Marca el área de la fotografía que quieres intervenir.");
  if (!clean(description) && list(codes).includes("objetivo")) hints.push("Indica qué quieres cambiar en el área marcada.");
  return hints;
}

export function hasVisualMeasureConflict(instructions, stored, typology) {
  const dimensionRun = /(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?(?:\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?)?/i;
  const match = instructions.match(dimensionRun);
  if (!match) return false;
  const groups = [[match[1], match[2]], [match[3], match[4]], [match[5], match[6]]].filter(([value]) => value);
  const lastUnit = groups.at(-1)[1]?.toLowerCase();
  if (!groups.every(([, unit]) => unit) && !lastUnit && !groups.every(([value]) => /[.,]/.test(value))) return false;
  return groups.some(([value, unit], index) => {
    const dimensions = typology === "barra" ? Object.keys(BARRA_MEASURE_KEYS) : Object.keys(VISUAL_DIMENSIONS);
    const registered = stored[dimensions[index]];
    return registered && Math.abs(registered - Number(value.replace(",", ".")) / MEASURE_DIVISOR[unit?.toLowerCase() || lastUnit || "m"]) > 0.00001;
  });
}

// Geometría funcional reutilizable — BID Construction Engine.
//
// No es un motor geométrico paralelo: describe la configuración que ya captura
// el configurador en las estructuras que ya existen (`technical_meta`,
// `dimensions`, `measurements[]`) y la clasifica para que VisualScene,
// BuildingElement y la futura compilación visual la interpreten igual.
//
// Reglas que este módulo hace cumplir:
// - La clase geométrica se declara por tipología. Nunca se deduce del nombre.
// - Un mueble y un muro no comparten reglas: cada clase lee sus propias medidas.
// - Un campo exclusivo de una clase (nicho vertical) no viaja en las demás.
// - La fotografía nunca recibe escala física verificada: las dimensiones son
//   declaradas y así se registran.

import { barraMeasure, resolveBarraStorage } from '../visualBarra.js';
import { measureInMeters } from '../visualDeclaredMeasures.js';

export const CONFIG_CONTRACT_VERSION = 'bid.config.v1';

const CLASS_BY_TYPOLOGY = {
  tocador: 'mueble',
  mueble_tablaroca: 'mueble',
  barra: 'mueble',
  muro_divisorio: 'muro',
  muro_exterior: 'muro',
  plafon: 'plano',
  piso: 'plano',
  puerta_vano: 'vano',
};

// Campo exclusivo por clase. Se descarta en las demás para que no contamine la
// configuración: un tocador no puede guardar un nicho vertical.
const CLASS_ONLY_KEYS = {
  nicho_vertical: ['muro'],
};

// Medidas funcionales por clase. Los nombres de ranura son distintos a
// propósito: un mueble no tiene "longitud de muro" ni un muro "altura de plano
// de trabajo".
const FUNCTIONAL_BY_CLASS = {
  mueble: {
    width_m: 'ancho',
    work_height_m: 'altura_funcional',
    depth_m: 'profundidad',
    composition_height_m: 'altura_total',
    counter_height_m: 'altura_barra',
  },
  muro: {
    length_m: 'longitud',
    height_m: 'altura_libre',
    secondary_height_m: 'altura',
    thickness_m: 'espesor',
  },
  plano: {
    width_m: 'area_ancho',
    length_m: 'area_largo',
    height_m: 'altura_libre',
    layer_thickness_m: 'espesor_capa',
  },
  vano: {
    opening_width_m: 'ancho_hueco',
    opening_height_m: 'altura_hueco',
    wall_thickness_m: 'espesor_muro',
  },
  generico: {
    primary_m: 'medida_principal',
  },
};

// Distribución y decisiones no dimensionales que sí pertenecen a la clase.
const DISTRIBUTION_BY_CLASS = {
  mueble: ['compartimentos', 'entrepanos', 'apoyo'],
  muro: ['vanos', 'ancho_vano', 'nicho_vertical', 'exposicion'],
  plano: ['luminarias', 'pendiente', 'bastidor'],
  vano: ['marco', 'apertura'],
  generico: ['descripcion_trabajo'],
};

const BARRA_FUNCTIONAL = { width_m: 'width_m', depth_m: 'depth_m', counter_height_m: 'height_m' };
const MUEBLE_FUNCTIONAL = { ...FUNCTIONAL_BY_CLASS.mueble, composition_height_m: 'alto' };
const MUEBLE_LEGACY_MEASURES = { ancho: 'ancho_total', alto: 'altura_total' };

export function geometryClassFor(typologyKey) {
  const key = String(typologyKey || '').trim();
  return CLASS_BY_TYPOLOGY[key] || 'generico';
}

// Quita del técnico los campos que no pertenecen a la clase.
export function filterClassOnlyKeys(technicalMeta = {}, className) {
  const source = technicalMeta && typeof technicalMeta === 'object' ? technicalMeta : {};
  const out = { ...source };
  Object.entries(CLASS_ONLY_KEYS).forEach(([key, classes]) => {
    if (!classes.includes(className)) delete out[key];
  });
  return out;
}

export function buildFunctionalGeometry({ typologyKey = '', measurements = [], technicalMeta = {} } = {}) {
  const className = geometryClassFor(typologyKey);
  const meta = filterClassOnlyKeys(technicalMeta, className);
  const byKey = new Map(
    (Array.isArray(measurements) ? measurements : []).map((m) => [String(m?.key || ''), m]),
  );

  const functional = {};
  const trace = [];
  const isBarra = typologyKey === 'barra';
  const isMueble = typologyKey === 'mueble_tablaroca';
  const functionalFields = isBarra ? BARRA_FUNCTIONAL : isMueble ? MUEBLE_FUNCTIONAL : FUNCTIONAL_BY_CLASS[className] || {};
  Object.entries(functionalFields).forEach(([slot, measureKey]) => {
    const measure = isBarra ? barraMeasure(byKey, measureKey) : isMueble
      ? [byKey.get(measureKey), byKey.get(MUEBLE_LEGACY_MEASURES[measureKey])]
        .find((entry) => entry?.unit && measureInMeters(entry) !== undefined)
      : byKey.get(measureKey);
    if (!measure) return;
    const value = isBarra || isMueble ? measureInMeters(measure) : Number(measure.value);
    if (!Number.isFinite(value)) return;
    functional[slot] = value;
    trace.push({
      slot,
      key: measure.key,
      value: Number(measure.value),
      unit: String(measure.unit || ''),
      source: String(measure.source || 'declarada'),
      verified: measure.verified === true,
    });
  });

  const distribution = {};
  (DISTRIBUTION_BY_CLASS[className] || []).forEach((key) => {
    if (meta[key] !== undefined && meta[key] !== null && meta[key] !== '') {
      distribution[key] = meta[key];
    }
  });
  if (typologyKey === 'barra') distribution.almacenamiento = resolveBarraStorage(meta.almacenamiento);

  const system = meta.system && typeof meta.system === 'object' ? meta.system : null;

  return {
    contract: CONFIG_CONTRACT_VERSION,
    typology_key: String(typologyKey || ''),
    geometry_class: className,
    use_scope: String(meta.uso_previsto || ''),
    functional,
    functional_trace: trace,
    distribution,
    finish: {
      cubierta: String(meta.cubierta_material || ''),
      acabado: String(meta.acabado || ''),
      aislamiento: String(meta.aislamiento || ''),
      exposicion: String(meta.exposicion || ''),
    },
    components: (Array.isArray(meta.components) ? meta.components : [])
      .filter((c) => c && c.component_key)
      .slice(0, 40)
      .map((c) => ({
        component_key: String(c.component_key || ''),
        required: typeof c.required === 'boolean' ? c.required : null,
        system_id: String(c.system_id || ''),
      })),
    system: system
      ? {
        id: String(system.id || ''),
        key: String(system.key || ''),
        label: String(system.label || ''),
        version: Number(system.version) || null,
      }
      : null,
    photo: {
      region_index: Number.isInteger(Number(meta.region_index)) ? Number(meta.region_index) : null,
      scale: 'sin_escala',
    },
    calibration: {
      scale_attributed: false,
      note: 'Dimensiones declaradas por el usuario. La fotografía no recibe escala física verificada.',
    },
    declared_measures: (Array.isArray(measurements) ? measurements : []).map((m) => ({
      key: String(m?.key || ''),
      value: Number(m?.value),
      unit: String(m?.unit || ''),
      source: String(m?.source || 'declarada'),
      verified: m?.verified === true,
    })),
  };
}

// Dimensiones generales del elemento, derivadas de la clase. Se usa para no
// pedir dos veces la misma medida ni dejar que el navegador decida la clase.
export function deriveDimensions(geometry) {
  const functional = geometry?.functional || {};
  if (!Object.keys(functional).length) return null;
  const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  const className = geometry?.geometry_class;

  if (geometry.typology_key === 'mueble_tablaroca') {
    return Object.fromEntries(Object.entries({
      width_m: functional.width_m,
      height_m: functional.composition_height_m ?? functional.work_height_m ?? functional.counter_height_m,
      depth_m: functional.depth_m,
    }).filter(([, value]) => Number.isFinite(value) && value > 0));
  }
  if (className === 'mueble') {
    return {
      width_m: num(functional.width_m),
      height_m: num(functional.work_height_m ?? functional.counter_height_m),
      depth_m: num(functional.depth_m),
      thickness_m: 0,
    };
  }
  if (className === 'muro') {
    return {
      width_m: num(functional.length_m),
      height_m: num(functional.height_m ?? functional.secondary_height_m),
      depth_m: 0,
      thickness_m: num(functional.thickness_m),
    };
  }
  if (className === 'plano') {
    return {
      width_m: num(functional.width_m),
      height_m: num(functional.height_m),
      depth_m: 0,
      thickness_m: num(functional.layer_thickness_m),
    };
  }
  if (className === 'vano') {
    return {
      width_m: num(functional.opening_width_m),
      height_m: num(functional.opening_height_m),
      depth_m: 0,
      thickness_m: num(functional.wall_thickness_m),
    };
  }
  return { width_m: num(functional.primary_m), height_m: 0, depth_m: 0, thickness_m: 0 };
}

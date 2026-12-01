// Configurador constructivo universal — esquema de campos.
//
// Datos, no interfaz: el mismo componente renderiza cualquier tipología. Los
// tipos son los cinco aprobados (medida, opción, número, texto, material) y
// cada campo declara identificación estable, obligatoriedad, unidad y las
// tipologías donde aplica.
//
// Las claves de tipología NO viven aquí: el selector las lee de
// ConstructionTypology. Aquí solo se declara qué campos tiene cada clave.
// Una tipología sin campos propios usa el conjunto genérico, nunca una pantalla
// en blanco.

export const FIELD_TYPES = {
  MEDIDA: "medida",
  OPCION: "opcion",
  NUMERO: "numero",
  TEXTO: "texto",
  MATERIAL: "material",
};

// Procedencia de una medida. El estado de verificación se guarda aparte y
// NUNCA se marca solo: toda medida capturada nace sin verificar.
export const MEASURE_SOURCES = [
  { key: "declarada", label: "Declarada" },
  { key: "calibrada", label: "Calibrada" },
  { key: "importada", label: "Importada" },
];

export const GENERIC_TYPOLOGY = "elemento_personalizado";

const USE_OPTIONS = [
  { value: "interior", label: "Interior" },
  { value: "exterior", label: "Exterior" },
  { value: "humedo", label: "Zona húmeda" },
];

export const CONFIGURATOR_FIELDS = [
  {
    key: "uso_previsto",
    label: "Uso previsto",
    type: FIELD_TYPES.OPCION,
    required: true,
    typologies: "*",
    options: USE_OPTIONS,
    help: "Dónde se instala el trabajo.",
  },

  // ── Tocador / buró ──────────────────────────────────────────────────────
  { key: "ancho", label: "Ancho total", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["tocador"], help: "Frente del mueble." },
  { key: "altura_funcional", label: "Altura funcional", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["tocador"], help: "Del piso al plano de trabajo." },
  { key: "profundidad", label: "Profundidad", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["tocador"] },
  { key: "altura_total", label: "Altura total de composición", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["tocador"], help: "Solo si lleva espejo o alacena encima." },
  { key: "compartimentos", label: "Compartimentos", type: FIELD_TYPES.NUMERO, unit: "pza", required: true, typologies: ["tocador"], help: "0 si no lleva divisiones." },
  { key: "cubierta_material", label: "Cubierta: material", type: FIELD_TYPES.MATERIAL, required: true, typologies: ["tocador"] },
  { key: "cubierta_espesor", label: "Cubierta: espesor", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["tocador"] },
  { key: "cubierta_vuelo", label: "Cubierta: vuelo", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["tocador"], help: "Cuánto sobresale del cuerpo." },
  {
    key: "apoyo",
    label: "Tipo de apoyo",
    type: FIELD_TYPES.OPCION,
    required: true,
    typologies: ["tocador"],
    options: [
      { value: "piso", label: "A piso" },
      { value: "pared", label: "Suspendido en muro" },
      { value: "combinado", label: "Combinado" },
    ],
  },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: true, typologies: ["tocador"] },

  // ── Mueble de tablaroca / Durock ────────────────────────────────────────
  { key: "ancho", label: "Ancho total", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["mueble_tablaroca"] },
  { key: "alto", label: "Alto", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["mueble_tablaroca"] },
  { key: "profundidad", label: "Profundidad", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["mueble_tablaroca"] },
  { key: "entrepanos", label: "Entrepaños", type: FIELD_TYPES.NUMERO, unit: "pza", required: false, typologies: ["mueble_tablaroca"], help: "Déjalo vacío si está por definir. Escribe 0 para un cuerpo sin divisiones." },
  { key: "espesor_panel", label: "Espesor del panel", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["mueble_tablaroca"] },
  {
    key: "fijacion",
    label: "Fijación",
    type: FIELD_TYPES.OPCION,
    required: true,
    typologies: ["mueble_tablaroca"],
    options: [
      { value: "muro", label: "A muro" },
      { value: "piso", label: "A piso" },
      { value: "combinada", label: "Muro y piso" },
    ],
  },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: ["mueble_tablaroca"] },

  // ── Muro divisorio ──────────────────────────────────────────────────────
  { key: "longitud", label: "Longitud", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["muro_divisorio"] },
  { key: "altura_libre", label: "Altura libre", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["muro_divisorio"], help: "Del piso al plafón." },
  { key: "espesor", label: "Espesor", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["muro_divisorio"] },
  { key: "altura_plafon", label: "Altura de plafón", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["muro_divisorio"] },
  { key: "vanos", label: "Vanos", type: FIELD_TYPES.NUMERO, unit: "pza", required: false, typologies: ["muro_divisorio"], help: "Puertas o huecos previstos." },
  { key: "ancho_vano", label: "Ancho de vano", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["muro_divisorio"] },
  {
    key: "nicho_vertical",
    label: "Nicho vertical",
    type: FIELD_TYPES.OPCION,
    required: false,
    typologies: ["muro_divisorio"],
    options: [
      { value: "no", label: "No lleva" },
      { value: "si", label: "Sí lleva" },
    ],
    help: "Solo aplica en muros y tabiques.",
  },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: ["muro_divisorio"] },

  // ── Muro exterior ───────────────────────────────────────────────────────
  { key: "longitud", label: "Longitud", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["muro_exterior"] },
  { key: "altura", label: "Altura", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["muro_exterior"] },
  { key: "espesor", label: "Espesor", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["muro_exterior"] },
  {
    key: "exposicion",
    label: "Exposición",
    type: FIELD_TYPES.OPCION,
    required: true,
    typologies: ["muro_exterior"],
    options: [
      { value: "sol", label: "Sol directo" },
      { value: "sombra", label: "Sombra" },
      { value: "lluvia", label: "Lluvia expuesta" },
      { value: "mixta", label: "Mixta" },
    ],
  },
  { key: "aislamiento", label: "Aislamiento previsto", type: FIELD_TYPES.TEXTO, required: false, typologies: ["muro_exterior"] },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: ["muro_exterior"] },

  // ── Plafón ──────────────────────────────────────────────────────────────
  { key: "area_ancho", label: "Ancho del área", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["plafon"] },
  { key: "area_largo", label: "Largo del área", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["plafon"] },
  { key: "altura_libre", label: "Altura libre", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["plafon"], help: "Del piso al plafón." },
  {
    key: "bastidor",
    label: "Tipo de bastidor",
    type: FIELD_TYPES.OPCION,
    required: true,
    typologies: ["plafon"],
    options: [
      { value: "perfiles", label: "Perfiles metálicos" },
      { value: "tensado", label: "Plafón tensado" },
      { value: "duela", label: "Duela" },
    ],
  },
  { key: "luminarias", label: "Luminarias", type: FIELD_TYPES.NUMERO, unit: "pza", required: false, typologies: ["plafon"] },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: ["plafon"] },

  // ── Piso ────────────────────────────────────────────────────────────────
  { key: "area_ancho", label: "Ancho del área", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["piso"] },
  { key: "area_largo", label: "Largo del área", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["piso"] },
  { key: "espesor_capa", label: "Espesor de la capa", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["piso"] },
  { key: "nivel", label: "Nivel de desplante", type: FIELD_TYPES.TEXTO, required: false, typologies: ["piso"] },
  {
    key: "pendiente",
    label: "Pendiente",
    type: FIELD_TYPES.OPCION,
    required: false,
    typologies: ["piso"],
    options: [
      { value: "sin", label: "Sin pendiente" },
      { value: "uno", label: "1 %" },
      { value: "dos", label: "2 %" },
    ],
  },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: ["piso"] },

  // ── Puerta / vano ───────────────────────────────────────────────────────
  { key: "ancho_hueco", label: "Ancho del hueco", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["puerta_vano"] },
  { key: "altura_hueco", label: "Altura del hueco", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["puerta_vano"] },
  { key: "espesor_muro", label: "Espesor del muro", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["puerta_vano"] },
  {
    key: "marco",
    label: "Tipo de marco",
    type: FIELD_TYPES.OPCION,
    required: false,
    typologies: ["puerta_vano"],
    options: [
      { value: "madera", label: "Madera" },
      { value: "metal", label: "Metal" },
      { value: "sin", label: "Sin marco" },
    ],
  },
  {
    key: "apertura",
    label: "Sentido de apertura",
    type: FIELD_TYPES.OPCION,
    required: false,
    typologies: ["puerta_vano"],
    options: [
      { value: "izquierda", label: "Abatible izquierda" },
      { value: "derecha", label: "Abatible derecha" },
      { value: "corrediza", label: "Corrediza" },
    ],
  },

  // ── Barra ───────────────────────────────────────────────────────────────
  { key: "longitud", label: "Largo", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["barra"] },
  { key: "profundidad", label: "Fondo", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["barra"], help: "Desde el frente hasta la parte posterior." },
  { key: "altura_barra", label: "Alto", type: FIELD_TYPES.MEDIDA, unit: "m", required: true, typologies: ["barra"], help: "Del piso a la cubierta." },
  {
    key: "almacenamiento",
    label: "Almacenamiento",
    type: FIELD_TYPES.OPCION,
    required: false,
    typologies: ["barra"],
    placeholder: "Abierto si no indicas otro tipo",
    options: [
      { value: "abierto", label: "Abierto" },
      { value: "puertas", label: "Con puertas" },
      { value: "cajones", label: "Con cajones" },
    ],
  },
  { key: "vuelo", label: "Vuelo", type: FIELD_TYPES.MEDIDA, unit: "m", required: false, typologies: ["barra"] },
  {
    key: "soporte",
    label: "Tipo de soporte",
    type: FIELD_TYPES.OPCION,
    required: true,
    typologies: ["barra"],
    options: [
      { value: "muro", label: "A muro" },
      { value: "piso", label: "A piso" },
      { value: "estructura", label: "A estructura" },
    ],
  },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: ["barra"] },

  // ── Genérico: elemento personalizado y tipologías sin campos propios ────
  { key: "descripcion_trabajo", label: "Qué se va a construir", type: FIELD_TYPES.TEXTO, required: true, typologies: [GENERIC_TYPOLOGY] },
  {
    key: "medida_principal",
    label: "Medida principal",
    type: FIELD_TYPES.MEDIDA,
    units: ["m", "m2", "m3", "ml", "pza"],
    required: false,
    typologies: [GENERIC_TYPOLOGY],
    help: "Elige la unidad que corresponda.",
  },
  { key: "acabado", label: "Acabado", type: FIELD_TYPES.MATERIAL, required: false, typologies: [GENERIC_TYPOLOGY] },
];

// Campos que aplican a una tipología. Sin tipología no hay campos; una
// tipología sin campos propios usa el conjunto genérico.
export function fieldsForTypology(typologyKey) {
  const key = String(typologyKey || "").trim();
  if (!key) return { fields: [], generic: false };

  const hasOwn = CONFIGURATOR_FIELDS.some(
    (field) => Array.isArray(field.typologies) && field.typologies.includes(key),
  );
  const base = hasOwn ? key : GENERIC_TYPOLOGY;

  return {
    fields: CONFIGURATOR_FIELDS.filter((field) => (
      field.typologies === "*"
      || (Array.isArray(field.typologies) && field.typologies.includes(base))
    )),
    generic: !hasOwn,
  };
}

export function fieldsForIntervention(typologyKey, kind) {
  const base = fieldsForTypology(typologyKey);
  if (typologyKey !== "muro_divisorio" || kind !== "cerrar_vano") return base;
  const labels = { longitud: "Ancho del hueco", altura_libre: "Altura del hueco", espesor: "Espesor previsto" };
  const dimensions = base.fields.filter((field) => Object.hasOwn(labels, field.key))
    .map((field) => ({ ...field, label: labels[field.key], required: false, help: "" }));
  return {
    generic: false,
    fields: [
      ...dimensions,
      { key: "visual_material", label: "Material del cierre", type: FIELD_TYPES.OPCION, options: [
        { value: "Tablaroca", label: "Tablaroca" },
        { value: "Panel cementicio", label: "Panel cementicio" },
        { value: "Mampostería", label: "Mampostería" },
      ] },
      { key: "retirar_marco", label: "Puerta y marco", type: FIELD_TYPES.OPCION, options: [
        { value: "retirar", label: "Requiere retiro" },
        { value: "retirado", label: "El hueco ya está libre" },
      ] },
      { key: "tratamiento_juntas", label: "Tratamiento de juntas", type: FIELD_TYPES.TEXTO },
      { key: "acabado", label: "Acabado previsto", type: FIELD_TYPES.TEXTO, help: "Ej. pintura negra mate." },
    ],
  };
}

export function emptyValue(field) {
  if (field.type === FIELD_TYPES.MEDIDA) {
    return {
      value: "",
      unit: field.units ? field.units[0] : (field.unit || "m"),
      source: "declarada",
      verified: false,
    };
  }
  return "";
}

export function emptyValues(fields) {
  return (fields || []).reduce((acc, field) => ({ ...acc, [field.key]: emptyValue(field) }), {});
}

// Al cambiar de tipología se conservan solo los campos que siguen aplicando.
export function pruneValues(fields, values) {
  const allowed = new Set((fields || []).map((field) => field.key));
  return Object.keys(values || {}).reduce((acc, key) => (
    allowed.has(key) ? { ...acc, [key]: values[key] } : acc
  ), {});
}

export function isFilled(field, value) {
  if (field.type === FIELD_TYPES.MEDIDA) {
    const raw = value?.value;
    return raw !== "" && raw !== null && raw !== undefined && Number.isFinite(Number(raw));
  }
  if (field.type === FIELD_TYPES.NUMERO) {
    const raw = value;
    return raw !== "" && raw !== null && raw !== undefined && Number.isFinite(Number(raw));
  }
  return String(value ?? "").trim() !== "";
}

export function missingRequired(fields, values) {
  return (fields || []).filter((field) => field.required && !isFilled(field, values?.[field.key]));
}

// Tipo de elemento constructivo sugerido por tipología. Es una sugerencia
// editable, no una restricción: el tipo de elemento sigue siendo una decisión
// del usuario y se guarda aparte de la tipología.
export const ELEMENT_TYPE_BY_TYPOLOGY = {
  tocador: "otro",
  mueble_tablaroca: "otro",
  barra: "otro",
  muro_divisorio: "muro",
  muro_exterior: "muro",
  plafon: "otro",
  piso: "piso",
  puerta_vano: "puerta",
  panel_cementicio: "panel_cementicio",
  elemento_personalizado: "otro",
};

// Valores del esquema a partir de un elemento guardado: recupera medidas y
// técnico sin perder unidad, procedencia ni verificación.
export function valuesFromElement(element, fields) {
  const list = Array.isArray(fields) ? fields : [];
  const values = emptyValues(list);
  const measures = Array.isArray(element?.measurements) ? element.measurements : [];
  const meta = element?.technical_meta && typeof element.technical_meta === "object"
    ? element.technical_meta
    : {};

  list.forEach((field) => {
    if (field.type === FIELD_TYPES.MEDIDA) {
      const measure = measures.find((item) => item?.key === field.key);
      if (measure) {
        values[field.key] = {
          value: measure.value ?? "",
          unit: measure.unit || emptyValue(field).unit,
          source: measure.source || "declarada",
          verified: measure.verified === true,
        };
      }
      return;
    }
    if (meta[field.key] !== undefined && meta[field.key] !== null) {
      values[field.key] = meta[field.key];
    }
  });

  return values;
}

// Medidas para `BuildingElement.measurements[]`. Una medida capturada aquí
// siempre nace sin verificar.
export function measurementsFromValues(fields, values) {
  return (fields || [])
    .filter((field) => field.type === FIELD_TYPES.MEDIDA && isFilled(field, values?.[field.key]))
    .map((field) => {
      const item = values[field.key];
      return {
        key: field.key,
        value: Number(item.value),
        unit: item.unit,
        source: item.source || "declarada",
        verified: item.verified === true,
      };
    });
}

// Decisiones no dimensionales para `technical_meta`.
export function technicalMetaFromValues(fields, values) {
  return (fields || [])
    .filter((field) => field.type !== FIELD_TYPES.MEDIDA)
    .reduce((acc, field) => (
      isFilled(field, values?.[field.key]) ? { ...acc, [field.key]: values[field.key] } : acc
    ), {});
}

// Coherencia interna: avisa, no bloquea. No hay mínimos ni máximos normativos
// sin una fuente técnica vigente.
export function coherenceWarnings(fields, values) {
  const has = (key) => (fields || []).some((field) => field.key === key);
  const num = (key) => {
    const raw = values?.[key];
    if (!raw) return null;
    const value = typeof raw === "object" ? raw.value : raw;
    if (value === "" || value === null || value === undefined) return null;
    return Number.isFinite(Number(value)) ? Number(value) : null;
  };

  const warnings = [];
  const functional = num("altura_funcional");
  const total = num("altura_total");
  if (has("altura_funcional") && functional !== null && total !== null && functional > total) {
    warnings.push("La altura funcional es mayor que la altura total de composición.");
  }
  ["ancho", "profundidad", "altura_libre", "longitud"].forEach((key) => {
    if (has(key) && num(key) === 0) warnings.push(`La medida ${key.replace(/_/g, " ")} es 0.`);
  });
  return warnings;
}

// Resumen legible de las medidas capturadas: valor, unidad y procedencia
// siempre separados.
export function measureSummary(fields, values) {
  return (fields || [])
    .filter((field) => field.type === FIELD_TYPES.MEDIDA && isFilled(field, values?.[field.key]))
    .map((field) => {
      const item = values[field.key];
      return `${field.label}: ${item.value} ${item.unit} · ${item.source}`;
    });
}

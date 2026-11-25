// BID P5 — proyección visual de la configuración constructiva.
// Solo datos de BuildingElement ya persistidos, sin inferir escala, normativa ni geometría 3D.
// Esta proyección se incorpora a geometry.elements, que ya participa en la huella del RenderPlan.
import { buildFunctionalGeometry } from "../sceneEngine/functionalGeometry.js";

const CLASS_LABELS = {
  mueble: "mueble funcional",
  muro: "muro",
  plano: "superficie",
  vano: "vano",
  generico: "elemento constructivo",
};
const TYPOLOGY_LABELS = {
  tocador: "tocador o buró",
  mueble_tablaroca: "mueble de sistema ligero",
  barra: "barra",
  muro_divisorio: "muro divisorio",
  muro_exterior: "muro exterior",
  plafon: "plafón",
  piso: "piso",
  puerta_vano: "puerta o vano",
};
const MEASURE_LABELS = {
  ancho: "ancho", altura_funcional: "altura funcional de trabajo",
  profundidad: "profundidad", alto: "alto", altura_total: "altura total de composición",
  longitud: "longitud", altura_libre: "altura libre", altura: "altura",
  altura_barra: "altura de barra",
  espesor: "espesor", area_ancho: "ancho de superficie",
  area_largo: "largo de superficie", ancho_hueco: "ancho del vano",
  altura_hueco: "alto del vano", espesor_muro: "espesor de muro",
  medida_principal: "medida principal",
};
const DISTRIBUTION_LABELS = {
  compartimentos: "compartimentos", entrepanos: "entrepaños",
  apoyo: "tipo de apoyo", vanos: "vanos", ancho_vano: "ancho de vano",
  nicho_vertical: "nicho vertical", luminarias: "luminarias",
  pendiente: "pendiente", bastidor: "bastidor",
  marco: "marco", apertura: "apertura", almacenamiento: "almacenamiento",
};
const safeText = (value, limit = 100) => String(value ?? "").replace(/[\r\n<>]/g, " ").trim().slice(0, limit);

export function projectElementConfiguration(element = {}) {
  const meta = element?.technical_meta && typeof element.technical_meta === "object"
    ? element.technical_meta : {};
  const typologyKey = safeText(element?.typology_key, 60);
  if (!typologyKey) return null; // Elemento heredado: no alterar su representación.
  const hasStoredHeight = meta.functional_geometry?.functional_trace?.some((measure) => measure.key === "alto");
  const needsHeightRepair = typologyKey === "mueble_tablaroca" && !hasStoredHeight
    && element.measurements?.some((measure) => measure.key === "alto");
  const config = meta.functional_geometry?.contract === "bid.config.v1" && !needsHeightRepair && typologyKey !== "barra"
    ? meta.functional_geometry
    : buildFunctionalGeometry({
      typologyKey,
      measurements: element?.measurements || [],
      technicalMeta: meta,
    });
  const geometryClass = safeText(config.geometry_class, 30);
  const trace = (Array.isArray(config.functional_trace) ? config.functional_trace : [])
    .filter((m) => m && Number.isFinite(Number(m.value)) && safeText(m.unit, 12))
    .slice(0, 24)
    .map((m) => ({
      key: safeText(m.key, 60),
      slot: safeText(m.slot, 60),
      value: Number(m.value),
      unit: safeText(m.unit, 12),
      source: safeText(m.source, 30),
      verified: m.verified === true,
    }));
  const distribution = {};
  for (const [key, value] of Object.entries(config.distribution || {}).slice(0, 16)) {
    if (!(key in DISTRIBUTION_LABELS)) continue;
    if (typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
      distribution[key] = typeof value === "string" ? safeText(value, 100) : value;
    }
  }
  const components = (Array.isArray(config.components) ? config.components : [])
    .filter((item) => item?.component_key)
    .slice(0, 30)
    .map((item) => safeText(item.component_key, 60));
  const finish = {};
  for (const [key, value] of Object.entries(config.finish || {}).slice(0, 12)) {
    if (value && ["cubierta", "acabado", "aislamiento", "exposicion"].includes(key)) {
      finish[key] = safeText(value, 100);
    }
  }
  return {
    typology_key: typologyKey,
    geometry_class: geometryClass,
    measures: trace,
    distribution,
    components,
    finish,
    use_scope: safeText(config.use_scope, 30),
    system_key: safeText(element?.system_key || config.system?.key, 60),
    system_version: Number(config.system?.version) || null,
    photo_scale_verified: false,
  };
}

export function describeElementConfiguration(config) {
  if (!config) return "";
  const kind = TYPOLOGY_LABELS[config.typology_key]
    || CLASS_LABELS[config.geometry_class] || "elemento constructivo";
  const measures = (config.measures || []).map((m) =>
    `${MEASURE_LABELS[m.key] || safeText(m.key, 60)}: ${m.value} ${m.unit} (${m.verified ? "verificada" : "sin verificar"}, fuente: ${m.source || "no indicada"})`
  );
  const distribution = Object.entries(config.distribution || {})
    .map(([k, v]) => `${DISTRIBUTION_LABELS[k] || k}: ${String(v)}`);
  const details = [
    `Tipología: ${kind}; clase geométrica: ${config.geometry_class || "no declarada"}.`,
    measures.length ? `Dimensiones declaradas: ${measures.join("; ")}.` : "",
    distribution.length ? `Distribución funcional: ${distribution.join("; ")}.` : "",
    config.components?.length ? `Componentes seleccionados: ${config.components.join(", ")}.` : "",
    Object.keys(config.finish || {}).length
      ? `Acabados declarados: ${Object.entries(config.finish).map(([k, v]) => `${k}: ${v}`).join("; ")}.` : "",
    "Las dimensiones son declaraciones del diseño; no se ha calibrado la escala de la fotografía.",
  ];
  if (config.geometry_class === "mueble") {
    details.push("Representar mobiliario funcional con cubierta, apoyos y compartimentos solo cuando estén declarados. No reinterpretarlo como muro ni nicho vertical.");
  }
  return details.filter(Boolean).join(" ");
}

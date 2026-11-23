// Catálogo visual de elementos constructivos (Fase 1 del BID Construction
// Engine). Los tipos viven aquí y en la entidad BuildingElement: cualquier
// cambio debe hacerse en ambos para no romper el contrato.

export const ELEMENT_TYPES = [
  { key: "muro", label: "Muro", color: "#2563EB" },
  { key: "perfil_metalico", label: "Perfil metálico", color: "#64748B" },
  { key: "panel_yeso", label: "Panel de yeso", color: "#94A3B8" },
  { key: "panel_cementicio", label: "Panel cementicio", color: "#8B7BB8" },
  { key: "columna", label: "Columna", color: "#0EA5E9" },
  { key: "viga", label: "Viga", color: "#0891B2" },
  { key: "cubierta", label: "Cubierta", color: "#7C3AED" },
  { key: "piso", label: "Piso", color: "#B45309" },
  { key: "recubrimiento", label: "Recubrimiento", color: "#7048E8" },
  { key: "puerta", label: "Puerta", color: "#2E9E5B" },
  { key: "ventana", label: "Ventana", color: "#0F766E" },
  { key: "demolicion", label: "A demoler", color: "#E03131" },
  { key: "otro", label: "Otro", color: "#6B7280" },
];

export const ELEMENT_LABEL = ELEMENT_TYPES.reduce((acc, t) => ({ ...acc, [t.key]: t.label }), {});
export const ELEMENT_COLOR = ELEMENT_TYPES.reduce((acc, t) => ({ ...acc, [t.key]: t.color }), {});

export const MEASUREMENT_SOURCES = [
  { key: "sin_escala", label: "Sin escala" },
  { key: "declarada", label: "Medida declarada" },
  { key: "calibrada", label: "Medida calibrada" },
];

export const MEASUREMENT_SOURCE_LABEL = MEASUREMENT_SOURCES.reduce(
  (acc, s) => ({ ...acc, [s.key]: s.label }),
  {},
);

export const ELEMENT_STATUS_LABEL = {
  propuesto: "Propuesto",
  aprobado: "Aprobado",
  ejecutado: "Ejecutado",
  archivado: "Archivado",
};

// Rango de visibilidad en la secuencia: "1 → 3" significa que se ve desde la
// etapa 1 y deja de verse al llegar a la 3. "1 → final" permanece hasta el final.
export function stageRangeLabel(element) {
  const appears = Number(element?.appears_stage) || 1;
  const closes = Number(element?.closes_stage) || 0;
  return `${appears} → ${closes > 0 ? closes : "final"}`;
}

export function formatDimensions(dimensions = {}) {
  const parts = [];
  if (dimensions?.width_m) parts.push(`${dimensions.width_m} m`);
  if (dimensions?.height_m) parts.push(`${dimensions.height_m} m`);
  if (dimensions?.depth_m) parts.push(`prof. ${dimensions.depth_m} m`);
  return parts.join(" × ");
}

export function formatArea(geometry = {}) {
  if (geometry?.area_m2) return `${geometry.area_m2} m²`;
  if (geometry?.area_norm) return `${(geometry.area_norm * 100).toFixed(1)}% de la foto`;
  return "";
}
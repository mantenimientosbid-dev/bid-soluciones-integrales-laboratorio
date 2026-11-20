// Prompt del motor visual de BID Visual Studio AI.
// Recibe la fotografía original + máscara (blanco = intervenir, negro = conservar)
// y construye la instrucción que se envía al proveedor de edición de imágenes.

const TYPE_BASE = {
  construccion: "Agrega el elemento constructivo solicitado dentro del área blanca de la máscara, integrándolo a la arquitectura existente con perspectiva, sombras y materiales coherentes con la fotografía.",
  demolicion: "Elimina el elemento o estructura indicada dentro del área blanca de la máscara y reconstruye de forma natural el fondo que queda visible (muro, piso, cielo, vegetación), sin inventar objetos nuevos.",
  remodelacion: "Sustituye el acabado o material de la superficie marcada en el área blanca de la máscara por el material y color solicitados, conservando juntas, texturas, luces y sombras realistas.",
  reparacion: "Muestra el área marcada en la máscara como reparada y en buen estado (sin daño visible), de forma orientativa y fotorrealista, sin modificar el resto de la escena.",
};

const TYPE_LABEL = {
  construccion: "construcción o ampliación",
  demolicion: "demolición o eliminación visual",
  remodelacion: "remodelación y cambio de acabados",
  reparacion: "reparación y mantenimiento",
};

function fmtMaterials(materials = []) {
  return materials
    .filter((m) => m && (m.name || m.color_hex))
    .map((m) => `- ${m.name || "Material"}${m.color_hex ? ` (color ${m.color_hex})` : ""}${m.finish ? `, acabado ${m.finish}` : ""}`)
    .join("\n");
}

function fmtMeasurements(measurements = {}) {
  const parts = [];
  if (measurements.width_m) parts.push(`ancho ${measurements.width_m} m`);
  if (measurements.height_m) parts.push(`alto ${measurements.height_m} m`);
  if (measurements.depth_m) parts.push(`profundidad ${measurements.depth_m} m`);
  return parts.length ? parts.join(", ") : "";
}

export function buildVisualPrompt({ intervention_type, instructions, materials, preserve, measurements, zone }) {
  const type = TYPE_BASE[intervention_type] ? intervention_type : "remodelacion";
  const blocks = [];

  blocks.push(
    "Tarea de edición fotográfica arquitectónica fotorrealista sobre una fotografía real de un inmueble.",
    "Se adjuntan dos imágenes: (1) la fotografía original y (2) una máscara en blanco y negro donde BLANCO indica exactamente la zona que debe intervenirse y NEGRO la zona que debe permanecer idéntica.",
    TYPE_BASE[type]
  );

  blocks.push(
    "Reglas obligatorias:\n" +
    "- Conserva sin cambios todo lo que está en negro: objetos, muebles, personas, vegetación, cielo, texturas y estructuras no seleccionadas.\n" +
    "- Mantén la perspectiva, el encuadre, el punto de vista, la iluminación y las proporciones de la fotografía original.\n" +
    "- No agregues texto, marcas de agua, personas ni elementos que no se hayan solicitado.\n" +
    "- El resultado debe parecer una fotografía real del mismo lugar después de la intervención, no una ilustración ni un plano."
  );

  if (zone) blocks.push(`Zona del inmueble: ${zone}.`);
  blocks.push(`Tipo de intervención: ${TYPE_LABEL[type]}.`);
  if (instructions) blocks.push(`Instrucción del usuario: ${instructions}`);

  const mats = fmtMaterials(materials);
  if (mats) blocks.push(`Materiales y acabados solicitados:\n${mats}`);

  const meas = fmtMeasurements(measurements);
  if (meas) blocks.push(`Medidas declaradas por el usuario (referencia aproximada, no escala calibrada): ${meas}.`);

  const keep = (preserve || []).filter(Boolean);
  if (keep.length) blocks.push(`Elementos que deben conservarse intactos: ${keep.join(", ")}.`);

  blocks.push(
    "Si la instrucción es ambigua, elige la interpretación más conservadora: intervenir solo el área blanca y mantener el resto de la imagen intacto."
  );

  return blocks.join("\n\n");
}

export function variantLabelFor(index) {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  return `Propuesta ${letters[index % 26] || index + 1}`;
}
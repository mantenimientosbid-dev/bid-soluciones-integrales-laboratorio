// Prompt de una etapa constructiva de BID Visual Studio AI.
// Cada etapa recibe la misma foto, la misma máscara y una instrucción propia;
// a partir de la segunda, la imagen base es la etapa anterior ya generada, para
// que el avance sea coherente dentro de la misma secuencia.

const OPERATION_BASE = {
  construct:
    "Construye dentro del área blanca de la máscara el avance descrito para esta etapa, integrándolo a la arquitectura existente con perspectiva, sombras y materiales coherentes con la fotografía.",
  finish:
    "Aplica dentro del área blanca de la máscara el acabado descrito para esta etapa, conservando juntas, texturas, luces y sombras realistas.",
  repair:
    "Muestra el área blanca de la máscara reparada y en buen estado, de forma orientativa y fotorrealista, sin modificar el resto de la escena.",
};

function fmtMaterials(materials = []) {
  return (materials || [])
    .filter((m) => m && (m.name || m.color_hex))
    .map((m) => `- ${m.name || "Material"}${m.color_hex ? ` (color ${m.color_hex})` : ""}${m.finish ? `, acabado ${m.finish}` : ""}`)
    .join("\n");
}

function fmtMeasurements(measurements = {}) {
  const parts = [];
  if (measurements?.width_m) parts.push(`ancho ${measurements.width_m} m`);
  if (measurements?.height_m) parts.push(`alto ${measurements.height_m} m`);
  if (measurements?.depth_m) parts.push(`profundidad ${measurements.depth_m} m`);
  return parts.length ? parts.join(", ") : "";
}

export function buildStagePrompt({
  system_label,
  stage_name,
  stage_description,
  stage_order,
  total_stages,
  operation = "construct",
  instructions,
  materials = [],
  preserve = [],
  measurements = {},
  zone,
  prompt_hint,
}) {
  const op = OPERATION_BASE[operation] ? operation : "construct";
  const total = Math.max(1, Number(total_stages) || 1);
  const order = Math.max(1, Number(stage_order) || 1);
  const isFinal = order >= total;
  const blocks = [];

  blocks.push(
    "Tarea de edición fotográfica arquitectónica fotorrealista sobre una fotografía real de un inmueble.",
    "Se adjuntan dos imágenes: (1) la imagen base, que es la fotografía original o la etapa anterior ya construida, y (2) una máscara en blanco y negro donde BLANCO indica exactamente la zona que debe avanzar y NEGRO la zona que debe permanecer idéntica.",
  );

  blocks.push(`SECUENCIA CONSTRUCTIVA: ${system_label || "Intervención"}.`);
  blocks.push(`ETAPA ${order} DE ${total}: ${stage_name}.`);
  if (stage_description) blocks.push(`Qué debe mostrar esta etapa: ${stage_description}`);
  if (prompt_hint) blocks.push(`Técnica y materiales de la etapa: ${prompt_hint}`);
  blocks.push(OPERATION_BASE[op]);

  blocks.push(
    "Reglas obligatorias:\n" +
      "- Conserva sin cambios todo lo que está en negro: objetos, muebles, personas, vegetación, cielo, texturas y estructuras no seleccionadas.\n" +
      "- Mantén exactamente el mismo encuadre, punto de vista, iluminación y proporciones de la imagen base.\n" +
      "- No adelantes etapas posteriores: muestra únicamente el avance de esta etapa.\n" +
      "- No agregues personas, texto, marcas de agua ni herramientas que no se hayan solicitado.\n" +
      "- El resultado debe parecer una fotografía real del mismo lugar durante la obra, no una ilustración ni un plano.",
  );

  blocks.push(
    isFinal
      ? "Esta es la etapa final: el elemento debe verse terminado, limpio y con el acabado solicitado."
      : "Esta etapa es intermedia: el elemento NO debe verse terminado; debe mostrar el avance descrito y lo que todavía falta por hacer.",
  );

  if (zone) blocks.push(`Zona del inmueble: ${zone}.`);
  if (instructions) blocks.push(`Instrucción del usuario: ${instructions}`);

  const mats = fmtMaterials(materials);
  if (mats) blocks.push(`Materiales y acabados solicitados:\n${mats}`);

  const meas = fmtMeasurements(measurements);
  if (meas) blocks.push(`Medidas declaradas por el usuario (referencia aproximada, no escala calibrada): ${meas}.`);

  const keep = (preserve || []).filter(Boolean);
  if (keep.length) blocks.push(`Elementos que deben conservarse intactos: ${keep.join(", ")}.`);

  blocks.push(
    "Si la instrucción es ambigua, elige la interpretación más conservadora: intervenir solo el área blanca y mantener el resto de la imagen intacto.",
  );

  return blocks.join("\n\n");
}
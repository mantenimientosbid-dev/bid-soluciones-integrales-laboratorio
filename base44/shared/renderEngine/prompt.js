// BID Render Engine — prompt derivado del RenderPlan.
//
// El texto se genera desde los datos del plan, nunca desde instrucciones libres
// sueltas. Cada sección tiene una única fuente y no puede contradecir a otra:
// lo que está oculto o retirado se describe como ausente, aunque siga instalado.
//
// No se inventan geometrías, cantidades ni dimensiones: si el plan no las tiene,
// la sección lo dice y no rellena el hueco.

const OPERATION_GOALS = {
  remove: "Retirar de la imagen lo marcado y reconstruir el fondo de forma coherente.",
  finish: "Aplicar los acabados indicados sobre lo ya construido, conservando el resto de la fotografía.",
  construct: "Mostrar la construcción descrita dentro de la zona marcada, integrada en la fotografía.",
  repair: "Reparar visualmente lo indicado sin alterar el resto de la escena.",
};

function listText(items, fallback) {
  const names = (items || []).map((item) => item.label || item.name || "").filter(Boolean);
  if (!names.length) return fallback;
  return names.join(", ");
}

function materialText(materials) {
  const rows = (materials || [])
    .map((m) => [m.name, m.finish, m.color_hex].filter(Boolean).join(" · "))
    .filter(Boolean);
  return rows.length ? rows.join("; ") : "sin materiales declarados";
}

function measurementText(measurements = {}) {
  const bits = [];
  if (Number(measurements.width_m)) bits.push(`ancho ${measurements.width_m} m`);
  if (Number(measurements.height_m)) bits.push(`alto ${measurements.height_m} m`);
  if (Number(measurements.depth_m)) bits.push(`profundidad ${measurements.depth_m} m`);
  return bits.length ? bits.join(", ") : "sin medidas declaradas";
}

export function buildRenderPrompt(plan = {}) {
  const constraints = plan.visual_constraints || {};
  const zone = constraints.zone || "la zona marcada";
  const total = Number(constraints.total_stages) || 0;
  const order = Number(plan.stage_order) || 0;

  const visible = plan.visible_elements || [];
  const concealed = plan.concealed_elements || [];
  const removed = plan.removed_elements || [];
  const installed = plan.physically_installed_elements || [];

  const sections = {
    s1_escena: [
      `Fotografía real de ${zone}.`,
      constraints.project_title ? `Proyecto: ${constraints.project_title}.` : "",
      constraints.instructions ? `Intención declarada por el usuario: ${constraints.instructions}.` : "",
    ].filter(Boolean).join(" "),

    s2_objetivo: [
      OPERATION_GOALS[plan.operation] || OPERATION_GOALS.construct,
      plan.stage_name ? `Etapa: ${plan.stage_name}${order ? ` (${order}${total ? ` de ${total}` : ""})` : ""}.` : "",
    ].filter(Boolean).join(" "),

    s3_aparecen: visible.length
      ? `Deben verse: ${listText(visible, "")}.`
      : "No hay elementos constructivos visibles en esta etapa: la zona se mantiene tal como está.",

    s4_no_aparecen: [
      concealed.length ? `Ya instalados pero ocultos en esta etapa (no dibujarlos): ${listText(concealed, "")}.` : "",
      removed.length ? `Retirados en esta etapa (no deben aparecer): ${listText(removed, "")}.` : "",
      installed.length && !visible.length ? `Instalados fuera de la vista en esta etapa: ${listText(installed, "")}.` : "",
    ].filter(Boolean).join(" ") || "Sin elementos excluidos declarados.",

    s5_materiales: `Materiales: ${materialText(plan.material_configuration)}. Medidas declaradas: ${measurementText(constraints.measurements)}.`,

    s6_etapa: [
      plan.stage_name ? `Se representa únicamente el estado de la etapa "${plan.stage_name}".` : "",
      "No adelantes acabados ni elementos de etapas posteriores.",
      "No muestres etapas anteriores como si no existieran: lo ya instalado permanece.",
    ].filter(Boolean).join(" "),

    s7_conservacion: [
      "Conserva intacto todo lo que queda fuera de la zona marcada: misma perspectiva, mismo encuadre, misma iluminación y mismos objetos.",
      (plan.protected_regions || []).length
        ? `Regiones protegidas que no deben cambiar: ${plan.protected_regions.map((r) => r.label || "región").join(", ")}.`
        : "",
      (constraints.preserve_items || []).length ? `Elementos a conservar: ${constraints.preserve_items.join(", ")}.` : "",
      "No muevas el punto de vista de la cámara ni cambies el tamaño de la escena.",
    ].filter(Boolean).join(" "),

    s8_perspectiva: [
      constraints.camera_note || "Mantén la perspectiva y la composición originales de la fotografía.",
      "Resultado fotorrealista, coherente con la luz y las sombras existentes.",
    ].filter(Boolean).join(" "),

    s9_proveedor: [
      plan.provider_id ? `Motor: ${plan.provider_id}${plan.model_id ? ` · ${plan.model_id}` : ""}.` : "",
      plan.binary_mask_reference
        ? "Se adjunta máscara binaria de la zona autorizada; solo esa zona puede cambiar."
        : "Sin máscara binaria: la zona autorizada se describe en el texto y el proveedor no garantiza límites geométricos.",
    ].filter(Boolean).join(" "),
  };

  const text = [
    sections.s1_escena,
    sections.s2_objetivo,
    `Elementos que aparecen: ${sections.s3_aparecen}`,
    `Elementos que no aparecen: ${sections.s4_no_aparecen}`,
    sections.s5_materiales,
    sections.s6_etapa,
    sections.s7_conservacion,
    sections.s8_perspectiva,
    sections.s9_proveedor,
  ].filter(Boolean).join("\n\n");

  return { sections, text };
}
// BID Render Engine — prompt derivado del RenderPlan.
//
// El texto se genera desde los datos del plan, nunca desde instrucciones libres
// sueltas. Cada sección tiene una única fuente y no puede contradecir a otra:
// lo que está oculto o retirado se describe como ausente, aunque siga instalado.
//
// No se inventan geometrías, cantidades ni dimensiones: si el plan no las tiene,
// la sección lo dice y no rellena el hueco.

import { describeContour } from "../visualStudioPrompt.js";
import { describeBarraStorage, formatBarraMeasures, resolveBarraStorage } from "../visualBarra.js";

const OPERATION_GOALS = {
  remove: "Retirar de la imagen lo marcado y reconstruir el fondo de forma coherente.",
  finish: "Aplicar los acabados indicados sobre lo ya construido, conservando el resto de la fotografía.",
  construct: "Mostrar la construcción descrita dentro de la zona marcada, integrada en la fotografía.",
  repair: "Reparar visualmente lo indicado sin alterar el resto de la escena.",
};

const FURNITURE_STAGE_TEXT = {
  bastidor: "Representa únicamente el bastidor del mueble con su posición, proporciones, apoyos y huecos definidos. Las placas, la pasta de juntas y la pintura quedan para fases posteriores.",
  paneles: "El mismo bastidor permanece bajo los paneles de yeso. Coloca solo los paneles, con tornillos y juntas visibles. La pasta de juntas y la pintura quedan para fases posteriores.",
  juntas: "Conserva el bastidor y los paneles del mismo mueble. Muestra el tratamiento de juntas y tornillos. La pintura y demás acabados quedan para la última fase.",
  acabado: "Aplica el acabado de la propuesta aprobada sobre el mismo mueble. Conserva su forma, posición, proporciones y compartimentos.",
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

function configurationText(elements = [], furniturePhase) {
  const entries = (Array.isArray(elements) ? elements : [])
    .filter((row) => row?.configuration)
    .map((row) => {
      const config = row.configuration;
      const type = config.typology_key || config.geometry_class || "elemento";
      const measures = (config.measures || []).map((m) =>
        `${m.key}: ${m.value} ${m.unit} [${m.verified ? "verificada" : "no verificada"}, ${m.source || "fuente no indicada"}]`
      );
      const distribution = Object.entries(config.distribution || {})
        .map(([key, value]) => `${key}: ${String(value)}`);
      const parts = [
        `Elemento ${row.label || row.key || row.id} — tipología ${type}, clase ${config.geometry_class || "sin clase"}`,
        measures.length ? `medidas: ${measures.join("; ")}` : "",
        distribution.length ? `distribución: ${distribution.join("; ")}` : "",
        config.components?.length && !furniturePhase ? `componentes: ${config.components.join(", ")}` : "",
        !furniturePhase && config.finish && Object.values(config.finish).some(Boolean)
          ? `acabados: ${Object.entries(config.finish).filter(([,v]) => v).map(([k,v]) => `${k} ${v}`).join(", ")}` : "",
      ].filter(Boolean);
      if (config.geometry_class === "mueble") {
        parts.push("Es mobiliario funcional, no un muro ni un nicho vertical; respetar cubierta, apoyos y compartimentos solamente si se declararon.");
      }
      return parts.join(". ") + ".";
    });
  return entries.length
    ? `Configuración constructiva de los elementos visibles: ${entries.join(" ")} Dimensiones declaradas de diseño; no inferir escala física de la fotografía ni medidas faltantes.`
    : "Sin configuración constructiva adicional declarada.";
}

export function buildRenderPrompt(plan = {}) {
  const constraints = plan.visual_constraints || {};
  const zone = constraints.zone || "la zona marcada";
  const total = Number(constraints.total_stages) || 0;
  const order = Number(plan.stage_order) || 0;
  const furniturePhase = plan.stage_state?.furniture_phase?.phase;
  const furnitureInProgress = furniturePhase && furniturePhase !== "acabado";
  const selectedObject = plan.geometry?.selected_object;
  const isBarra = selectedObject?.typology_key === "barra";

  const visible = plan.visible_elements || [];
  const concealed = plan.concealed_elements || [];
  const removed = plan.removed_elements || [];
  const installed = plan.physically_installed_elements || [];
  const intervention = plan.intervention_regions || [];
  const protectedRegions = plan.protected_regions || [];
  const contourOnly = intervention.length > 0 && !plan.building_element_ids?.length;
  const barOutOfView = isBarra && selectedObject.id && !visible.some(({ id }) => id === selectedObject.id);

  const sections = {
    s1_escena: [
      `Fotografía real de ${zone}.`,
      constraints.project_title ? `Proyecto: ${constraints.project_title}.` : "",
      constraints.instructions && !furnitureInProgress && !barOutOfView
        ? `Intención declarada por el usuario: ${constraints.instructions}.` : "",
    ].filter(Boolean).join(" "),

    s2_objetivo: [
      OPERATION_GOALS[plan.operation] || OPERATION_GOALS.construct,
      plan.stage_name ? `Etapa: ${plan.stage_name}${order ? ` (${order}${total ? ` de ${total}` : ""})` : ""}.` : "",
    ].filter(Boolean).join(" "),

    s3_aparecen: visible.length
      ? `Deben verse: ${listText(visible, "")}.`
      : selectedObject?.guide_region_id
        ? `Representa el avance de ${selectedObject.label || "la guía aprobada"} dentro de su contorno.`
        : contourOnly
          ? "Representa el avance de esta etapa según la instrucción y los contornos de intervención."
          : "No hay elementos constructivos visibles en esta etapa: la zona se mantiene tal como está.",

    s4_no_aparecen: [
      concealed.length ? `Ya instalados pero ocultos en esta etapa (no dibujarlos): ${listText(concealed, "")}.` : "",
      removed.length ? `Retirados en esta etapa (no deben aparecer): ${listText(removed, "")}.` : "",
      installed.length && !visible.length ? `Instalados fuera de la vista en esta etapa: ${listText(installed, "")}.` : "",
      barOutOfView ? "La barra aprobada no debe aparecer en esta etapa." : "",
    ].filter(Boolean).join(" ") || "Sin elementos excluidos declarados.",

    s5_materiales: barOutOfView ? "" : [
      !furnitureInProgress ? `Materiales: ${materialText(plan.material_configuration)}.` : "",
      `Medidas declaradas: ${isBarra ? formatBarraMeasures(constraints.measurements) || "sin medidas declaradas" : measurementText(constraints.measurements)}.`,
    ].filter(Boolean).join(" "),

    s5b_configuracion: [
      configurationText(plan.geometry?.elements || [], furnitureInProgress),
      selectedObject?.geometry?.points?.length
        ? `Contorno aprobado de ${selectedObject.label || selectedObject.typology_key}: ${describeContour(selectedObject.geometry)} en coordenadas de la fotografía.`
        : "",
      isBarra && !barOutOfView && plan.operation !== "remove"
        ? describeBarraStorage(resolveBarraStorage(
          selectedObject.configuration?.distribution?.almacenamiento, constraints.instructions,
        ), order < total)
        : "",
    ].filter(Boolean).join(" "),

    s6_etapa: [
      plan.stage_name ? `Se representa únicamente el estado de la etapa "${plan.stage_name}".` : "",
      FURNITURE_STAGE_TEXT[furniturePhase] || "",
      "No adelantes acabados ni elementos de etapas posteriores.",
      "No muestres etapas anteriores como si no existieran: lo ya instalado permanece.",
    ].filter(Boolean).join(" "),

    s7_conservacion: [
      "Conserva intacto todo lo que queda fuera de la zona marcada: misma perspectiva, mismo encuadre, misma iluminación y mismos objetos.",
      intervention.length > 1
        ? `Aplica el estado de esta etapa en las ${intervention.length} zonas marcadas: ${intervention.map((region, index) => region.label || `zona ${index + 1}`).join(", ")}. No modifiques los espacios entre ellas.`
        : "",
      ...(intervention.length > 1 ? intervention.map((region, index) =>
        `Zona ${index + 1} (${region.label || "intervención"}): ${describeContour(region)}.`) : []),
      ...protectedRegions.map((region, index) =>
        `Zona protegida ${index + 1} (${region.label || "conservar"}): ${describeContour(region)}. Déjala intacta.`),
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
    sections.s5b_configuracion,
    sections.s6_etapa,
    sections.s7_conservacion,
    sections.s8_perspectiva,
    sections.s9_proveedor,
  ].filter(Boolean).join("\n\n");

  return { sections, text };
}

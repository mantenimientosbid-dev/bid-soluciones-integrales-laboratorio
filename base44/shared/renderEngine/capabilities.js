// BID Render Engine — registro de capacidades reales por proveedor.
//
// Solo se declara lo que el adaptador existente puede hacer hoy. `null` significa
// "el proveedor no lo declara": no se asume capacidad, se reporta como no
// verificable. Añadir un motor futuro = añadir una entrada aquí, sin tocar el
// compilador ni la interfaz.

export const CAPABILITY_KEYS = [
  "text_to_image",
  "image_to_image",
  "mask_inpainting",
  "guided_edit",
  "region_preservation",
  "multi_reference",
  "depth_control",
  "edge_control",
  "seed_control",
  "max_resolution",
  "async_execution",
  "known_cost",
];

// region_preservation: "vinculante" | "instruccion" | "ninguna"
export const PROVIDER_CAPABILITIES = {
  base44_native: {
    provider: "base44_native",
    label: "Motor Base44",
    operations: ["remove", "finish", "construct", "repair"],
    declared: {
      text_to_image: true,
      image_to_image: true,
      mask_inpainting: false,
      guided_edit: true,
      region_preservation: "instruccion",
      multi_reference: null,
      depth_control: false,
      edge_control: false,
      seed_control: false,
      max_resolution: null,
      async_execution: false,
      known_cost: false,
    },
    notes:
      "Edición guiada por instrucciones. No recibe máscara vinculante: la zona marcada se comunica en el prompt, no se reconstruye geométricamente.",
  },
  replicate_api: {
    provider: "replicate_api",
    label: "Replicate (LaMa)",
    operations: ["remove"],
    declared: {
      text_to_image: false,
      image_to_image: true,
      mask_inpainting: true,
      guided_edit: false,
      region_preservation: "vinculante",
      multi_reference: false,
      depth_control: false,
      edge_control: false,
      seed_control: false,
      max_resolution: null,
      async_execution: true,
      known_cost: false,
    },
    notes:
      "Reconstrucción con máscara binaria real. Solo operación Eliminar. La polaridad de la máscara debe verificarse en la primera prueba real.",
  },
  comfyui_self_hosted: {
    provider: "comfyui_self_hosted",
    label: "ComfyUI propio",
    operations: ["remove", "finish", "construct", "repair"],
    declared: {
      text_to_image: true,
      image_to_image: true,
      mask_inpainting: true,
      guided_edit: true,
      region_preservation: "vinculante",
      multi_reference: null,
      depth_control: null,
      edge_control: null,
      seed_control: null,
      max_resolution: null,
      async_execution: true,
      known_cost: false,
    },
    notes:
      "Requiere servidor propio y secretos COMFYUI_BASE_URL y COMFYUI_API_KEY. Capacidades avanzadas dependen del flujo instalado: no se declaran hasta verificarlas.",
  },
};

export function capabilitiesFor(provider) {
  return PROVIDER_CAPABILITIES[provider] || null;
}

export function listCapabilities() {
  return Object.values(PROVIDER_CAPABILITIES);
}

// requirements: {
//   needs_mask, needs_region_preservation, needs_multi_reference,
//   needs_depth, needs_edge, needs_seed, reference_count, width, height
// }
export function checkCapabilities({ provider, operation, requirements = {} }) {
  const registry = capabilitiesFor(provider);
  const errors = [];
  const warnings = [];

  if (!registry) {
    errors.push({ code: "proveedor_desconocido", message: `El proveedor "${provider}" no está en el registro de capacidades.` });
    return { ok: false, errors, warnings, capabilities: null };
  }

  if (!registry.operations.includes(operation)) {
    errors.push({
      code: "operacion_no_soportada",
      message: `${registry.label} no ejecuta la operación "${operation}". Operaciones disponibles: ${registry.operations.join(", ")}.`,
    });
  }

  if (requirements.needs_mask && !registry.declared.mask_inpainting) {
    errors.push({
      code: "sin_mascara_vinculante",
      message: `${registry.label} no acepta máscara binaria vinculante: la operación necesita reconstrucción por máscara.`,
    });
  }

  if (requirements.needs_region_preservation === "vinculante" && registry.declared.region_preservation !== "vinculante") {
    warnings.push({
      code: "conservacion_solo_instruccion",
      message: `${registry.label} no garantiza geométricamente las regiones protegidas: solo se piden en el prompt.`,
    });
  }

  if (requirements.needs_multi_reference) {
    if (registry.declared.multi_reference === false) {
      errors.push({ code: "sin_referencias_multiples", message: `${registry.label} no admite varias imágenes de referencia.` });
    } else if (registry.declared.multi_reference === null) {
      warnings.push({ code: "referencias_multiples_no_declaradas", message: `${registry.label} no declara soporte de referencias múltiples.` });
    }
  }

  [
    ["needs_depth", "depth_control", "profundidad"],
    ["needs_edge", "edge_control", "bordes"],
    ["needs_seed", "seed_control", "semilla"],
  ].forEach(([need, capability, label]) => {
    if (!requirements[need]) return;
    const value = registry.declared[capability];
    if (value === false) {
      errors.push({ code: `sin_${capability}`, message: `${registry.label} no soporta control de ${label}.` });
    } else if (value === null) {
      warnings.push({ code: `${capability}_no_declarado`, message: `${registry.label} no declara control de ${label}.` });
    }
  });

  const max = registry.declared.max_resolution;
  if (max && requirements.width && requirements.height) {
    if (requirements.width > max.width || requirements.height > max.height) {
      errors.push({
        code: "resolucion_excedida",
        message: `La imagen (${requirements.width}×${requirements.height}) supera el máximo declarado de ${registry.label} (${max.width}×${max.height}).`,
      });
    }
  }

  if (registry.declared.max_resolution === null) {
    warnings.push({ code: "resolucion_no_declarada", message: `${registry.label} no declara resolución máxima soportada.` });
  }

  return { ok: errors.length === 0, errors, warnings, capabilities: registry.declared, label: registry.label };
}

// Requisitos derivados de un plan (sin lógica de proveedor).
export function requirementsFromPlan(plan = {}) {
  return {
    needs_mask: plan.operation === "remove",
    needs_region_preservation: (plan.protected_regions || []).length ? "vinculante" : "ninguna",
    needs_multi_reference: (plan.reference_images || []).length > 1,
    reference_count: (plan.reference_images || []).length,
    width: Number(plan.source_image_resolution?.width) || 0,
    height: Number(plan.source_image_resolution?.height) || 0,
  };
}
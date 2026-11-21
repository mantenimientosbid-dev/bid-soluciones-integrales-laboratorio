// BID Render Engine — control de calidad visual (indicadores).
//
// No hay visión artificial en el backend: se comparan metadatos y se marcan los
// indicadores que no se pueden verificar. La diferencia de píxeles se calcula en
// el navegador (src/lib/visualDiff.js), no aquí.
//
// Regla: una geometría NO se declara correcta por similitud de píxeles.

export const CHECK_STATUS = ["ok", "revisar", "no_verificable", "error"];

function bboxOf(points) {
  const list = Array.isArray(points) ? points : [];
  if (!list.length) return null;
  const xs = list.map((p) => Number(p.x) || 0);
  const ys = list.map((p) => Number(p.y) || 0);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}

function overlaps(a, b) {
  if (!a || !b) return false;
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function qualityIndicators({ plan = {}, result = null }) {
  const checks = [];
  const add = (key, label, status, detail) => checks.push({ key, label, status, detail });

  const source = plan.source_image_resolution || {};
  const mask = plan.binary_mask_size || {};

  add(
    "resolucion_entrada",
    "Resolución de la fotografía",
    Number(source.width) && Number(source.height) ? "ok" : "revisar",
    Number(source.width) && Number(source.height)
      ? `${source.width}×${source.height} px declarados en el plan.`
      : "El plan no declara la resolución de la fotografía.",
  );

  if (plan.binary_mask_reference) {
    const same = Number(mask.width) === Number(source.width) && Number(mask.height) === Number(source.height);
    add(
      "dimensiones_mascara",
      "Dimensiones de la máscara",
      same ? "ok" : "revisar",
      same
        ? "La máscara coincide con la fotografía."
        : `La máscara mide ${mask.width || "?"}×${mask.height || "?"} y la fotografía ${source.width || "?"}×${source.height || "?"}.`,
    );
  } else {
    add("dimensiones_mascara", "Dimensiones de la máscara", "no_verificable", "El plan no usa máscara binaria.");
  }

  const regionsOk = [...(plan.intervention_regions || []), ...(plan.protected_regions || [])].every((region) =>
    (region.points || []).every((p) => p.x >= -0.001 && p.x <= 1.001 && p.y >= -0.001 && p.y <= 1.001),
  );
  add(
    "coordenadas",
    "Correspondencia de coordenadas",
    regionsOk ? "ok" : "error",
    regionsOk ? "Todas las regiones están en coordenadas normalizadas válidas." : "Hay regiones fuera del área de la imagen.",
  );

  const interventionBox = bboxOf((plan.intervention_regions || []).flatMap((r) => r.points || []));
  const protectedOverlap = (plan.protected_regions || []).filter((region) => overlaps(bboxOf(region.points), interventionBox));
  add(
    "regiones_protegidas",
    "Regiones protegidas",
    protectedOverlap.length ? "revisar" : "ok",
    protectedOverlap.length
      ? `La zona marcada se cruza con ${protectedOverlap.map((r) => r.label || "una región protegida").join(", ")}. Revisa que no se modifiquen.`
      : "La zona marcada no se cruza con regiones protegidas.",
  );

  add(
    "encuadre",
    "Cambio de encuadre",
    "no_verificable",
    "El encuadre no se puede medir sin comparar las imágenes en el navegador.",
  );

  add(
    "diferencias_fuera_zona",
    "Diferencias fuera de la zona",
    "no_verificable",
    "Se calcula con la herramienta de diferencias visuales del diagnóstico.",
  );

  const imageAvailable = !!(result?.image_uri || result?.image_url || plan?.image_reference);
  add(
    "imagen_final",
    "Disponibilidad de la imagen final",
    imageAvailable ? "ok" : "revisar",
    imageAvailable ? "El resultado tiene referencia de imagen." : "Todavía no hay imagen generada para este plan.",
  );

  const providerMatches = result?.provider ? String(result.provider) === String(plan.provider_id) : null;
  add(
    "metadatos",
    "Consistencia de metadatos",
    providerMatches === null ? "no_verificable" : providerMatches ? "ok" : "error",
    providerMatches === null
      ? "Sin trabajo ejecutado: no hay metadatos que contrastar."
      : providerMatches
        ? `Ejecutado con ${plan.provider_id}, como declara el plan.`
        : `El plan declara ${plan.provider_id} y el trabajo se ejecutó con ${result.provider}.`,
  );

  const hasError = checks.some((check) => check.status === "error");
  const needsReview = checks.some((check) => check.status === "revisar");
  const status = hasError ? "error" : needsReview ? "revisar" : "ok";

  return {
    status,
    checks,
    disclaimer:
      "Estos indicadores no certifican que la geometría sea correcta ni sustituyen la revisión técnica. La similitud de píxeles no demuestra exactitud dimensional.",
  };
}

// Comparación de metadatos entre dos etapas (no compara píxeles).
export function stageConsistency({ basePlan, plan, result = null }) {
  const alerts = [];
  if (!basePlan) return { alerts, comparable: false };

  if (Number(basePlan.source_image_resolution?.width) !== Number(plan.source_image_resolution?.width)) {
    alerts.push("La resolución de la fotografía base cambió entre etapas.");
  }
  if (Number(plan.stage_order) <= Number(basePlan.stage_order)) {
    alerts.push("La etapa comparada no es posterior a la etapa base.");
  }
  if (result?.width && Number(result.width) !== Number(plan.source_image_resolution?.width)) {
    alerts.push(`El resultado mide ${result.width}px de ancho y la fotografía ${plan.source_image_resolution?.width}px.`);
  }
  return { alerts, comparable: true };
}
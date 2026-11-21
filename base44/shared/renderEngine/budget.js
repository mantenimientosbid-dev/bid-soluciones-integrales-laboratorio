// BID Render Engine — presupuesto de generación.
//
// Reglas:
//  - Una estimación NUNCA se presenta como importe facturado.
//  - Si el proveedor no declara precio, el costo se marca como no disponible.
//  - El límite de gasto es un tope de seguridad, no una garantía de facturación.
//
// Lógica pura: recibe los planes ya compilados y la configuración del motor.

// Segundos de cómputo supuestos para estimar en proveedores que cobran por
// tiempo y no publican precio por solicitud. Se declara en `cost_basis`.
export const ASSUMED_GPU_SECONDS = 3;

export function estimatePlanCost({ plan, config }) {
  const provider = plan?.provider_id || "";
  if (provider === "replicate_api") {
    const price = Number(config?.gpu_price_per_second) || 0;
    if (!price) {
      return { value: null, currency: "USD", basis: "sin_precio_configurado", verifiable: false };
    }
    return {
      value: Number((price * ASSUMED_GPU_SECONDS).toFixed(6)),
      currency: "USD",
      basis: `supuesto_${ASSUMED_GPU_SECONDS}s_gpu`,
      verifiable: false,
    };
  }
  if (provider === "base44_native") {
    return { value: null, currency: "USD", basis: "proveedor_sin_precio_declarado", verifiable: false };
  }
  if (provider === "comfyui_self_hosted") {
    return { value: null, currency: "USD", basis: "infraestructura_propia", verifiable: false };
  }
  return { value: null, currency: "USD", basis: "proveedor_desconocido", verifiable: false };
}

export function applyEstimate(plan, config) {
  const estimate = estimatePlanCost({ plan, config });
  return {
    ...plan,
    estimated_cost: estimate.value,
    cost_currency: estimate.currency,
    cost_basis: estimate.basis,
    cost_verifiable: estimate.verifiable,
  };
}

// plans: RenderPlan compilados (con costo ya aplicado o no)
// usage: resultado de checkGenerationQuota (opcional)
export function summarizeBudget({ plans = [], config = {}, usage = null, projectLimitUsd = 0 }) {
  const rows = plans.map((plan) => {
    const estimate = estimatePlanCost({ plan, config });
    return {
      render_plan_id: plan.render_plan_id,
      stage_id: plan.stage_id,
      stage_name: plan.stage_name,
      stage_order: plan.stage_order,
      provider_id: plan.provider_id,
      model_id: plan.model_id,
      estimated_cost: estimate.value,
      cost_basis: estimate.basis,
      cost_verifiable: estimate.verifiable,
    };
  });

  const byProvider = {};
  rows.forEach((row) => {
    const key = row.provider_id || "sin_proveedor";
    byProvider[key] = (byProvider[key] || 0) + 1;
  });

  const known = rows.filter((row) => typeof row.estimated_cost === "number");
  const estimatedTotal = known.reduce((sum, row) => sum + row.estimated_cost, 0);

  const limits = usage?.limits || {
    monthly_generations_per_user: Number(config?.monthly_generations_per_user) || 0,
    monthly_spend_limit_usd: Number(config?.monthly_spend_limit_usd) || 0,
  };
  const usedGenerations = Number(usage?.usage?.user_generations) || 0;
  const usedSpend = Number(usage?.usage?.monthly_spend_usd) || 0;

  const quotaRemaining = limits.monthly_generations_per_user > 0
    ? Math.max(0, limits.monthly_generations_per_user - usedGenerations)
    : null;
  const spendRemaining = limits.monthly_spend_limit_usd > 0
    ? Math.max(0, Number((limits.monthly_spend_limit_usd - usedSpend).toFixed(6)))
    : null;
  const projectRemaining = Number(projectLimitUsd) > 0
    ? Math.max(0, Number((Number(projectLimitUsd) - estimatedTotal).toFixed(6)))
    : null;

  const warnings = [];
  if (rows.length > 1) {
    warnings.push("Se prepararán varios renders: revisa la selección antes de confirmar.");
  }
  if (known.length < rows.length) {
    warnings.push(
      `Solo ${known.length} de ${rows.length} render(s) tienen costo estimado. Las estimaciones no son importes facturados ni garantizan el cobro final.`,
    );
  }
  if (quotaRemaining !== null && rows.length > quotaRemaining) {
    warnings.push(`La selección (${rows.length}) supera la cuota restante de este mes (${quotaRemaining}).`);
  }
  if (spendRemaining !== null && estimatedTotal > spendRemaining) {
    warnings.push(`La estimación (${estimatedTotal} USD) supera el saldo del límite de gasto (${spendRemaining} USD).`);
  }
  if (projectRemaining !== null && projectRemaining === 0) {
    warnings.push("El límite de gasto del proyecto está agotado.");
  }

  const blocked = (quotaRemaining !== null && rows.length > quotaRemaining)
    || (spendRemaining !== null && estimatedTotal > spendRemaining)
    || (projectRemaining !== null && projectRemaining === 0);

  return {
    renders: rows.length,
    by_provider: byProvider,
    estimated_total: Number(estimatedTotal.toFixed(6)),
    currency: "USD",
    unknown_cost_count: rows.length - known.length,
    quota_remaining: quotaRemaining,
    spend_remaining_usd: spendRemaining,
    project_remaining_usd: projectRemaining,
    blocked,
    warnings,
    rows,
  };
}
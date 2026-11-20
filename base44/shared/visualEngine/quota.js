// Cuota y gasto de generaciones con motor externo.
// Se revisa ANTES de enviar el trabajo al proveedor: si el límite ya se alcanzó,
// no se consume nada. Los registros marcados como prueba técnica (is_test) no
// cuentan para cuota ni para consumo.

export function monthStartIso(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

async function monthJobs(sr, provider, monthStart) {
  const res = await sr.entities.AIProcessingJob
    .filter(
      { provider, created_date: { $gte: monthStart }, is_test: { $ne: true } },
      { limit: 500, sort: "-created_date" },
    )
    .catch(() => ({ items: [] }));
  return Array.isArray(res) ? res : res?.items || [];
}

export async function checkGenerationQuota({ sr, user, config, provider }) {
  const limits = {
    monthly_generations_per_user: Number(config?.monthly_generations_per_user) || 0,
    monthly_spend_limit_usd: Number(config?.monthly_spend_limit_usd) || 0,
  };

  if (provider === "base44_native") {
    return { allowed: true, usage: { user_generations: 0, monthly_spend_usd: 0, limits } };
  }

  const monthStart = monthStartIso();
  const jobs = await monthJobs(sr, provider, monthStart);
  const userJobs = jobs.filter((job) => job.created_by_id && job.created_by_id === user.id);
  const spend = jobs.reduce((sum, job) => {
    const estimate = Number(job.cost_estimate_value);
    const real = job.cost_currency === "USD" ? Number(job.cost_value) : 0;
    return sum + (Number.isFinite(estimate) ? estimate : 0) + (Number.isFinite(real) ? real : 0);
  }, 0);

  const usage = {
    user_generations: userJobs.length,
    monthly_generations: jobs.length,
    monthly_spend_usd: Number(spend.toFixed(6)),
    limits,
  };

  if (limits.monthly_generations_per_user > 0 && userJobs.length >= limits.monthly_generations_per_user) {
    return {
      allowed: false,
      code: "cuota_usuario",
      message: `Alcanzaste el límite de ${limits.monthly_generations_per_user} generaciones con motor externo este mes.`,
      usage,
    };
  }

  if (limits.monthly_spend_limit_usd > 0 && spend >= limits.monthly_spend_limit_usd) {
    return {
      allowed: false,
      code: "limite_gasto",
      message: `Se alcanzó el límite mensual de gasto (${limits.monthly_spend_limit_usd} USD) para el motor externo.`,
      usage,
    };
  }

  return { allowed: true, usage };
}
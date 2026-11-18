import { base44 } from "@/api/base44Client";

export function isWorkProofGateEnabled() {
  try {
    const features = JSON.parse(localStorage.getItem("bid_config_features")) || {};
    return !!features.requireWorkProof;
  } catch {
    return false;
  }
}

export async function checkOrderCanComplete(orderId) {
  if (!isWorkProofGateEnabled()) return { allowed: true };
  try {
    const res = await base44.functions.invoke("checkWorkProofGate", { order_id: orderId });
    return res.data || { allowed: true };
  } catch {
    return { allowed: true };
  }
}
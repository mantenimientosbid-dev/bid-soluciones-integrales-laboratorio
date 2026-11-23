import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { AlertTriangle, Database } from "lucide-react";

// Entorno real de datos de la sesión de trabajo.
// Lo informa el backend a partir de la cabecera que la plataforma envía en cada
// petición (X-Data-Env). Nunca se deduce del dominio ni de un texto fijo.
export function useDataEnvironment() {
  const { data } = useQuery({
    queryKey: ["usage-quota"],
    queryFn: async () => {
      const res = await base44.functions.invoke("renderPlanExecute", { action: "quota" });
      return res?.data ?? res;
    },
    staleTime: 15000,
  });
  return data?.environment || { code: "unknown", label: "Entorno no verificado", verified: false };
}

const STYLE = {
  test: { color: "#B45309", bg: "#FEF3C7", border: "#FDE68A" },
  production: { color: "#047857", bg: "#D1FAE5", border: "#A7F3D0" },
  unknown: { color: "#6B7280", bg: "#F3F4F6", border: "#E5E7EB" },
};

export default function EnvironmentBadge({ className = "", environment }) {
  const detected = useDataEnvironment();
  const env = environment || detected;
  const style = STYLE[env.code] || STYLE.unknown;
  const Icon = env.verified ? Database : AlertTriangle;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${className}`}
      style={{ color: style.color, backgroundColor: style.bg, borderColor: style.border }}
      title={env.verified
        ? "Entorno de datos informado por el backend"
        : "El backend no pudo confirmar el entorno: la cuota no está confirmada"}
    >
      <Icon className="w-3 h-3" />
      {env.label}
    </span>
  );
}
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, ShieldCheck, CheckCircle2, XCircle, AlertTriangle, MinusCircle } from "lucide-react";

const STATUS = {
  ok: { label: "Correcto", color: "#15803D", icon: CheckCircle2 },
  pendiente: { label: "Pendiente", color: "#B45309", icon: AlertTriangle },
  error: { label: "Error", color: "#DC2626", icon: XCircle },
  omitido: { label: "Omitido", color: "#6B7280", icon: MinusCircle },
};

// Validación técnica sin generar: revisa token, conexión, esquema del modelo,
// mapeo foto+máscara, cuota y ciclo de vida del trabajo. No crea predicciones.
export default function ReplicateValidacionPanel() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const run = async () => {
    setRunning(true);
    setError("");
    try {
      const res = await base44.functions.invoke("visualStudioReplicateValidar", {});
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.error);
      setResult(data);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "No se pudo ejecutar la validación.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mt-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Validación sin generar</p>
      <button
        type="button"
        onClick={run}
        disabled={running}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold border disabled:opacity-50"
        style={{ borderColor: "#013144", color: "#013144" }}
      >
        {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
        Validar integración (sin gastar créditos)
      </button>

      {error && <p className="text-[11px] text-red-600 mt-2">{error}</p>}

      {result && (
        <div className="mt-3 space-y-1.5">
          <p className="text-[11px] font-semibold text-gray-700">{result.summary}</p>
          {(result.steps || []).map((step) => {
            const meta = STATUS[step.status] || STATUS.omitido;
            const Icon = meta.icon;
            return (
              <div key={step.key} className="rounded-lg px-2.5 py-2" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: meta.color }}>
                  <Icon className="w-3 h-3 shrink-0" />
                  {step.label}
                  <span className="font-normal text-gray-400">· {meta.label}</span>
                </p>
                <p className="text-[11px] text-gray-600 leading-snug">{step.detail}</p>
              </div>
            );
          })}
          <p className="text-[10px] text-gray-400">{result.note}</p>
        </div>
      )}
    </div>
  );
}
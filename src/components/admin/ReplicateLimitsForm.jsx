import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Save } from "lucide-react";

// Modelo de Replicate para Eliminar y límites de cuota/gasto. Nunca cambia el
// proveedor activo: eso se decide en el registro de configuración.
export default function ReplicateLimitsForm({ replicate, onSaved }) {
  const [form, setForm] = useState({
    models_remove: replicate?.model || "",
    replicate_version: replicate?.version || "",
    monthly_generations_per_user: replicate?.limits?.monthly_generations_per_user ?? 0,
    monthly_spend_limit_usd: replicate?.limits?.monthly_spend_limit_usd ?? 0,
    gpu_price_per_second: replicate?.limits?.gpu_price_per_second ?? 0,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await base44.functions.invoke("visualStudioMotorConfig", form);
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      setMessage("Guardado.");
      onSaved?.();
    } catch (e) {
      setMessage(e?.response?.data?.detail || e?.message || "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Modelo y límites</p>
      <div className="space-y-1.5">
        <input
          value={form.models_remove}
          onChange={set("models_remove")}
          placeholder="Modelo para Eliminar (owner/name)"
          className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs font-mono"
        />
        <input
          value={form.replicate_version}
          onChange={set("replicate_version")}
          placeholder="Versión (hash) del modelo"
          className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs font-mono"
        />
        <div className="grid grid-cols-3 gap-1.5">
          <label className="text-[10px] text-gray-500">
            Generaciones / usuario / mes
            <input
              type="number"
              min="0"
              value={form.monthly_generations_per_user}
              onChange={set("monthly_generations_per_user")}
              className="w-full h-9 px-2 mt-0.5 rounded-lg border border-gray-200 text-xs"
            />
          </label>
          <label className="text-[10px] text-gray-500">
            Gasto mensual (USD)
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.monthly_spend_limit_usd}
              onChange={set("monthly_spend_limit_usd")}
              className="w-full h-9 px-2 mt-0.5 rounded-lg border border-gray-200 text-xs"
            />
          </label>
          <label className="text-[10px] text-gray-500">
            USD por segundo GPU
            <input
              type="number"
              min="0"
              step="0.000001"
              value={form.gpu_price_per_second}
              onChange={set("gpu_price_per_second")}
              className="w-full h-9 px-2 mt-0.5 rounded-lg border border-gray-200 text-xs"
            />
          </label>
        </div>
      </div>
      <div className="flex items-center gap-2 mt-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Guardar configuración
        </button>
        {message && <span className="text-[11px] text-gray-600">{message}</span>}
      </div>
      <p className="text-[10px] text-gray-400 mt-1.5">
        0 en un límite significa sin tope. El gasto se estima con los segundos de GPU; nunca se inventa un importe.
      </p>
    </div>
  );
}
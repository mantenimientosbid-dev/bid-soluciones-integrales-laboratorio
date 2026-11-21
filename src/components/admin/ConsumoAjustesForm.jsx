import React from "react";
import { Pause, Play, Save, Loader2 } from "lucide-react";

const inputStyle = {
  backgroundColor: "#F8FAFC",
  border: "1px solid #E2E8F0",
  borderRadius: 10,
  padding: "8px 10px",
  fontSize: 13,
  fontWeight: 600,
  color: "#0F172A",
  width: "100%",
};

export default function ConsumoAjustesForm({ period, saving, onSave, onPause, onResume }) {
  const [form, setForm] = React.useState({
    max_generations: period?.max_generations ?? 100,
    replicate_budget_usd: period?.replicate_budget_usd ?? 0.5,
    alert_threshold_pct: period?.alert_threshold_pct ?? 80,
  });

  React.useEffect(() => {
    setForm({
      max_generations: period?.max_generations ?? 100,
      replicate_budget_usd: period?.replicate_budget_usd ?? 0.5,
      alert_threshold_pct: period?.alert_threshold_pct ?? 80,
    });
  }, [period?.max_generations, period?.replicate_budget_usd, period?.alert_threshold_pct]);

  const set = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));

  return (
    <div className="mt-4 rounded-xl p-3" style={{ backgroundColor: "#F8FAFC" }}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
        Cuota y presupuesto del periodo
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="block">
          <span className="text-[10px] font-semibold text-gray-500">Máximo mensual de generaciones</span>
          <input
            type="number"
            min="0"
            step="1"
            value={form.max_generations}
            onChange={set("max_generations")}
            style={inputStyle}
            className="mt-1"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold text-gray-500">Presupuesto Replicate (USD)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.replicate_budget_usd}
            onChange={set("replicate_budget_usd")}
            style={inputStyle}
            className="mt-1"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold text-gray-500">Alerta de consumo (%)</span>
          <input
            type="number"
            min="1"
            max="100"
            step="1"
            value={form.alert_threshold_pct}
            onChange={set("alert_threshold_pct")}
            style={inputStyle}
            className="mt-1"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-3">
        <button
          type="button"
          onClick={() => onSave({
            max_generations: Number(form.max_generations),
            replicate_budget_usd: Number(form.replicate_budget_usd),
            alert_threshold_pct: Number(form.alert_threshold_pct),
          })}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-60"
          style={{ backgroundColor: "#013144" }}
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Guardar límites
        </button>

        {period?.paused ? (
          <button
            type="button"
            onClick={onResume}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-60"
            style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}
          >
            <Play className="w-3.5 h-3.5" /> Reactivar generación
          </button>
        ) : (
          <button
            type="button"
            onClick={onPause}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold disabled:opacity-60"
            style={{ backgroundColor: "#FEF3C7", color: "#B45309" }}
          >
            <Pause className="w-3.5 h-3.5" /> Pausar generación
          </button>
        )}
      </div>

      <p className="text-[10px] text-gray-400 mt-2 leading-snug">
        Cambiar el máximo no reinicia los contadores del mes: solo ajusta el techo del periodo abierto.
        El presupuesto es un tope interno de BID antes de enviar a Replicate; no modifica su facturación.
      </p>
    </div>
  );
}
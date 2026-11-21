import React, { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  Gauge, Loader2, RefreshCw, AlertTriangle, ShieldAlert, Wallet, Coins, Layers, Wrench, FolderKanban,
} from "lucide-react";
import ConsumoAjustesForm from "./ConsumoAjustesForm";
import ConsumoHistorial from "./ConsumoHistorial";

const fmt = (value) => Number(value || 0).toLocaleString("es-MX");
const usd = (value) => `$${Number(value || 0).toFixed(4)}`;
const pct = (used, max) => {
  if (!max || max <= 0) return 0;
  return Math.min(100, Math.round((Number(used || 0) / Number(max)) * 100));
};

function Kpi({ label, value, hint, color }) {
  return (
    <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
      <p className="text-[10px] text-gray-400">{label}</p>
      <p className="text-lg font-extrabold leading-tight" style={{ color: color || "#013144" }}>{value}</p>
      {hint ? <p className="text-[9px] text-gray-400 leading-tight">{hint}</p> : null}
    </div>
  );
}

function Bar({ value, max, color }) {
  const width = pct(value, max);
  return (
    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: "#E2E8F0" }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${width}%`, backgroundColor: color }} />
    </div>
  );
}

function Breakdown({ title, icon: Icon, rows, render }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1 mb-1.5">
        <Icon className="w-3 h-3" /> {title}
      </p>
      {rows?.length ? (
        <div className="space-y-1">
          {rows.slice(0, 4).map((row, index) => (
            <div key={`${row.provider || row.operation || row.project_id || index}`} className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-gray-600 truncate">{render.label(row)}</span>
              <span className="text-[11px] font-bold shrink-0" style={{ color: "#013144" }}>{render.value(row)}</span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-gray-400">Sin generaciones registradas.</p>
      )}
    </div>
  );
}

export default function ConsumoGlobalPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    base44.functions
      .invoke("visualUsageBudget", { action: "state" })
      .then((res) => {
        const payload = res?.data ?? res;
        if (payload?.error) throw new Error(payload.error);
        setData(payload);
        setError("");
      })
      .catch((e) => setError(e?.response?.data?.error || e?.message || "No se pudo consultar el consumo."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const run = (payload) => {
    setSaving(true);
    base44.functions
      .invoke("visualUsageBudget", payload)
      .then((res) => {
        const next = res?.data ?? res;
        if (next?.error) throw new Error(next.error);
        setData(next);
        setError("");
      })
      .catch((e) => setError(e?.response?.data?.error || e?.message || "No se pudo guardar el cambio."))
      .finally(() => setSaving(false));
  };

  const counters = data?.counters || {};
  const spend = data?.spend || {};
  const period = data?.period || {};
  const alerts = data?.alerts || [];

  return (
    <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
      <div className="flex items-start justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-gray-400" />
          <h2 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Consumo global de generaciones</h2>
        </div>
        <button
          type="button"
          onClick={load}
          className="p-1.5 rounded-lg hover:bg-gray-100 shrink-0"
          aria-label="Actualizar consumo"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-gray-400 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>
      <p className="text-[11px] text-gray-400 mb-3">
        Una sola cuota para todos los perfiles · {period.label || "periodo actual"} · cierre por mes calendario en{" "}
        {period.timezone || "America/Mexico_City"}
      </p>

      {loading && !data ? (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Consultando consumo…
        </div>
      ) : error ? (
        <p className="text-xs text-red-600 py-2">{error}</p>
      ) : (
        <>
          {!!alerts.length && (
            <div className="space-y-1.5 mb-3">
              {alerts.map((alert) => (
                <div
                  key={alert.code}
                  className="flex items-start gap-1.5 rounded-lg px-2.5 py-2"
                  style={{
                    backgroundColor: alert.level === "danger" ? "#FEF2F2" : "#FFFBEB",
                    color: alert.level === "danger" ? "#B91C1C" : "#92400E",
                  }}
                >
                  {alert.level === "danger"
                    ? <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    : <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
                  <p className="text-[11px] font-semibold leading-snug">{alert.message}</p>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Kpi label="Generaciones del mes" value={fmt(counters.consumed)} hint={`de ${fmt(counters.max)} disponibles`} />
            <Kpi
              label="Disponibles"
              value={counters.available === null ? "Sin límite" : fmt(counters.available)}
              color={counters.available === 0 ? "#DC2626" : "#15803D"}
            />
            <Kpi label="En proceso" value={fmt(counters.reserved)} hint="reservadas o enviadas" />
            <Kpi
              label="Gasto Replicate"
              value={usd(spend.committed_usd)}
              hint={`de ${usd(spend.budget_usd)} internos`}
              color={spend.exhausted ? "#DC2626" : "#013144"}
            />
          </div>

          <div className="mt-3 space-y-2">
            <div>
              <div className="flex items-center justify-between text-[10px] font-semibold text-gray-500 mb-1">
                <span>Cuota global del periodo</span>
                <span>{pct(counters.used, counters.max)}%</span>
              </div>
              <Bar value={counters.used} max={counters.max} color={counters.available === 0 ? "#DC2626" : "#1E3A8A"} />
            </div>
            <div>
              <div className="flex items-center justify-between text-[10px] font-semibold text-gray-500 mb-1">
                <span className="flex items-center gap-1"><Wallet className="w-3 h-3" /> Presupuesto interno Replicate</span>
                <span>{pct(spend.committed_usd, spend.budget_usd)}%</span>
              </div>
              <Bar value={spend.committed_usd} max={spend.budget_usd} color={spend.exhausted ? "#DC2626" : "#F59E0B"} />
              <p className="text-[9px] text-gray-400 mt-1 leading-snug">
                Estimado {usd(spend.estimated_usd)} · Observado {spend.observed_available ? usd(spend.observed_usd) : "no reportado por el proveedor"}.
                Es un tope interno antes de enviar: no modifica la facturación de Replicate ni conoce su saldo real.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
            <Breakdown
              title="Por proveedor"
              icon={Layers}
              rows={data.by_provider}
              render={{
                label: (row) => row.label,
                value: (row) => (row.usd > 0 ? `${fmt(row.generations)} · ${usd(row.usd)}` : fmt(row.generations)),
              }}
            />
            <Breakdown
              title="Por operación"
              icon={Wrench}
              rows={data.by_operation}
              render={{ label: (row) => row.label, value: (row) => fmt(row.generations) }}
            />
            <Breakdown
              title="Por proyecto"
              icon={FolderKanban}
              rows={data.by_project}
              render={{ label: (row) => row.label, value: (row) => fmt(row.generations) }}
            />
          </div>

          <div className="mt-4 rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1 mb-1">
              <Coins className="w-3 h-3" /> Créditos de Base44
            </p>
            <p className="text-[11px] text-gray-600 leading-snug">
              {fmt(data.base44_credits?.generations)} generaciones con el motor Base44.
              {" "}{data.base44_credits?.note}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
            <Kpi label="Completadas" value={fmt(counters.completed)} />
            <Kpi label="Fallidas" value={fmt(counters.failed)} color={counters.failed > 0 ? "#B45309" : "#013144"} />
            <Kpi label="Canceladas" value={fmt(counters.cancelled)} />
            <Kpi
              label="Potencialmente facturadas"
              value={fmt(counters.billable)}
              hint={counters.unknown_billing ? `${counters.unknown_billing} sin confirmar` : ""}
              color={counters.unknown_billing > 0 ? "#B45309" : "#013144"}
            />
          </div>

          <div className="mt-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">Historial mensual</p>
            <ConsumoHistorial history={data.history} />
          </div>

          <ConsumoAjustesForm
            period={period}
            saving={saving}
            onSave={(values) => run({ action: "set_config", ...values })}
            onPause={() => run({ action: "pause", reason: "Pausada desde el panel de consumo" })}
            onResume={() => run({ action: "resume" })}
          />

          <ul className="mt-3 space-y-1">
            {(data.limitations || []).map((item) => (
              <li key={item} className="text-[9px] text-gray-400 leading-snug">· {item}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
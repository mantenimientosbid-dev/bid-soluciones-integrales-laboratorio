import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2, Cpu, CheckCircle2, AlertTriangle, Clock, Plug, Activity, Microscope } from "lucide-react";
import ReplicateMotorCard from "./ReplicateMotorCard";
import ConsumoGlobalPanel from "./ConsumoGlobalPanel";

const PROVIDER_LABEL = {
  base44_native: "Base44 nativo (Core.GenerateImage)",
  comfyui_self_hosted: "ComfyUI autohospedado",
};

const QUALITY_LABEL = {
  mask: "Máscara real",
  guided: "Guiado por instrucciones",
  approximate: "Aproximado, sin máscara",
};

const QUALITY_COLOR = {
  mask: "#15803D",
  guided: "#1E6F92",
  approximate: "#B45309",
};

const CONNECTION_LABEL = {
  ok: "Conectado",
  no_configurado: "Sin configurar",
  sin_respuesta: "Sin respuesta",
};

const fmtDuration = (ms) => {
  const value = Number(ms) || 0;
  if (!value) return "—";
  if (value < 1000) return `${value} ms`;
  if (value < 60000) return `${(value / 1000).toFixed(1)} s`;
  return `${Math.round(value / 60000)} min`;
};

const fmtCost = (sample) => {
  const value = Number(sample.value);
  if (!Number.isFinite(value)) return null;
  const unit = sample.unit === "integration_credit" ? "créditos" : sample.unit || "";
  return `${value} ${unit}${sample.currency ? ` ${sample.currency}` : ""}`.trim();
};

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-gray-100 last:border-0">
      <span className="text-xs text-gray-500">{label}</span>
      <span className="text-xs font-semibold text-gray-800 text-right">{children}</span>
    </div>
  );
}

export default function MotoresIAVisual() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    base44.functions
      .invoke("visualStudioMotorEstado", {})
      .then((res) => {
        const payload = res?.data ?? res;
        if (payload?.error) throw new Error(payload.error);
        setData(payload);
        setError("");
      })
      .catch((e) => setError(e?.response?.data?.error || e?.message || "No se pudo consultar el motor."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const stats = data?.stats || {};
  const byStatus = stats.by_status || {};
  const costSamples = (stats.cost_samples || []).map(fmtCost).filter(Boolean);

  return (
    <>
    <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
      <div className="flex items-center gap-2 mb-3">
        <Cpu className="w-4 h-4 text-gray-400" />
        <h2 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Motores de IA visual</h2>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Consultando el motor…
        </div>
      ) : error ? (
        <p className="text-xs text-red-600 py-2">{error}</p>
      ) : (
        <>
          <Row label="Proveedor global (respaldo)">
            <span className="flex items-center gap-1.5 justify-end">
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "#15803D" }} />
              {PROVIDER_LABEL[data.provider] || data.provider}
            </span>
          </Row>
          <Row label="Estado">
            {data.enabled ? (data.configured ? "Activo y configurado" : "Activo, pero sin credenciales") : "Desactivado"}
          </Row>
          <Row label="Conexión del servidor externo">
            <span className="flex items-center gap-1.5 justify-end">
              <Plug className="w-3.5 h-3.5 text-gray-400" />
              {CONNECTION_LABEL[data.connection?.status] || data.connection?.status || "—"}
            </span>
          </Row>
          <Row label="Credenciales (solo backend)">
            COMFYUI_BASE_URL {data.credentials?.comfyui_base_url ? "✓" : "—"} · API key{" "}
            {data.credentials?.comfyui_api_key ? "✓" : "—"}
          </Row>

          {!(data.credentials?.comfyui_base_url && data.credentials?.comfyui_api_key) && (
            <p className="text-[11px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
              El servidor ComfyUI propio no está conectado. Cada operación usa el proveedor que
              indica su lista: «Eliminar» va a Replicate con máscara binaria real y Construir,
              Acabados y Reparar al motor Base44. Para habilitar ComfyUI: guarda
              COMFYUI_BASE_URL y COMFYUI_API_KEY en los secretos del backend y asígnalo a las
              operaciones que lo necesiten.
            </p>
          )}

          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Operaciones y modelo</p>
            <div className="space-y-1.5">
              {(data.operations || []).map((op) => (
                <div key={op.key} className="rounded-lg px-2.5 py-2" style={{ backgroundColor: "#F8FAFC" }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-800">{op.label}</span>
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                      style={{ backgroundColor: `${QUALITY_COLOR[op.quality] || "#6B7280"}18`, color: QUALITY_COLOR[op.quality] || "#6B7280" }}
                    >
                      {QUALITY_LABEL[op.quality] || op.quality}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-0.5 truncate">
                    {PROVIDER_LABEL[op.provider] || op.provider || "—"} · {op.model || "modelo automático"}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Trabajos procesados</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-[10px] text-gray-400">Total</p>
                <p className="text-lg font-extrabold" style={{ color: "#013144" }}>{stats.total || 0}</p>
              </div>
              <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-[10px] text-gray-400">Completados 24 h</p>
                <p className="text-lg font-extrabold" style={{ color: "#013144" }}>{stats.completed_last_24h || 0}</p>
              </div>
              <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-[10px] text-gray-400">Errores</p>
                <p className="text-lg font-extrabold" style={{ color: (byStatus.error || 0) > 0 ? "#DC2626" : "#013144" }}>{byStatus.error || 0}</p>
              </div>
              <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
                <p className="text-[10px] text-gray-400 flex items-center gap-1"><Clock className="w-3 h-3" /> Tiempo medio</p>
                <p className="text-lg font-extrabold" style={{ color: "#013144" }}>{fmtDuration(stats.avg_duration_ms)}</p>
              </div>
            </div>
            <p className="text-[11px] text-gray-400 mt-2">
              En cola {byStatus.en_cola || 0} · Procesando {byStatus.procesando || 0} · Completados {byStatus.completado || 0} · Cancelados {byStatus.cancelado || 0}
            </p>
          </div>

          <div className="mt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Costo por trabajo</p>
            {costSamples.length ? (
              <p className="text-xs text-gray-700">Últimos registros: {costSamples.slice(0, 4).join(" · ")}</p>
            ) : (
              <p className="text-xs text-gray-500 flex items-start gap-1.5">
                <Activity className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                Sin costo numérico reportado. El motor Base44 no expone el costo por generación: se registra la nota de consumo, no un importe supuesto.
              </p>
            )}
          </div>

          {!!(stats.errors || []).length && (
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Últimos errores</p>
              <div className="space-y-1.5">
                {stats.errors.map((e) => (
                  <div key={e.job_id} className="rounded-lg px-2.5 py-2" style={{ backgroundColor: "#FEF2F2" }}>
                    <p className="text-[11px] font-bold text-red-700 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      {e.operation || "operación"} · {e.provider || "motor"}
                    </p>
                    <p className="text-[11px] text-red-600 leading-snug">{e.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[10px] text-gray-400 mt-4 leading-snug">
            Las credenciales se guardan solo en el backend (secretos). El proveedor activo se cambia en el registro de configuración del motor visual; aquí solo se ajustan modelo y límites.
          </p>
        </>
      )}
    </div>

    <Link
      to="/visual-studio/diagnostico"
      className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold hover:underline"
      style={{ color: "#013144" }}
    >
      <Microscope className="w-3.5 h-3.5" /> Diagnóstico de máscara (sin créditos)
    </Link>

    {data?.replicate && (
      <div className="mt-4">
        <ReplicateMotorCard replicate={data.replicate} provider={data.provider} onRefresh={load} />
      </div>
    )}

    <div className="mt-4">
      <ConsumoGlobalPanel />
    </div>
    </>
  );
}
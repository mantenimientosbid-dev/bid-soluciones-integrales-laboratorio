import React from "react";
import { Boxes, CheckCircle2, XCircle, AlertTriangle, Plug } from "lucide-react";
import ReplicateLimitsForm from "./ReplicateLimitsForm";
import ReplicateValidacionPanel from "./ReplicateValidacionPanel";

const CONNECTION_LABEL = {
  ok: "Conectado",
  no_configurado: "Sin configurar",
  sin_respuesta: "Sin respuesta",
  credencial_invalida: "Token inválido",
};

const PROVIDER_LABEL = {
  base44_native: "Base44 nativo",
  comfyui_self_hosted: "ComfyUI autohospedado",
  replicate_api: "Replicate API",
};

const OPERATION_LABEL = { remove: "Eliminar", finish: "Acabados", construct: "Construir", repair: "Reparar" };

const money = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? `$${n.toFixed(4)} USD` : "—";
};

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-gray-100 last:border-0">
      <span className="text-xs text-gray-500">{label}</span>
      <span className="text-xs font-semibold text-gray-800 text-right">{children}</span>
    </div>
  );
}

export default function ReplicateMotorCard({ replicate, provider, onRefresh }) {
  if (!replicate) return null;

  const stats = replicate.stats || {};
  const month = replicate.month || {};
  const connection = replicate.connection || {};
  const connected = connection.status === "ok";

  return (
    <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Boxes className="w-4 h-4 text-gray-400" />
          <h2 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Replicate API</h2>
        </div>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full"
          style={
            replicate.active
              ? { backgroundColor: "#DCFCE7", color: "#15803D" }
              : { backgroundColor: "#F1F5F9", color: "#475569" }
          }
        >
          {replicate.active ? "Motor activo" : "Preparado, no activo"}
        </span>
      </div>

      <Row label="Estado de conexión">
        <span className="flex items-center gap-1.5 justify-end">
          <Plug className="w-3.5 h-3.5 text-gray-400" />
          {CONNECTION_LABEL[connection.status] || connection.status || "—"}
        </span>
      </Row>
      <Row label="Token configurado">
        {replicate.configured ? (
          <span className="flex items-center gap-1 justify-end" style={{ color: "#15803D" }}>
            <CheckCircle2 className="w-3.5 h-3.5" /> Sí, guardado en el backend
          </span>
        ) : (
          <span className="flex items-center gap-1 justify-end" style={{ color: "#B45309" }}>
            <XCircle className="w-3.5 h-3.5" /> Falta REPLICATE_API_TOKEN
          </span>
        )}
      </Row>
      <Row label="Modelo para Eliminar">{replicate.model}</Row>
      <Row label="Versión fijada">
        <span className="break-all text-[10px] font-mono">{replicate.version}</span>
      </Row>
      <Row label="Operaciones compatibles">
        {(replicate.operations || []).map((op) => OPERATION_LABEL[op] || op).join(", ") || "—"}
      </Row>
      <Row label="Polaridad de máscara">
        {replicate.mask_polarity === "black_is_hole" ? "Negro = reconstruir" : "Blanco = reconstruir"}
      </Row>

      {!replicate.active && (
        <p className="text-[11px] leading-snug text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-2 mt-2">
          El motor activo es {PROVIDER_LABEL[provider] || provider}. Replicate queda listo pero no recibe trabajos
          hasta que se cambie el proveedor en el registro de configuración del motor visual.
        </p>
      )}

      <div className="mt-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Trabajos y consumo</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { label: "Enviados", value: stats.sent || 0 },
            { label: "Completados", value: stats.completed || 0 },
            { label: "Fallos", value: stats.failed || 0, danger: (stats.failed || 0) > 0 },
            { label: "En curso", value: stats.running || 0 },
          ].map((item) => (
            <div key={item.label} className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
              <p className="text-[10px] text-gray-400">{item.label}</p>
              <p className="text-lg font-extrabold" style={{ color: item.danger ? "#DC2626" : "#013144" }}>{item.value}</p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
            <p className="text-[10px] text-gray-400">GPU facturable acumulada</p>
            <p className="text-sm font-extrabold" style={{ color: "#013144" }}>{stats.gpu_seconds || 0} s</p>
          </div>
          <div className="rounded-lg p-2.5" style={{ backgroundColor: "#F8FAFC" }}>
            <p className="text-[10px] text-gray-400">Costo estimado (no real)</p>
            <p className="text-sm font-extrabold" style={{ color: "#013144" }}>{money(stats.estimate_usd)}</p>
          </div>
        </div>
        <p className="text-[11px] text-gray-500 mt-2">
          Este mes: {month.jobs || 0} trabajo(s) · {month.gpu_seconds || 0} s de GPU · estimado {money(month.estimate_usd)}.
          {Number(stats.real_usd) > 0
            ? ` Costo reportado por el proveedor: ${money(stats.real_usd)}.`
            : " Replicate no devuelve un importe por predicción: el costo se estima con los segundos de cómputo."}
        </p>
      </div>

      <ReplicateLimitsForm replicate={replicate} onSaved={onRefresh} />

      <ReplicateValidacionPanel />

      <div className="mt-4 rounded-lg p-3" style={{ backgroundColor: "#F8FAFC" }}>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Privacidad y archivos</p>
        <ul className="text-[11px] text-gray-600 leading-snug space-y-1 list-disc pl-4">
          <li>{replicate.privacy?.transfer}</li>
          <li>{replicate.privacy?.input_retention}</li>
          <li>{replicate.privacy?.output}</li>
          <li>{replicate.privacy?.logs}</li>
          <li>{replicate.privacy?.billing}</li>
        </ul>
      </div>

      <p className="text-[10px] text-gray-400 mt-3 leading-snug flex items-start gap-1.5">
        <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
        La eliminación de muros no está validada: depende de la primera prueba real con máscara.
      </p>
    </div>
  );
}
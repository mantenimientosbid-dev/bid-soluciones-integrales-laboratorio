import React from "react";
import { CheckCircle2, XCircle } from "lucide-react";

const fmt = (iso) => (iso
  ? new Date(iso).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })
  : "—");

export default function DiagnosticoLista({ jobs, selectedId, onSelect }) {
  if (!jobs.length) {
    return <p className="text-sm text-gray-500">Todavía no hay generaciones de Eliminar.</p>;
  }

  return (
    <div className="space-y-1.5">
      {jobs.map((job) => {
        const active = job.id === selectedId;
        const ok = job.status === "completado";
        return (
          <button
            key={job.id}
            type="button"
            onClick={() => onSelect(job.id)}
            className={`w-full text-left rounded-xl border px-3 py-2 transition-colors ${
              active ? "border-[#013144] bg-[#F1F5F9]" : "border-gray-200 bg-white hover:bg-gray-50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                {ok
                  ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  : <XCircle className="w-3.5 h-3.5 text-red-500" />}
                {job.provider || "—"}
              </span>
              <span className="text-[10px] text-gray-400">{fmt(job.created_date)}</span>
            </div>
            <p className="text-[10px] text-gray-500 mt-0.5 truncate">
              {job.model || "modelo"} · {job.duration_ms ? `${(job.duration_ms / 1000).toFixed(1)} s` : "sin duración"}
            </p>
          </button>
        );
      })}
    </div>
  );
}
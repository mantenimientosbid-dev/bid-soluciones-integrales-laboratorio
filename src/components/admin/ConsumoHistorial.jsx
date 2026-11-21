import React from "react";

const fmt = (value) => Number(value || 0).toLocaleString("es-MX");
const usd = (value) => `$${Number(value || 0).toFixed(4)}`;

export default function ConsumoHistorial({ history }) {
  if (!history?.length) {
    return (
      <p className="text-[11px] text-gray-400 mt-1">
        Sin periodos anteriores registrados. El historial se llena al cerrar cada mes calendario.
      </p>
    );
  }

  return (
    <div className="space-y-1.5 mt-1">
      {history.map((row) => (
        <div
          key={row.key}
          className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2"
          style={{ backgroundColor: "#F8FAFC" }}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-gray-800 capitalize truncate">{row.label}</p>
            <p className="text-[10px] text-gray-400">{row.status}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] font-bold" style={{ color: "#013144" }}>
              {fmt(row.consumed)}{row.max ? ` / ${fmt(row.max)}` : ""}
            </p>
            <p className="text-[10px] text-gray-400">{usd(row.usd)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
import React from "react";

function Row({ label, value, bold, color, indent }) {
  return (
    <div className={`flex justify-between items-center py-2 ${bold ? "font-bold" : "font-medium"} ${indent ? "pl-4" : ""} border-b border-gray-50 last:border-0`}>
      <span className={`text-sm ${color || "text-gray-600"}`}>{label}</span>
      <span className={`text-sm tabular-nums ${color || (bold ? "text-gray-900" : "text-gray-700")}`}>{value}</span>
    </div>
  );
}

function pct(num, den) {
  if (!den || den === 0) return "0%";
  return `${Math.round((num / den) * 100)}%`;
}

const fmt = v => `$${Math.abs(Math.round(v)).toLocaleString("es-MX")}`;

export default function EstadoResultados({ ingresos, materiales, manoObra, gastosOp }) {
  const utilBruta = ingresos - materiales - manoObra;
  const utilNeta  = utilBruta - gastosOp;

  return (
    <div className="bg-white rounded-xl shadow-sm p-5 h-full">
      <h2 className="font-bold text-gray-800 text-base mb-4">Estado de Resultados</h2>
      <div className="space-y-0">
        <Row label="Ingresos" value={fmt(ingresos)} bold color="text-green-700" />
        <Row label="− Materiales" value={fmt(materiales)} indent color="text-red-500" />
        <Row label="− Mano de Obra" value={fmt(manoObra)} indent color="text-red-500" />
        <Row
          label={`= Utilidad Bruta · ${pct(utilBruta, ingresos)}`}
          value={fmt(utilBruta)}
          bold
          color={utilBruta >= 0 ? "text-blue-700" : "text-red-600"}
        />
        <Row label="− Gastos Operativos" value={fmt(gastosOp)} indent color="text-red-500" />
        <Row
          label={`= Utilidad Neta · ${pct(utilNeta, ingresos)}`}
          value={fmt(utilNeta)}
          bold
          color={utilNeta >= 0 ? "text-[#1E3A8A]" : "text-red-600"}
        />
      </div>
    </div>
  );
}
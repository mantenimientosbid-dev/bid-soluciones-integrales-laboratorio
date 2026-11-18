import React from "react";

export default function OpsKpiCard({ label, value, onClick, isActive }) {
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl p-5 shadow-sm transition-all ${onClick ? "cursor-pointer hover:shadow-md" : ""}`}
      style={{
        borderLeft: "4px solid #FFCC16",
        ...(isActive ? { borderColor: "#FFCC16", borderWidth: "2px", borderLeftWidth: "4px" } : {}),
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">{label}</p>
      <p className="text-3xl font-bold" style={{ color: "#013144" }}>{value}</p>
    </div>
  );
}
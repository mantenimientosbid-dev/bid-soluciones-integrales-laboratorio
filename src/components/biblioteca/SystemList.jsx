import React from "react";
import { Boxes, Layers, Plus } from "lucide-react";
import { statusStyle } from "@/lib/constructionSystems";

// Lista de sistemas constructivos: una fila por versión, agrupadas por familia.
export default function SystemList({ systems = [], legacy = [], selectedId, canManage, onSelect, onCreate }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          <Layers className="w-3.5 h-3.5" /> Biblioteca
        </p>
        {canManage && (
          <button
            type="button"
            onClick={onCreate}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-white"
            style={{ backgroundColor: "#013144" }}
          >
            <Plus className="w-3 h-3" /> Nuevo
          </button>
        )}
      </div>

      {systems.length === 0 && (
        <p className="text-[10px] text-gray-500">
          Todavía no hay sistemas versionados. Puedes crear uno nuevo o trabajar con la biblioteca heredada.
        </p>
      )}

      <div className="space-y-1">
        {systems.map((system) => {
          const st = statusStyle(system.status);
          const active = system.id === selectedId;
          return (
            <button
              key={system.id}
              type="button"
              onClick={() => onSelect(system.id)}
              className={`w-full text-left rounded-xl border px-2.5 py-2 transition-all ${active ? "border-[#013144] bg-[#013144]/5" : "border-gray-200 bg-white hover:bg-gray-50"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-gray-800 truncate">{system.name}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-bold shrink-0" style={{ color: st.color, backgroundColor: st.bg }}>
                  {st.label}
                </span>
              </div>
              <p className="text-[9px] text-gray-500 mt-0.5">
                {system.family_key} · v{system.version} · {system.stages_count || 0} etapas · {system.elements_count || 0} elementos
              </p>
            </button>
          );
        })}
      </div>

      {legacy.length > 0 && (
        <div className="pt-1 border-t border-gray-100">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mt-2 mb-1">
            <Boxes className="w-3 h-3" /> Biblioteca heredada
          </p>
          <div className="space-y-1">
            {legacy.map((item) => (
              <div key={item.system_key} className="rounded-lg border border-gray-200 px-2 py-1.5">
                <p className="text-[10px] font-bold text-gray-700">{item.system_label}</p>
                <p className="text-[9px] text-gray-500">{item.system_key} · {item.stages} etapas sin versión</p>
                {item.versioned_system && (
                  <p className="text-[9px] font-bold text-emerald-700 mt-0.5">
                    Ya existe versión publicada: v{item.versioned_system.version}
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="text-[9px] leading-snug text-gray-400 mt-1.5">
            Estas etapas siguen funcionando como hasta ahora. Al versionar un sistema nuevo, las secuencias nuevas lo usan a él.
          </p>
        </div>
      )}
    </div>
  );
}
import React, { useState } from "react";
import { Plus, X, Check } from "lucide-react";
import { MATERIAL_PRESETS, colorForMaterial } from "@/lib/visualStudio";

// Selector visual de materiales y acabados. Cada material seleccionado se
// guarda con su color para enviarlo al motor de imágenes y a la propuesta.
export default function MaterialPicker({ selected = [], onToggle, onAddCustom }) {
  const [group, setGroup] = useState(MATERIAL_PRESETS[0].group);
  const [customName, setCustomName] = useState("");
  const [customColor, setCustomColor] = useState("#D9D9D9");

  const items = MATERIAL_PRESETS.find((g) => g.group === group)?.items || [];
  const isSelected = (name) => selected.some((m) => m.name === name);

  const addCustom = () => {
    const name = customName.trim();
    if (!name) return;
    onAddCustom({ name, color_hex: customColor, finish: "" });
    setCustomName("");
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {MATERIAL_PRESETS.map((g) => (
          <button
            key={g.group}
            type="button"
            onClick={() => setGroup(g.group)}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold border ${group === g.group ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
          >
            {g.group}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {items.map((name) => {
          const active = isSelected(name);
          return (
            <button
              key={name}
              type="button"
              onClick={() => onToggle({ name, color_hex: colorForMaterial(name), finish: "" })}
              className={`flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full border text-[11px] font-semibold ${active ? "border-[#013144] bg-[#013144]/5 text-[#013144]" : "border-gray-200 text-gray-600"}`}
            >
              <span className="w-4 h-4 rounded-full border border-black/10" style={{ backgroundColor: colorForMaterial(name) }} />
              {name}
              {active && <Check className="w-3 h-3" />}
            </button>
          );
        })}
      </div>

      {!!selected.length && (
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-gray-100">
          {selected.map((m) => (
            <span key={m.name} className="flex items-center gap-1 pl-1.5 pr-1 py-1 rounded-full bg-gray-100 text-[11px] font-semibold text-gray-700">
              <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: m.color_hex || "#9CA3AF" }} />
              {m.name}
              <button type="button" onClick={() => onToggle(m)} className="p-0.5 text-gray-400 hover:text-red-500">
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={customColor}
          onChange={(e) => setCustomColor(e.target.value)}
          className="w-9 h-9 rounded-lg border border-gray-200 bg-white p-0.5"
          aria-label="Color personalizado"
        />
        <input
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder="Otro material o acabado"
          className="flex-1 h-9 px-3 rounded-lg border border-gray-200 text-xs"
        />
        <button
          type="button"
          onClick={addCustom}
          className="h-9 px-2.5 rounded-lg text-white text-xs font-bold flex items-center gap-1"
          style={{ backgroundColor: "#013144" }}
        >
          <Plus className="w-3.5 h-3.5" /> Añadir
        </button>
      </div>
    </div>
  );
}
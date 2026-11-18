import React, { useState } from "react";
import { Home, Building2, X, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const propertyTypes = [
  { value: "casa", label: "🏠 Casa" },
  { value: "departamento", label: "🏢 Depa" },
  { value: "oficina", label: "🏬 Oficina" },
  { value: "otro", label: "📍 Otro" },
];

export default function SavePropertyPrompt({ address, onSave, onDismiss }) {
  const [name, setName] = useState("");
  const [type, setType] = useState("casa");

  return (
    <div className="mt-3 bg-blue-50 border border-blue-200 rounded-2xl p-4">
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-sm font-semibold text-[#1E3A8A]">¿Guardar esta dirección?</p>
          <p className="text-xs text-blue-600 mt-0.5 truncate max-w-[220px]">{address}</p>
        </div>
        <button onClick={onDismiss} className="p-1 hover:bg-blue-100 rounded-lg">
          <X className="w-4 h-4 text-blue-400" />
        </button>
      </div>

      <Input
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder='Ej: Mi Casa, Casa de mi hija...'
        className="rounded-xl bg-white mb-3 text-sm"
      />

      <div className="flex gap-2 mb-3 flex-wrap">
        {propertyTypes.map(t => (
          <button
            key={t.value}
            onClick={() => setType(t.value)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
              type === t.value
                ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                : "bg-white text-gray-600 border-gray-200 hover:border-blue-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Button
        onClick={() => onSave(name, type)}
        disabled={!name.trim()}
        className="w-full bg-[#1E3A8A] hover:bg-[#162d6e] text-white rounded-xl h-9 text-sm font-semibold"
      >
        <Check className="w-4 h-4 mr-1" /> Guardar propiedad
      </Button>
    </div>
  );
}
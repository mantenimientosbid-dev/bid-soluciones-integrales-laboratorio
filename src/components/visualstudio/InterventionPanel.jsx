import React from "react";
import { Sparkles, Loader2, Wand2, AlertTriangle, Ruler } from "lucide-react";
import { OPERATION_LABELS, OPERATION_HINTS } from "@/lib/visualStudio";
import MaterialPicker from "./MaterialPicker";

const OPERATIONS = ["remove", "finish", "construct", "repair"];

// Panel de intervención: tipo de trabajo, materiales, medidas, instrucciones
// para BIDAI y el botón de generación.
export default function InterventionPanel({
  operation, setOperation,
  instructions, setInstructions,
  materials, setMaterials,
  measurements, setMeasurements,
  preserve, setPreserve,
  onBidai, bidaiLoading, bidaiHints = [],
  onGenerate, generating, canGenerate, error, hasRegions,
}) {
  const toggleMaterial = (mat) => {
    setMaterials((prev) => {
      const exists = prev.some((m) => m.name === mat.name);
      return exists ? prev.filter((m) => m.name !== mat.name) : [...prev, mat];
    });
  };

  const setMeasure = (key, value) => {
    setMeasurements((prev) => ({ ...prev, [key]: value === "" ? 0 : Number(value) }));
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Modo de intervención</p>
        <div className="grid grid-cols-2 gap-1.5">
          {OPERATIONS.map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => setOperation(op)}
              className={`py-2 px-2 rounded-xl text-[11px] font-bold border text-left leading-tight ${operation === op ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
            >
              {OPERATION_LABELS[op]}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-gray-400 mt-1.5">{OPERATION_HINTS[operation]}</p>
        {operation === "remove" && (
          <div className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-1.5 space-y-1.5">
            <p>
              El motor de Eliminar trabaja solo con la máscara: <strong>no lee la instrucción ni agrega elementos</strong>.
              Borra el área marcada y reconstruye lo que queda detrás.
            </p>
            <p>
              Si además de quitar quieres poner algo (un muro de tablaroca, por ejemplo), usa Construir:
              ese motor sí recibe la instrucción y los materiales.
            </p>
            <button
              type="button"
              onClick={() => setOperation("construct")}
              className="w-full py-1.5 rounded-lg text-white font-bold text-[10px]"
              style={{ backgroundColor: "#013144" }}
            >
              Cambiar a Construir
            </button>
          </div>
        )}
        <p className="text-[10px] text-gray-400 mt-1.5">
          La marca cubre solo lo que dibujaste. Cubre toda la superficie con Pincel o Polígono: un trazo delgado
          se reconstruye como una línea y la foto parece no cambiar.
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Instrucción para BIDAI</p>
          <button
            type="button"
            onClick={onBidai}
            disabled={bidaiLoading || !instructions.trim()}
            className="flex items-center gap-1 text-[11px] font-bold text-[#013144] disabled:opacity-40"
          >
            {bidaiLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
            Interpretar
          </button>
        </div>
        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          rows={3}
          placeholder="Ej. Construye una barda de dos metros en el área marcada, con acabado de concreto aparente."
          className="w-full rounded-xl border border-gray-200 p-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#013144]/20"
        />
        {!!bidaiHints.length && (
          <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5">
            <p className="flex items-center gap-1 text-[11px] font-bold text-amber-700 mb-1">
              <AlertTriangle className="w-3 h-3" /> Datos que faltan
            </p>
            <ul className="text-[11px] text-amber-800 space-y-0.5 list-disc pl-4">
              {bidaiHints.map((h) => <li key={h}>{h}</li>)}
            </ul>
          </div>
        )}
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">Materiales y acabados</p>
        <MaterialPicker
          selected={materials}
          onToggle={toggleMaterial}
          onAddCustom={(m) => setMaterials((prev) => [...prev, m])}
        />
      </div>

      <div>
        <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
          <Ruler className="w-3 h-3" /> Medidas declaradas (m)
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          <input type="number" min="0" step="0.1" value={measurements.width_m || ""} onChange={(e) => setMeasure("width_m", e.target.value)} placeholder="Ancho" className="h-9 px-2 rounded-lg border border-gray-200 text-xs" />
          <input type="number" min="0" step="0.1" value={measurements.height_m || ""} onChange={(e) => setMeasure("height_m", e.target.value)} placeholder="Alto" className="h-9 px-2 rounded-lg border border-gray-200 text-xs" />
          <input type="number" min="0" step="0.1" value={measurements.depth_m || ""} onChange={(e) => setMeasure("depth_m", e.target.value)} placeholder="Prof." className="h-9 px-2 rounded-lg border border-gray-200 text-xs" />
        </div>
        <p className="text-[10px] text-gray-400 mt-1">Si no las tienes, se marcan como pendientes de levantamiento técnico.</p>
      </div>

      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1.5">Elementos que deben conservarse</p>
        <input
          value={preserve}
          onChange={(e) => setPreserve(e.target.value)}
          placeholder="Ej. ventana, árbol, piso existente"
          className="w-full h-9 px-3 rounded-lg border border-gray-200 text-xs"
        />
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[11px] text-red-700">{error}</div>
      )}

      <button
        type="button"
        onClick={onGenerate}
        disabled={!canGenerate || generating}
        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-50"
        style={{ backgroundColor: "#013144" }}
      >
        {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
        {generating ? "Generando visualización…" : "Generar visualización"}
      </button>
      {!hasRegions && (
        <p className="text-[10px] text-gray-400 text-center -mt-1">Marca al menos una zona sobre la fotografía para generar.</p>
      )}
    </div>
  );
}
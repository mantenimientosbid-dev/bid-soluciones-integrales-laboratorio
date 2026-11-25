import React from "react";
import { RotateCcw } from "lucide-react";
import { getObjectGuide } from "@/lib/visualObjectGuides";
import { isObjectRegion, objectTypologyFromRegion } from "@/lib/visualObjectPlacement";
import VisualTypologyCatalog from "./VisualTypologyCatalog";
import useConstructionTypologies from "./configurador/useConstructionTypologies";

export default function ObjectPlacementToolbar({
  selectedRegion, onAdd, onTransform, onConfigure, configuring = false, showSelectedControls = true,
}) {
  const { data, isLoading, isError, refetch } = useConstructionTypologies();
  const selectedKey = isObjectRegion(selectedRegion) ? objectTypologyFromRegion(selectedRegion) : "";
  const selectedLabel = data?.find(({ key }) => key === selectedKey)?.label || getObjectGuide(selectedKey).label;
  const transformButton = "min-h-11 rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs font-semibold text-[#013144] hover:bg-[#E8F1F5]";

  return (
    <section id="bid-photo-object-tools" aria-label="Biblioteca visual" className="space-y-3 rounded-2xl border border-[#A4CDD8] bg-white p-3">
      {selectedKey && showSelectedControls && (
        <div className="space-y-2 border-b border-[#D5E6E9] pb-3">
          <p className="text-sm font-bold text-[#013144]">{selectedLabel}</p>
          <p className="text-xs text-gray-600">Arrastra la guía para moverla o usa sus esquinas para ajustar la forma.</p>
          {onTransform && (
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" className={transformButton} onClick={() => onTransform({ scaleX: .85 })} aria-label="Reducir ancho">Ancho −</button>
              <button type="button" className={transformButton} onClick={() => onTransform({ scaleX: 1.15 })} aria-label="Aumentar ancho">Ancho +</button>
              <button type="button" className={transformButton} onClick={() => onTransform({ degrees: 15 })} aria-label="Girar a la derecha"><RotateCcw aria-hidden="true" className="inline h-3.5 w-3.5 -scale-x-100" /> Girar</button>
              <button type="button" className={transformButton} onClick={() => onTransform({ scaleY: .85 })} aria-label="Reducir alto">Alto −</button>
              <button type="button" className={transformButton} onClick={() => onTransform({ scaleY: 1.15 })} aria-label="Aumentar alto">Alto +</button>
              <button type="button" className={transformButton} onClick={() => onTransform({ degrees: -15 })} aria-label="Girar a la izquierda"><RotateCcw aria-hidden="true" className="inline h-3.5 w-3.5" /> Girar</button>
            </div>
          )}
          {onConfigure && (
            <button type="button" disabled={configuring} onClick={onConfigure} className="min-h-11 w-full rounded-xl bg-[#E8F1F5] px-3 py-2 text-xs font-bold text-[#013144] disabled:opacity-50">
              {configuring ? "Guardando…" : "Editar propiedades"}
            </button>
          )}
        </div>
      )}
      <div>
        <h2 className="text-sm font-extrabold text-[#013144]">Biblioteca visual</h2>
        <p className="mt-1 text-xs text-gray-600">Elige una tarjeta para colocar su guía conceptual sobre la foto. No necesitas medidas para comenzar.</p>
      </div>
      <VisualTypologyCatalog rows={data} isLoading={isLoading} isError={isError} retry={refetch} selectedKey={selectedKey} onPlace={onAdd} />
    </section>
  );
}

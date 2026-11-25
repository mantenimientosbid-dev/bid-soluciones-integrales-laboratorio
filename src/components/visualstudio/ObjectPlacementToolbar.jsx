import React from "react";
import { getObjectGuide } from "@/lib/visualObjectGuides";
import { isObjectRegion, objectTypologyFromRegion } from "@/lib/visualObjectPlacement";
import VisualTypologyCatalog from "./VisualTypologyCatalog";
import useConstructionTypologies from "./configurador/useConstructionTypologies";

export default function ObjectPlacementToolbar({
  selectedRegion, onAdd, onConfigure, configuring = false, showSelectedControls = true,
}) {
  const { data, isLoading, isError, refetch } = useConstructionTypologies();
  const selectedKey = isObjectRegion(selectedRegion) ? objectTypologyFromRegion(selectedRegion) : "";
  const selectedLabel = data?.find(({ key }) => key === selectedKey)?.label || getObjectGuide(selectedKey).label;
  return (
    <section id="bid-photo-object-tools" aria-label="Biblioteca visual" className="space-y-3 rounded-2xl border border-[#A4CDD8] bg-white p-3">
      {selectedKey && showSelectedControls && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D5E6E9] pb-3">
          <p className="text-sm font-bold text-[#013144]">{selectedLabel}</p>
          {onConfigure && (
            <button type="button" disabled={configuring} onClick={onConfigure} className="min-h-11 rounded-xl bg-[#E8F1F5] px-3 py-2 text-xs font-bold text-[#013144] disabled:opacity-50">
              {configuring ? "Guardando…" : "Editar propiedades"}
            </button>
          )}
        </div>
      )}
      <div>
        <h2 className="text-sm font-extrabold text-[#013144]">Biblioteca visual</h2>
        <p className="mt-1 text-xs text-gray-600">Elige un objeto para colocarlo sobre la foto. No necesitas medidas para comenzar.</p>
      </div>
      <VisualTypologyCatalog rows={data} isLoading={isLoading} isError={isError} retry={refetch} selectedKey={selectedKey} onPlace={onAdd} />
    </section>
  );
}

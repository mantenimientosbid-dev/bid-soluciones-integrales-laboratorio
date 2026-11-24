import React, { useState } from "react";
import { Plus, RotateCcw, RotateCw } from "lucide-react";
import TypologyPicker from "./configurador/TypologyPicker";
import { isObjectRegion, objectTypologyFromRegion } from "@/lib/visualObjectPlacement";
import { hasUnsavedPhotoGeometry } from "../../../base44/shared/sceneEngine/photoObjects.js";

const control = "min-h-11 px-2 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-[#013144] disabled:opacity-40";

export default function ObjectPlacementToolbar({
  regions, selectedIndex, onSelect, onAdd, onTransform, onConfigure, disabled,
}) {
  const [typology, setTypology] = useState("");
  const objects = regions.map((region, index) => ({ region, index })).filter(({ region }) => isObjectRegion(region));
  const selected = objects.find(({ index }) => index === selectedIndex);

  return (
    <section id="bid-photo-object-tools" className="space-y-3 rounded-2xl border border-[#A4CDD8] bg-white p-3">
      <h2 className="text-sm font-extrabold text-[#013144]">Agregar elemento</h2>
      <p className="text-xs text-gray-600">No necesitas medidas para comenzar.</p>
      <TypologyPicker value={typology} onChange={setTypology} disabled={disabled} />
      <button type="button" disabled={disabled || !typology} onClick={() => onAdd(typology)}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#013144] px-3 text-sm font-bold text-white disabled:opacity-40">
        <Plus className="h-4 w-4" /> Colocar sobre la foto
      </button>

      {!!objects.length && (
        <label className="block space-y-1 text-xs font-semibold text-[#013144]">
          <span>Objeto en la fotografía</span>
          <select value={selected ? selectedIndex : ""} onChange={(event) => onSelect(event.target.value === "" ? -1 : Number(event.target.value))}
            disabled={disabled} className={`${control} w-full`}>
            <option value="">Seleccionar objeto</option>
            {objects.map(({ region, index }, order) => (
              <option key={region.photoObjectId || region.id || index} value={index}>
                {order + 1}. {region.objectLabel || objectTypologyFromRegion(region).replaceAll("_", " ")}
                {hasUnsavedPhotoGeometry(region) ? " · cambios sin guardar" : ""}
              </option>
            ))}
          </select>
        </label>
      )}

      {selected && (
        <>
          <p className="text-xs text-gray-600">Arrastra el objeto, sus esquinas o el control circular sobre la foto.</p>
          <div className="grid grid-cols-3 gap-1.5" aria-label="Transformar objeto" role="group">
            <button type="button" disabled={disabled} className={control} onClick={() => onTransform({ scaleX: 0.85 })} aria-label="Reducir ancho">Ancho −</button>
            <button type="button" disabled={disabled} className={control} onClick={() => onTransform({ scaleX: 1.15 })} aria-label="Aumentar ancho">Ancho +</button>
            <button type="button" disabled={disabled} className={control} onClick={() => onTransform({ degrees: 15 })} aria-label="Girar 15 grados a la derecha">
              <RotateCw className="inline h-4 w-4" /> 15°
            </button>
            <button type="button" disabled={disabled} className={control} onClick={() => onTransform({ scaleY: 0.85 })} aria-label="Reducir alto">Alto −</button>
            <button type="button" disabled={disabled} className={control} onClick={() => onTransform({ scaleY: 1.15 })} aria-label="Aumentar alto">Alto +</button>
            <button type="button" disabled={disabled} className={control} onClick={() => onTransform({ degrees: -15 })} aria-label="Girar 15 grados a la izquierda">
              <RotateCcw className="inline h-4 w-4" /> 15°
            </button>
          </div>
          <button type="button" disabled={disabled} onClick={onConfigure}
            className="min-h-11 w-full rounded-xl bg-[#E8F1F5] px-3 text-sm font-bold text-[#013144] disabled:opacity-50">
            {selected.region.elementId ? "Editar y guardar elemento" : "Configurar y guardar elemento"}
          </button>
        </>
      )}
    </section>
  );
}

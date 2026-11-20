import React, { useRef } from "react";
import { Camera, Upload, Loader2, ImageIcon } from "lucide-react";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";

// Fotografías originales de la sesión (múltiples ángulos). El archivo original
// se conserva sin modificaciones: el editor nunca lo sobrescribe. Los archivos
// son privados: cada miniatura se muestra con una URL firmada temporal.
export default function SourceStrip({ images, activeId, onSelect, onAdd, uploading }) {
  const cameraRef = useRef(null);
  const uploadRef = useRef(null);
  const { map } = useVisualFiles(images.map((img) => ({ kind: "source", id: img.id })));

  const pick = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) onAdd(files);
    e.target.value = "";
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Fotografías de la zona</p>
        {uploading && <span className="flex items-center gap-1 text-[11px] text-gray-500"><Loader2 className="w-3 h-3 animate-spin" /> Subiendo</span>}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {images.map((img) => (
          <button
            key={img.id}
            type="button"
            onClick={() => onSelect(img)}
            className={`relative shrink-0 w-20 h-20 rounded-xl overflow-hidden border-2 transition-all ${activeId === img.id ? "border-[#013144]" : "border-transparent"}`}
            title={img.angle_label || "Fotografía original"}
          >
            <img src={pickFile(map, "source", img.id, img.file_url)} alt={img.angle_label || "Fotografía"} className="w-full h-full object-cover" />
          </button>
        ))}

        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          className="shrink-0 w-20 h-20 rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1 text-gray-500 hover:border-[#013144] hover:text-[#013144]"
        >
          <Camera className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Cámara</span>
        </button>
        <button
          type="button"
          onClick={() => uploadRef.current?.click()}
          className="shrink-0 w-20 h-20 rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1 text-gray-500 hover:border-[#013144] hover:text-[#013144]"
        >
          <Upload className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Subir</span>
        </button>
      </div>

      {!images.length && (
        <p className="flex items-center gap-1.5 text-xs text-gray-400 mt-2">
          <ImageIcon className="w-3.5 h-3.5" /> Toma o sube al menos una fotografía para empezar.
        </p>
      )}

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" onChange={pick} className="hidden" />
      <input ref={uploadRef} type="file" accept="image/*" multiple onChange={pick} className="hidden" />
    </div>
  );
}
import React, { useRef } from "react";
import { Camera, Upload, CheckCircle2, Loader2, X } from "lucide-react";

export default function DocUploadField({ label, hint, doc, onUpload, onRemove, uploading }) {
  const camRef = useRef(null);
  const fileRef = useRef(null);

  return (
    <div className="rounded-xl border border-gray-200 p-3 bg-white">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-semibold" style={{ color: "#013144" }}>{label}</p>
        {hint && <span className="text-[10px] text-gray-400">{hint}</span>}
      </div>

      {doc ? (
        <div className="flex items-center gap-2 py-2">
          {doc.url && /\.(jpg|jpeg|png|webp|gif)$/i.test(doc.url) ? (
            <img src={doc.url} alt={doc.name} className="w-10 h-10 rounded-lg object-cover" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-green-600" />
          )}
          <span className="text-sm text-gray-700 font-medium truncate flex-1">{doc.name}</span>
          <button type="button" onClick={onRemove} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : uploading ? (
        <div className="flex items-center gap-2 text-sm text-gray-400 py-3 justify-center">
          <Loader2 className="w-4 h-4 animate-spin" /> Subiendo...
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => camRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-3.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
            style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
            <Camera className="w-4 h-4" /> Tomar foto
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-3.5 rounded-lg text-sm font-bold border-2 transition-colors hover:bg-gray-50"
            style={{ borderColor: "#013144", color: "#013144" }}>
            <Upload className="w-4 h-4" /> Subir archivo
          </button>
        </div>
      )}

      {/* Inputs ocultos */}
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={e => { onUpload(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden"
        onChange={e => { onUpload(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
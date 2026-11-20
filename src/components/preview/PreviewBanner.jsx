import React from "react";
import { Eye, ArrowLeft } from "lucide-react";
import { usePreview } from "@/lib/previewMode";

// Indicador fijo del modo vista previa. Se coloca arriba del bottom nav en móvil
// para no tapar encabezados ni la navegación de la app.
export default function PreviewBanner() {
  const { profile, isPreview, exitPreview } = usePreview();
  if (!isPreview) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 rounded-full shadow-lg"
      style={{
        bottom: 84,
        backgroundColor: "#013144",
        border: "1px solid rgba(255,204,22,0.6)",
        padding: "7px 10px",
        maxWidth: "calc(100vw - 24px)",
      }}
    >
      <Eye className="w-3.5 h-3.5 shrink-0" style={{ color: "#FFCC16" }} />
      <div className="min-w-0">
        <p className="truncate" style={{ fontSize: 11, fontWeight: 800, color: "#fff", lineHeight: 1.1 }}>
          Vista previa · {profile.label}
        </p>
        <p className="truncate" style={{ fontSize: 9.5, color: "rgba(255,255,255,0.65)", lineHeight: 1.2 }}>
          No valida permisos reales · acciones con tu cuenta admin
        </p>
      </div>
      <button
        type="button"
        onClick={exitPreview}
        className="flex items-center gap-1 rounded-full shrink-0"
        style={{ backgroundColor: "#FFCC16", color: "#013144", padding: "6px 10px", fontSize: 11, fontWeight: 800 }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Volver a Administrador
      </button>
    </div>
  );
}
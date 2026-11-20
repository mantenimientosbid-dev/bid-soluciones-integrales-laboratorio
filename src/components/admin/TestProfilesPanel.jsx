import React from "react";
import { ShieldCheck, HardHat, User, Wrench, ExternalLink, ArrowLeft, Info } from "lucide-react";
import { usePreview, PREVIEW_PROFILES } from "@/lib/previewMode";

const ICONS = { admin: ShieldCheck, arquitecto: HardHat, cliente: User, bider: Wrench };

// Selector funcional de perfiles: navega de inmediato a la interfaz existente
// de cada perfil. No cambia roles ni la sesión; solo cambia la vista.
export default function TestProfilesPanel({ onNavigate }) {
  const { profile, profileId, isPreview, startPreview, exitPreview } = usePreview();

  const open = (id) => {
    onNavigate?.();
    startPreview(id);
  };

  return (
    <div
      className="rounded-xl"
      style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", padding: 10 }}
    >
      <p className="flex items-center gap-2" style={{ fontSize: 10, letterSpacing: "0.08em", fontWeight: 700, color: "rgba(255,255,255,0.55)" }}>
        <ShieldCheck className="w-3.5 h-3.5" />
        PROBAR COMO
      </p>

      <div className="grid grid-cols-2 gap-1.5 mt-2">
        {PREVIEW_PROFILES.map((p) => {
          const Icon = ICONS[p.id] || User;
          const active = p.id === "admin" ? !isPreview : profileId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => open(p.id)}
              className="flex items-center gap-1.5 rounded-lg transition-all"
              style={{
                padding: "7px 8px",
                fontSize: 11,
                fontWeight: active ? 700 : 500,
                backgroundColor: active ? "#FFCC16" : "rgba(255,255,255,0.08)",
                color: active ? "#013144" : "rgba(255,255,255,0.85)",
              }}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{p.label}</span>
            </button>
          );
        })}
      </div>

      {isPreview && (
        <>
          <p className="mt-2" style={{ fontSize: 10, lineHeight: 1.4, color: "rgba(255,255,255,0.7)" }}>
            Viendo: <strong style={{ color: "#FFCC16" }}>{profile.label}</strong> · {profile.view}
          </p>
          {profile.pending && (
            <p className="mt-1 flex items-start gap-1" style={{ fontSize: 10, lineHeight: 1.4, color: "rgba(255,255,255,0.55)" }}>
              <Info className="w-3 h-3 mt-0.5 shrink-0" />
              {profile.pending}
            </p>
          )}
          <button
            type="button"
            onClick={() => { onNavigate?.(); exitPreview(); }}
            className="flex items-center justify-center gap-1.5 w-full rounded-lg mt-2"
            style={{ padding: "7px 9px", fontSize: 11, fontWeight: 800, backgroundColor: "#FFCC16", color: "#013144" }}
          >
            <ArrowLeft className="w-3 h-3" />
            Volver a Administrador
          </button>
        </>
      )}

      <p className="mt-2" style={{ fontSize: 9.5, lineHeight: 1.4, color: "rgba(255,255,255,0.5)" }}>
        Vista previa: abre las pantallas reales con tu sesión. No cambia roles ni valida permisos.
      </p>

      <button
        type="button"
        onClick={() => { onNavigate?.(); window.open("/auth", "_blank", "noopener"); }}
        className="flex items-center justify-center gap-1.5 w-full rounded-lg mt-1.5"
        style={{ padding: "6px 9px", fontSize: 10.5, fontWeight: 700, backgroundColor: "rgba(255,255,255,0.12)", color: "#fff" }}
      >
        <ExternalLink className="w-3 h-3" />
        Prueba real (cuenta de testing)
      </button>
      <p className="mt-1" style={{ fontSize: 9, lineHeight: 1.35, color: "rgba(255,255,255,0.42)" }}>
        Ábrela en una ventana privada para no compartir la sesión administrativa.
      </p>
    </div>
  );
}
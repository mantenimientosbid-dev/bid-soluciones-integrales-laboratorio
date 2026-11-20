import React, { useState } from "react";
import { ShieldCheck, HardHat, User, Wrench, Play, X, LogOut, ChevronDown } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Selector de perfiles de prueba.
// NO cambia roles ni la sesión: la app no puede impersonar usuarios de forma
// segura. Muestra cómo entrar con una cuenta de prueba real y cómo regresar.
const PROFILES = [
  { id: "admin", label: "Administrador", icon: ShieldCheck, entry: "/admin/inicio" },
  { id: "arquitecto", label: "Arquitecto", icon: HardHat, entry: "/arquitecto" },
  { id: "cliente", label: "Cliente", icon: User, entry: "/" },
  { id: "bider", label: "Bider", icon: Wrench, entry: "/bider/dashboard" },
];

export default function TestProfilesPanel({ onNavigate }) {
  const [selected, setSelected] = useState("admin");
  const [showSteps, setShowSteps] = useState(false);
  const profile = PROFILES.find((p) => p.id === selected) || PROFILES[0];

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
        {PROFILES.map((p) => {
          const Icon = p.icon;
          const active = p.id === selected;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => { setSelected(p.id); setShowSteps(false); }}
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

      <div className="flex items-center justify-between mt-2 gap-2">
        <span className="truncate" style={{ fontSize: 11, color: "rgba(255,255,255,0.6)" }}>
          Perfil: <strong style={{ color: "#fff" }}>{profile.label}</strong>
        </span>
        <button
          type="button"
          onClick={() => setShowSteps((v) => !v)}
          className="flex items-center gap-1 rounded-lg shrink-0"
          style={{ padding: "5px 9px", fontSize: 11, fontWeight: 700, backgroundColor: "#FFCC16", color: "#013144" }}
        >
          {showSteps ? <X className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {showSteps ? "Cerrar" : "Iniciar prueba"}
        </button>
      </div>

      {showSteps && (
        <div className="mt-2 rounded-lg" style={{ backgroundColor: "rgba(0,0,0,0.25)", padding: 10 }}>
          <p className="flex items-center gap-1" style={{ fontSize: 11, fontWeight: 700, color: "#FFCC16" }}>
            <ChevronDown className="w-3 h-3" /> Cómo probar como {profile.label}
          </p>
          <ol style={{ fontSize: 11, lineHeight: 1.6, color: "rgba(255,255,255,0.8)", marginTop: 4, paddingLeft: 14, listStyle: "decimal" }}>
            <li>Abre una ventana privada o de incógnito.</li>
            <li>Entra a <strong>/auth</strong> con una cuenta registrada con el rol {profile.label}.</li>
            <li>Prueba el flujo; los permisos los aplica el servidor según esa cuenta.</li>
            <li>Empieza en <strong>{profile.entry}</strong>.</li>
          </ol>
          <p style={{ fontSize: 10, lineHeight: 1.5, color: "rgba(255,255,255,0.55)", marginTop: 6 }}>
            Desde aquí no se cambian roles ni se cambia la sesión. Tu sesión administrativa sigue abierta en esta ventana.
          </p>
          <button
            type="button"
            onClick={() => { onNavigate?.(); base44.auth.logout("/auth"); }}
            className="flex items-center gap-1.5 w-full rounded-lg mt-2"
            style={{ padding: "7px 9px", fontSize: 11, fontWeight: 700, backgroundColor: "rgba(255,255,255,0.12)", color: "#fff" }}
          >
            <LogOut className="w-3 h-3" />
            Regresar a la sesión administrativa
          </button>
        </div>
      )}
    </div>
  );
}
import React, { createContext, useContext, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";

// MODO VISTA PREVIA (solo interfaz).
// Estado en memoria de React: no se guarda en localStorage ni en la URL, y no
// participa en ninguna autorización. La sesión real del administrador NO cambia:
// las rutas se abren con los permisos reales de quien está conectado.
export const PREVIEW_PROFILES = [
  {
    id: "admin",
    label: "Administrador",
    route: "/admin/inicio",
    view: "Dashboard administrativo y navegación BID OS",
    pending: "",
  },
  {
    id: "arquitecto",
    label: "Arquitecto",
    route: "/arquitecto",
    view: "Dashboard de obra, proyectos y BID Visual Studio AI",
    pending: "",
  },
  {
    id: "cliente",
    label: "Cliente",
    route: "/Dashboard",
    view: "Portal del cliente: servicios, cotizaciones y pagos",
    pending: "Portal de propuestas visuales del cliente: pendiente de construir.",
  },
  {
    id: "bider",
    label: "Bider",
    route: "/bider/dashboard",
    view: "Dashboard del técnico: trabajos, seguimiento y ganancias",
    pending: "Referencias visuales de obra para el bider: pendiente de construir.",
  },
];

const PreviewContext = createContext(null);

export function PreviewProvider({ children }) {
  const [profileId, setProfileId] = useState(null);
  const navigate = useNavigate();

  const profile = PREVIEW_PROFILES.find((p) => p.id === profileId) || null;

  const startPreview = useCallback((id) => {
    const target = PREVIEW_PROFILES.find((p) => p.id === id);
    if (!target) return;
    setProfileId(id === "admin" ? null : id);
    navigate(target.route);
  }, [navigate]);

  const exitPreview = useCallback(() => {
    setProfileId(null);
    navigate("/admin/inicio");
  }, [navigate]);

  return (
    <PreviewContext.Provider value={{ profile, profileId, isPreview: !!profile, startPreview, exitPreview }}>
      {children}
    </PreviewContext.Provider>
  );
}

export function usePreview() {
  return useContext(PreviewContext) || {
    profile: null,
    profileId: null,
    isPreview: false,
    startPreview: () => {},
    exitPreview: () => {},
  };
}
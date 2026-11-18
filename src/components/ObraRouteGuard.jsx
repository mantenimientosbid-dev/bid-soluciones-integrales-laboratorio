import React from "react";
import { Navigate } from "react-router-dom";
import { useObraAccess } from "@/hooks/useObraAccess";

// Guard de ruta para bandejas restringidas de obra: SOLO admin y arquitecto.
// La verificación real es en backend (fail-closed); esto evita que técnicos/clientes
// vean o entren a /admin/trabajos-por-asignar y /OpsCalendar.
export default function ObraRouteGuard({ children }) {
  const { data, isLoading } = useObraAccess();

  if (isLoading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  if (!data?.canAccess) {
    return <Navigate to="/" replace />;
  }

  return children;
}
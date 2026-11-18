import React from "react";
import { useNavigate } from "react-router-dom";
import { Home } from "lucide-react";

export default function HomeButton({ variant = "dark", className = "" }) {
  const navigate = useNavigate();

  const styles = {
    dark: "bg-white/15 hover:bg-white/30 text-white border border-white/20",
    light: "bg-white hover:bg-gray-50 text-[#1E3A8A] border border-gray-200 shadow-sm",
  };

  return (
    <button
      onClick={() => navigate("/")}
      title="Ir al inicio"
      className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold transition-all active:scale-95 ${styles[variant]} ${className}`}
    >
      <Home className="w-4 h-4" />
      <span className="hidden sm:inline">Inicio</span>
    </button>
  );
}
import React, { useEffect, useState } from "react";
import { isDemoMode } from "@/lib/demoMode";

// Banner fijo + toast efímero visible solo en modo demo (?demo=1).
// No afecta el layout: es un elemento flotante no intrusivo.
export default function DemoBanner() {
  const [count, setCount] = useState(0);
  const [flash, setFlash] = useState(null);

  useEffect(() => {
    if (!isDemoMode()) return;
    const handler = (e) => {
      setCount((c) => c + 1);
      setFlash(e.detail?.label || "acción");
      window.clearTimeout(handler._t);
      handler._t = window.setTimeout(() => setFlash(null), 2600);
    };
    window.addEventListener("demo-blocked", handler);
    return () => window.removeEventListener("demo-blocked", handler);
  }, []);

  if (!isDemoMode()) return null;

  const exitDemo = () => {
    const u = new URL(window.location.href);
    u.searchParams.delete("demo");
    window.location.href = u.toString();
  };

  return (
    <>
      {/* Banner fijo abajo-centro */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-[9999] flex items-center gap-2 px-4 py-2 rounded-full shadow-lg pointer-events-auto"
        style={{ bottom: "70px", backgroundColor: "#013144", color: "#FFCC16", border: "2px solid #FFCC16" }}
      >
        <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ backgroundColor: "#FFCC16" }} />
        <span className="text-xs font-extrabold tracking-wide">MODO DEMO</span>
        <span className="text-[10px] font-medium" style={{ color: "rgba(255,255,255,0.7)" }}>· no se guardan cambios</span>
        {count > 0 && (
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: "rgba(255,204,22,0.2)", color: "#FFCC16" }}>
            {count}
          </span>
        )}
        <button onClick={exitDemo} className="text-[10px] font-bold underline ml-1" style={{ color: "rgba(255,255,255,0.8)" }}>
          Salir
        </button>
      </div>

      {/* Toast efímero de acción bloqueada */}
      {flash && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[9999] px-3 py-1.5 rounded-full text-xs font-semibold shadow-md transition-all"
          style={{ bottom: "110px", backgroundColor: "#FFCC16", color: "#013144" }}
        >
          Demo · simulado: {flash}
        </div>
      )}
    </>
  );
}
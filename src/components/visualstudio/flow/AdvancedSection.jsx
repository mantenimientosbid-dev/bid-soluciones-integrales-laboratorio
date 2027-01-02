import React, { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Lock, Settings2 } from "lucide-react";

// Edición constructiva avanzada: elementos manuales y detalle de planes.
// Solo se abre para perfiles autorizados; el backend valida el permiso real en
// cada escritura, esto solo evita ofrecer herramientas que no corresponden.
export default function AdvancedSection({ allowed, children, openRequest=0, id="bid-advanced-scene", title="Edición constructiva avanzada" }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (allowed && openRequest) setOpen(true); }, [allowed, openRequest]);

  return (
    <div id={id} className="rounded-2xl border border-gray-200 bg-white">
      <button
        type="button"
        onClick={() => allowed && setOpen((value) => !value)}
        disabled={!allowed}
        className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left disabled:cursor-default"
      >
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
          {allowed ? <Settings2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
          {title}
        </span>
        {allowed && (open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />)}
      </button>

      {!allowed && (
        <p className="px-4 pb-3 text-[10px] leading-snug text-gray-500">
          Disponible para administradores y responsables de obra. El flujo principal ya prepara la escena con lo que dibujaste.
        </p>
      )}

      {allowed && open && <div className="px-3 pb-3 space-y-3">{children}</div>}
    </div>
  );
}

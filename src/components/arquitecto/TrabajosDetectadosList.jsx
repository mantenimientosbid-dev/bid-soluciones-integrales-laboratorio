import React from "react";
import { Clock, Package, Users, Wrench, Layers } from "lucide-react";

const BID_NAVY = "#013144";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

// Muestra los TRABAJOS DETECTADOS por BIDAI (multi-concepto) en orden:
// trabajos -> proceso/tiempos -> materiales -> personal -> costos.
// Solo lectura; el editor editable (plano) va debajo en BidaiPropuestaEditor.
export default function TrabajosDetectadosList({ trabajos }) {
  if (!trabajos || trabajos.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Layers className="w-4 h-4" style={{ color: BID_NAVY }} />
        <p className="text-sm font-bold" style={{ color: BID_NAVY }}>
          Trabajos detectados ({trabajos.length})
        </p>
      </div>
      {trabajos.map((t, i) => (
        <div key={i} className="rounded-xl p-3" style={{ backgroundColor: "#F0F9FF", border: "1px solid #BAE6FD" }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded-full text-white" style={{ backgroundColor: BID_NAVY }}>#{i + 1}</span>
            <span className="text-sm font-bold flex-1" style={{ color: BID_NAVY }}>{t.title}</span>
            {t.especialidad && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>{t.especialidad}</span>
            )}
          </div>

          {/* Proceso / Etapas */}
          {t.stages?.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500 mb-1 flex items-center gap-1">
                <Wrench className="w-3 h-3" /> Proceso y tiempos
              </p>
              <div className="space-y-1">
                {t.stages.map((s, si) => (
                  <div key={si} className="text-xs pl-2 border-l-2" style={{ borderColor: "#7DD3FC" }}>
                    <span className="font-semibold" style={{ color: BID_NAVY }}>{s.name}</span>
                    {s.description && <p className="text-gray-600 text-[11px]">{s.description}</p>}
                    <p className="text-gray-400 text-[10px]">
                      {s.duration_days > 0 && `${s.duration_days} día(s)`}
                      {s.hours_estimated > 0 && ` · ${s.hours_estimated}h`}
                      {s.priority && ` · ${s.priority}`}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tiempo total */}
          {t.estimated_hours_total > 0 && (
            <div className="flex items-center gap-1 text-xs mb-2" style={{ color: BID_NAVY }}>
              <Clock className="w-3 h-3" /> <span className="font-semibold">Tiempo total: {t.estimated_hours_total}h</span>
            </div>
          )}

          {/* Materiales */}
          {t.materials?.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500 mb-1 flex items-center gap-1">
                <Package className="w-3 h-3" /> Materiales
              </p>
              <div className="flex flex-wrap gap-1">
                {t.materials.map((m, mi) => (
                  <span key={mi} className="text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
                    {m.quantity}× {m.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Personal */}
          {t.crew?.length > 0 && (
            <div className="mb-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500 mb-1 flex items-center gap-1">
                <Users className="w-3 h-3" /> Personal
              </p>
              <div className="flex flex-wrap gap-1">
                {t.crew.map((c, ci) => (
                  <span key={ci} className="text-[10px] px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>
                    {c.count}× {c.profile_label || c.specialty}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Costo mano de obra */}
          {t.suggested_labor_cost > 0 && (
            <div className="text-xs font-semibold" style={{ color: BID_NAVY }}>
              Mano de obra: {money(t.suggested_labor_cost)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
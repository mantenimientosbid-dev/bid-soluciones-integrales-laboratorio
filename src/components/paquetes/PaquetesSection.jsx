import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Check, Package, Tag } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 0 })}`;

const SEGMENTOS = [
  { value: "airbnb", label: "Airbnb", icon: "🏠" },
  { value: "casa_nueva", label: "Casa Nueva", icon: "✨" },
  { value: "renovacion_gradual", label: "Renovación", icon: "🔨" },
];

export default function PaquetesSection({ onSelectPackage, selectedPackageId }) {
  const [open, setOpen] = useState(false);
  const [segTab, setSegTab] = useState("airbnb");

  const { data: paquetes = [], isLoading } = useQuery({
    queryKey: ["paquetes-activos"],
    queryFn: () => base44.entities.Paquete.filter({ active: true }, "order_index", 50),
  });

  const filtered = paquetes.filter(p => p.segmento === segTab);

  return (
    <div className="mb-6">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-4 rounded-xl border-2 transition-all"
        style={{
          borderColor: open ? BID_NAVY : "#E5E7EB",
          backgroundColor: open ? "#F0F9FF" : "#fff",
        }}
      >
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5" style={{ color: BID_NAVY }} />
          <span className="font-bold text-sm" style={{ color: BID_NAVY }}>Ver paquetes cerrados</span>
          <span className="text-xs text-gray-400">— ahorra hasta $1,160</span>
        </div>
        <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
          {paquetes.length} paquetes
        </span>
      </button>

      {open && (
        <div className="mt-3">
          {/* Segmento tabs */}
          <div className="flex gap-2 mb-3">
            {SEGMENTOS.map(s => (
              <button
                key={s.value}
                onClick={() => setSegTab(s.value)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-all"
                style={{
                  backgroundColor: segTab === s.value ? BID_NAVY : "#fff",
                  color: segTab === s.value ? BID_GOLD : BID_NAVY,
                  border: `1px solid ${segTab === s.value ? BID_NAVY : "#E5E7EB"}`,
                }}
              >
                <span>{s.icon}</span> {s.label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" style={{ color: BID_NAVY }} /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-6 text-sm text-gray-400">No hay paquetes en este segmento.</div>
          ) : (
            <div className="space-y-3">
              {filtered.map(p => {
                const isSelected = selectedPackageId === p.id;
                return (
                  <div key={p.id} className="rounded-xl border-2 overflow-hidden transition-all"
                    style={{ borderColor: isSelected ? BID_GOLD : "#E5E7EB" }}>
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1">
                          <h4 className="font-bold text-sm" style={{ color: BID_NAVY }}>{p.name}</h4>
                          {p.description && <p className="text-xs text-gray-500 mt-1">{p.description}</p>}
                        </div>
                        {isSelected && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1"
                            style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>
                            <Check className="w-3 h-3" /> Seleccionado
                          </span>
                        )}
                      </div>

                      {/* Items */}
                      <ul className="mt-3 space-y-1">
                        {(p.items || []).map((it, i) => (
                          <li key={i} className="flex items-start gap-1.5 text-xs text-gray-600">
                            <Check className="w-3 h-3 mt-0.5 shrink-0" style={{ color: "#15803D" }} />
                            <span>
                              {it.service_name}
                              {it.quantity > 1 && ` x${it.quantity}`}
                              {it.price > 0 && <span className="text-gray-400"> · {money(it.price * it.quantity)}</span>}
                              {it.included_note && <span className="text-blue-600 font-medium"> ({it.included_note})</span>}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/* Pricing */}
                      <div className="mt-3 flex items-end justify-between pt-3 border-t" style={{ borderColor: "#F1F5F9" }}>
                        <div>
                          <p className="text-xs text-gray-400 line-through">Valor por separado: {money(p.valor_separado)}</p>
                          <p className="text-xs font-bold" style={{ color: "#15803D" }}>
                            <Tag className="w-3 h-3 inline mr-0.5" /> Ahorras {money(p.ahorro)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-gray-400">Precio paquete</p>
                          <p className="text-xl font-extrabold" style={{ color: BID_NAVY }}>{money(p.precio_paquete)}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => onSelectPackage(p)}
                        className="w-full mt-3 py-2.5 rounded-lg text-sm font-bold transition-all"
                        style={{
                          backgroundColor: isSelected ? "#DCFCE7" : BID_NAVY,
                          color: isSelected ? "#15803D" : BID_GOLD,
                        }}
                      >
                        {isSelected ? "✓ Paquete seleccionado" : "Seleccionar paquete"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[11px] text-gray-400 mt-3 text-center">
            Cada paquete incluye mano de obra completa, materiales básicos estándar, reporte fotográfico y garantía de 7 días.
            Materiales premium o equipos (que provee el cliente) se cotizan aparte. Precios en MXN.
          </p>
        </div>
      )}
    </div>
  );
}
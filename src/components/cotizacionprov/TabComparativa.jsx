import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Trophy, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";

const BID_NAVY = "#013144";
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

export default function TabComparativa({ solicitudes, onRefresh }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [choosing, setChoosing] = useState(null);

  // Construir matriz: filas = materiales únicos, columnas = proveedores con respuesta
  const proveedores = solicitudes.filter(s => (s.materials || []).some(m => m.quoted_price > 0));
  const materialesMap = new Map();
  proveedores.forEach(s => {
    (s.materials || []).forEach(m => {
      if (m.quoted_price > 0) {
        if (!materialesMap.has(norm(m.material_name))) {
          materialesMap.set(norm(m.material_name), { name: m.material_name, estimated: m.estimated_cost || 0, quotes: [] });
        }
        materialesMap.get(norm(m.material_name)).quotes.push({ supplier_id: s.supplier_id, supplier_name: s.supplier_name, solicitud_id: s.id, price: m.quoted_price, elegido: m.elegido });
      }
    });
  });
  const materiales = [...materialesMap.values()];

  const elegir = async (solicitud_id, material_name) => {
    const projectId = solicitudes[0]?.project_id;
    if (!projectId) return;
    setChoosing(material_name);
    try {
      const r = await base44.functions.invoke("elegirProveedorMaterial", { project_id: projectId, material_name, solicitud_id });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onRefresh();
      if (d.diff != null && Math.abs(d.diff) > 15) {
        toast({ title: "⚠️ Diferencia vs estimado", description: `Cotización ${d.diff > 0 ? "+" : ""}${d.diff}% vs BIDAI. Revisa el margen.`, variant: "destructive" });
      } else {
        toast({ title: "Proveedor elegido", description: `El precio quedó como costo del material.` });
      }
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setChoosing(null); }
  };

  if (!materiales.length) {
    return <p className="text-center text-gray-400 py-8 text-sm">Sin respuestas todavía. Captura respuestas en la pestaña "Respuestas" para ver la comparativa.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: "#F1F5F9", color: "#475569" }}>
        Compara lo que cotizó cada proveedor por material. El <Trophy className="w-3 h-3 inline -mt-0.5" style={{ color: BID_NAVY }} /> marca el más barato. Elige proveedor por material (no todo al mismo).
      </div>
      <div className="rounded-xl bg-white overflow-x-auto" style={{ border: "1px solid #E5E7EB" }}>
        <table className="w-full text-xs min-w-[640px]">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="text-left px-3 py-2 font-semibold sticky left-0 bg-gray-50">Material</th>
              <th className="text-right px-3 py-2 font-semibold">Estimado BIDAI</th>
              {proveedores.map(p => <th key={p.supplier_id} className="text-right px-3 py-2 font-semibold">{p.supplier_name}</th>)}
              <th className="text-center px-3 py-2 font-semibold">Elegir</th>
            </tr>
          </thead>
          <tbody>
            {materiales.map(mat => {
              const minPrice = Math.min(...mat.quotes.map(q => q.price));
              const chosen = mat.quotes.find(q => q.elegido);
              return (
                <tr key={mat.name} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                  <td className="px-3 py-2 font-medium text-gray-800 sticky left-0 bg-white">{mat.name}</td>
                  <td className="px-3 py-2 text-right text-gray-400">{money(mat.estimated)}</td>
                  {proveedores.map(p => {
                    const q = mat.quotes.find(x => x.solicitud_id === p.id);
                    if (!q) return <td key={p.supplier_id} className="px-3 py-2 text-right text-gray-300">—</td>;
                    const isMin = q.price === minPrice;
                    const isChosen = q.elegido;
                    return (
                      <td key={p.supplier_id} className="px-3 py-2 text-right" style={{ backgroundColor: isChosen ? "#FEF3C7" : isMin ? "#F0FDF4" : "white" }}>
                        <span className={`font-bold ${isChosen ? "" : isMin ? "" : "text-gray-600"}`} style={{ color: isChosen ? "#92400E" : isMin ? "#15803D" : "#475569" }}>
                          {money(q.price)} {isMin && !isChosen && <Trophy className="w-3 h-3 inline -mt-0.5" style={{ color: BID_NAVY }} />}
                          {isChosen && <Check className="w-3 h-3 inline -mt-0.5" style={{ color: "#92400E" }} />}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-center">
                    {chosen ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEF3C7", color: "#92400E" }}>{chosen.supplier_name}</span>
                    ) : (
                      <select
                        value=""
                        onChange={e => { if (e.target.value) elegir(e.target.value, mat.name); }}
                        disabled={choosing === mat.name}
                        className="text-[11px] h-7 rounded border border-gray-200 px-1"
                      >
                        <option value="">{choosing === mat.name ? "..." : "Elegir"}</option>
                        {mat.quotes.map(q => <option key={q.solicitud_id} value={q.solicitud_id}>{q.supplier_name} ({money(q.price)})</option>)}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {materiales.some(m => {
        const chosen = m.quotes.find(q => q.elegido);
        return chosen && m.estimated > 0 && Math.abs((chosen.price - m.estimated) / m.estimated * 100) > 15;
      }) && (
        <div className="rounded-lg p-3 text-xs flex items-center gap-2" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }}>
          <AlertTriangle className="w-4 h-4" /> Uno o más precios elegidos difieren &gt;15% del estimado BIDAI — la cotización al cliente puede quedar corta de margen.
        </div>
      )}
    </div>
  );
}
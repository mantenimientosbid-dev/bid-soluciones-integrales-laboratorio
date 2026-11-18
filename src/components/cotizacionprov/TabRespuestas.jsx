import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { Save, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";

const BID_NAVY = "#013144";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

export default function TabRespuestas({ solicitudes, onRefresh }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState(null);

  const getDraft = (s) => drafts[s.id] || {};
  const setField = (sid, matName, field, value) => {
    setDrafts(prev => {
      const d = { ...prev };
      const cur = d[sid] || {};
      const mats = cur.materials || {};
      const key = matName;
      mats[key] = { ...(mats[key] || {}), [field]: value };
      d[sid] = { ...cur, materials: mats };
      return d;
    });
  };

  const initFromSolicitud = (s) => {
    const d = {};
    (s.materials || []).forEach(m => {
      d[m.material_name] = {
        quoted_price: m.quoted_price || "",
        disponibilidad: m.disponibilidad || "",
        tiempo_entrega: m.tiempo_entrega || "",
      };
    });
    return d;
  };

  const guardar = async (s) => {
    setSaving(s.id);
    try {
      const base = initFromSolicitud(s);
      const draft = getDraft(s).materials || {};
      const respuestas = (s.materials || []).map(m => {
        const d = { ...base[m.material_name], ...(draft[m.material_name] || {}) };
        return {
          material_name: m.material_name,
          quoted_price: Number(d.quoted_price) || 0,
          disponibilidad: d.disponibilidad || "",
          tiempo_entrega: d.tiempo_entrega || "",
        };
      });
      const r = await base44.functions.invoke("registrarRespuestaProveedor", { solicitud_id: s.id, respuestas });
      const data = r?.data ?? r;
      if (data?.error) throw new Error(data.error);
      onRefresh();
      toast({ title: "Respuesta guardada", description: `Precios de ${s.supplier_name} registrados.` });
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(null); }
  };

  const respondidas = solicitudes.filter(s => (s.materials || []).some(m => m.quoted_price > 0));

  return (
    <div className="space-y-3">
      <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: "#F1F5F9", color: "#475569" }}>
        Captura la respuesta de cada proveedor: precio unitario de costo, disponibilidad y tiempo de entrega. Al guardar, cada precio entra al historial del material.
      </div>
      {solicitudes.length === 0 && <p className="text-center text-gray-400 py-8 text-sm">Sin solicitudes.</p>}
      {solicitudes.map(s => {
        const draft = getDraft(s).materials || {};
        const base = initFromSolicitud(s);
        const hasResponse = (s.materials || []).some(m => m.quoted_price > 0);
        return (
          <div key={s.id} className="rounded-xl bg-white p-3" style={{ border: "1px solid #E5E7EB" }}>
            <div className="flex items-center justify-between mb-2">
              <p className="font-bold text-sm" style={{ color: BID_NAVY }}>{s.supplier_name} <span className="text-xs text-gray-400 font-normal">· {s.folio}</span></p>
              {hasResponse && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Respondida</span>}
            </div>
            <div className="space-y-2">
              {(s.materials || []).map((m, i) => {
                const d = { ...base[m.material_name], ...(draft[m.material_name] || {}) };
                return (
                  <div key={i} className="rounded-lg p-2" style={{ backgroundColor: "#F8FAFC", border: "1px solid #F1F5F9" }}>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-sm font-medium text-gray-800">{m.material_name}</p>
                      <p className="text-xs text-gray-400">{m.quantity} {m.unit || ""} · est. {money(m.estimated_cost)}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-[10px] text-gray-500">Precio unit.</label>
                        <Input type="number" value={d.quoted_price} onChange={e => setField(s.id, m.material_name, "quoted_price", e.target.value)} placeholder="$" className="h-8 text-sm" />
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-500">Disponibilidad</label>
                        <Input value={d.disponibilidad} onChange={e => setField(s.id, m.material_name, "disponibilidad", e.target.value)} placeholder="Sí / No" className="h-8 text-sm" />
                      </div>
                      <div>
                        <label className="text-[10px] text-gray-500">Tiempo entrega</label>
                        <Input value={d.tiempo_entrega} onChange={e => setField(s.id, m.material_name, "tiempo_entrega", e.target.value)} placeholder="2 días" className="h-8 text-sm" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <Button onClick={() => guardar(s)} disabled={saving === s.id} size="sm" className="w-full mt-2" style={{ backgroundColor: BID_NAVY, color: "white" }}>
              {saving === s.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
              Guardar respuesta
            </Button>
          </div>
        );
      })}
    </div>
  );
}
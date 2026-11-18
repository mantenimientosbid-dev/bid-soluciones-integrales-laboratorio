import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Plus, X, Loader2 } from "lucide-react";
import AudioNoteButton from "./AudioNoteButton";

const BID_NAVY = "#013144";
const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
const MAT_STATUS_COLOR = { por_pedir: "#6B7280", pedido: "#1E6F92", en_transito: "#E8730C", entregado: "#2E9E5B", retrasado: "#E03131", cancelado: "#9CA3AF" };
const MAT_STATUS_LABEL = { por_pedir: "Por pedir", pedido: "Pedido", en_transito: "En tránsito", entregado: "Entregado", retrasado: "Retrasado", cancelado: "Cancelado" };
const today = () => new Date().toISOString().slice(0, 10);
const EMPTY = { material: "", supplier: "", quantity: "", cost_estimated: "", cost_real: "", status: "por_pedir", purchase_date: today() };
const fmt = n => n != null ? `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "—";

// Sección MATERIALES del arquitecto. Reusa la gestión de materiales (OpMaterial) vía arqSaveMaterial.
// Cada material lleva un botón de NOTA DE AUDIO ligado a esa entrada.
export default function ArqProjectMateriales({ projectId, materials = [], notas = [], onRefresh }) {
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function save() {
    if (!form.material) return;
    setSaving(true);
    try {
      const r = await base44.functions.invoke("arqSaveMaterial", { project_id: projectId, material: form });
      const res = r?.data ?? r;
      if (res?.error) throw new Error(res.error);
      toast({ title: "Material agregado" });
      setAdding(false); setForm(EMPTY); onRefresh();
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(false); }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-bold text-sm" style={{ color: BID_NAVY }}>{materials.length} material(es)</h3>
        <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
          style={{ backgroundColor: "#FFCC16", color: BID_NAVY }}>
          <Plus className="w-4 h-4" /> Nuevo material
        </button>
      </div>

      {adding && (
        <div className="bg-white rounded-xl border-2 border-yellow-300 px-4 py-4 mb-3 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: "Material *", key: "material" },
              { label: "Proveedor", key: "supplier" },
              { label: "Cantidad", key: "quantity", type: "number" },
              { label: "Costo estimado ($)", key: "cost_estimated", type: "number" },
              { label: "Costo real ($)", key: "cost_real", type: "number" },
            ].map(({ label, key, type = "text" }) => (
              <div key={key}><label className="block text-xs font-semibold text-gray-500 mb-1">{label}</label>
                <input type={type} value={form[key]} onChange={e => set(key, e.target.value)} className={INPUT} /></div>
            ))}
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Fecha de compra</label>
              <input type="date" value={form.purchase_date} onChange={e => set("purchase_date", e.target.value)} className={INPUT} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Estado</label>
              <select value={form.status} onChange={e => set("status", e.target.value)} className={INPUT}>
                {Object.keys(MAT_STATUS_LABEL).map(s => <option key={s} value={s}>{MAT_STATUS_LABEL[s]}</option>)}</select></div>
          </div>
          <div className="flex justify-end gap-2 mt-3">
            <button onClick={() => { setAdding(false); setForm(EMPTY); }} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-500 hover:bg-gray-100">
              <X className="w-3.5 h-3.5" /> Cancelar</button>
            <button onClick={save} disabled={saving} className="flex items-center gap-1 px-4 py-1.5 rounded-lg text-sm font-bold disabled:opacity-60"
              style={{ backgroundColor: BID_NAVY, color: "#FFCC16" }}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} {saving ? "Guardando..." : "Guardar"}</button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <th className="text-left px-4 py-3 font-semibold">Material</th>
                <th className="text-left px-4 py-3 font-semibold">Proveedor</th>
                <th className="text-right px-4 py-3 font-semibold">Cant.</th>
                <th className="text-right px-4 py-3 font-semibold">Est.</th>
                <th className="text-right px-4 py-3 font-semibold">Real</th>
                <th className="text-left px-4 py-3 font-semibold">Estado</th>
                <th className="text-center px-4 py-3 font-semibold">Nota</th>
              </tr>
            </thead>
            <tbody>
              {materials.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-gray-400">Sin materiales</td></tr>
              ) : materials.map(m => (
                <tr key={m.id} className={`border-t border-gray-50 hover:bg-gray-50 ${m.status === "cancelado" ? "opacity-50" : ""}`}>
                  <td className="px-4 py-2.5 font-medium text-gray-800"><span className={m.status === "cancelado" ? "line-through" : ""}>{m.material || "—"}</span></td>
                  <td className="px-4 py-2.5 text-gray-500">{m.supplier || "—"}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{m.quantity ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{fmt(m.cost_estimated)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold" style={{ color: BID_NAVY }}>{fmt(m.cost_real)}</td>
                  <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: MAT_STATUS_COLOR[m.status] || "#6B7280", color: "#fff" }}>{MAT_STATUS_LABEL[m.status] || m.status}</span></td>
                  <td className="px-4 py-2.5 text-center">
                    <AudioNoteButton projectId={projectId} actionType="material" refId={m.id} refLabel={m.material || "Material"} notas={notas} onSaved={onRefresh} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
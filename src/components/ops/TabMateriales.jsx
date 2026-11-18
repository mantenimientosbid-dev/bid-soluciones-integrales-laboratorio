import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Plus, X, Pencil } from "lucide-react";
import MaterialEditDialog from "./MaterialEditDialog";
import { formatearFecha } from "./fechaUtils";

const MAT_STATUS_COLOR = {
  por_pedir: "#6B7280", pedido: "#1E6F92", en_transito: "#E8730C",
  entregado: "#2E9E5B", retrasado: "#E03131", cancelado: "#9CA3AF",
};
const MAT_STATUS_LABEL = {
  por_pedir: "Por pedir", pedido: "Pedido", en_transito: "En tránsito",
  entregado: "Entregado", retrasado: "Retrasado", cancelado: "Cancelado",
};

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY = { material: "", supplier: "", quantity: "", cost_estimated: "", cost_real: "", status: "por_pedir", purchase_date: today() };
const fmt = n => n != null ? `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "—";

export default function TabMateriales({ projectId, materials, onRefresh }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  async function handleSave() {
    if (!form.material) return;
    setSaving(true);
    await base44.entities.OpMaterial.create({ ...form, project_id: projectId,
      quantity: form.quantity ? Number(form.quantity) : undefined,
      cost_estimated: form.cost_estimated ? Number(form.cost_estimated) : undefined,
      cost_real: form.cost_real ? Number(form.cost_real) : undefined,
      purchase_date: form.purchase_date || today(),
    });
    onRefresh();
    setAdding(false);
    setForm(EMPTY);
    setSaving(false);
  }

  return (
    <div className="pb-8">
      <div className="flex justify-between items-center mb-4">
        <h2 className="font-bold text-sm text-gray-500 uppercase tracking-wide">{materials.length} material(es)</h2>
        <button onClick={() => setAdding(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
          style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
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
              <div key={key}>
                <label className="block text-xs font-semibold text-gray-500 mb-1">{label}</label>
                <input type={type} value={form[key]} onChange={e => set(key, e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">Fecha de compra</label>
              <input type="date" value={form.purchase_date || ""} onChange={e => set("purchase_date", e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">Estado</label>
              <select value={form.status} onChange={e => set("status", e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300">
                {Object.keys(MAT_STATUS_LABEL).map(s => <option key={s} value={s}>{MAT_STATUS_LABEL[s]}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-3">
            <button onClick={() => { setAdding(false); setForm(EMPTY); }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-500 hover:bg-gray-100 transition-colors">
              <X className="w-3.5 h-3.5" /> Cancelar
            </button>
            <button onClick={handleSave} disabled={saving}
              className="px-4 py-1.5 rounded-lg text-sm font-bold transition-colors"
              style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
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
                <th className="text-center px-4 py-3 font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {materials.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-gray-400">Sin materiales</td></tr>
              ) : materials.map(m => (
                <tr key={m.id} className={`border-t border-gray-50 hover:bg-gray-50 transition-colors ${m.status === "cancelado" ? "opacity-50" : ""}`}>
                  <td className="px-4 py-2.5 font-medium text-gray-800">
                    <span className={m.status === "cancelado" ? "line-through" : ""}>{m.material || "—"}</span>
                  </td>
                  <td className="px-4 py-2.5 text-gray-500">{m.supplier || "—"}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{m.quantity ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{fmt(m.cost_estimated)}</td>
                  <td className="px-4 py-2.5 text-right font-semibold" style={{ color: "#013144" }}>{fmt(m.cost_real)}</td>
                  <td className="px-4 py-2.5">
                    <span className="px-2 py-0.5 rounded text-xs font-bold"
                      style={{
                        backgroundColor: MAT_STATUS_COLOR[m.status] || "#6B7280",
                        color: "#fff",
                        textDecoration: m.status === "cancelado" ? "line-through" : "none",
                      }}>
                      {MAT_STATUS_LABEL[m.status] || m.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <button onClick={() => setEditing(m)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors">
                      <Pencil className="w-3.5 h-3.5" /> Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <MaterialEditDialog
        material={editing}
        projectId={projectId}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); onRefresh(); }}
      />
    </div>
  );
}
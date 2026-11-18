import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Trash2 } from "lucide-react";

const MAT_STATUS_COLOR = {
  por_pedir: "#6B7280", pedido: "#1E6F92", en_transito: "#E8730C",
  entregado: "#2E9E5B", retrasado: "#E03131", cancelado: "#9CA3AF",
};
const MAT_STATUS_LABEL = {
  por_pedir: "Por pedir", pedido: "Pedido", en_transito: "En tránsito",
  entregado: "Entregado", retrasado: "Retrasado", cancelado: "Cancelado",
};

export default function MaterialEditDialog({ material, projectId, onClose, onSaved }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (material) setForm({ ...material });
  }, [material]);

  if (!material) return null;

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const num = v => (v !== "" && v != null ? Number(v) : undefined);

  async function recalc() {
    const payload = { event: { entity_name: "OpMaterial" }, data: { project_id: projectId } };
    await base44.functions.invoke("recalcularCostos", payload);
    await base44.functions.invoke("recalcularEstado", { projectId });
  }

  async function handleSave() {
    setSaving(true);
    await base44.entities.OpMaterial.update(form.id, {
      material: form.material, supplier: form.supplier,
      quantity: num(form.quantity), cost_estimated: num(form.cost_estimated),
      cost_real: num(form.cost_real), status: form.status,
      purchase_date: form.purchase_date, required_date: form.required_date,
      delivery_date: form.delivery_date, blocks_next_stage: form.blocks_next_stage,
      invoice_url: form.invoice_url, notes: form.notes,
    });
    await recalc();
    setSaving(false);
    onSaved();
  }

  async function handleDelete() {
    if (!confirm("¿Eliminar este material?")) return;
    setDeleting(true);
    await base44.entities.OpMaterial.delete(form.id);
    await recalc();
    setDeleting(false);
    onSaved();
  }

  return (
    <Dialog open={!!material} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar material</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Material *</label>
            <input value={form.material || ""} onChange={e => set("material", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Proveedor</label>
            <input value={form.supplier || ""} onChange={e => set("supplier", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Cantidad</label>
            <input type="number" value={form.quantity ?? ""} onChange={e => set("quantity", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Costo estimado ($)</label>
            <input type="number" value={form.cost_estimated ?? ""} onChange={e => set("cost_estimated", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Costo real ($)</label>
            <input type="number" value={form.cost_real ?? ""} onChange={e => set("cost_real", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Fecha de compra</label>
            <input type="date" value={form.purchase_date || ""} onChange={e => set("purchase_date", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Fecha requerida</label>
            <input type="date" value={form.required_date || ""} onChange={e => set("required_date", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Fecha de entrega</label>
            <input type="date" value={form.delivery_date || ""} onChange={e => set("delivery_date", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">URL de factura</label>
            <input value={form.invoice_url || ""} onChange={e => set("invoice_url", e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Estado</label>
            <div className="flex flex-wrap gap-2">
              {Object.keys(MAT_STATUS_LABEL).map(s => (
                <button key={s} type="button" onClick={() => set("status", s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${form.status === s ? "ring-2 ring-offset-1 ring-gray-400" : "opacity-50 hover:opacity-100"}`}
                  style={{
                    backgroundColor: MAT_STATUS_COLOR[s],
                    color: "#fff",
                    textDecoration: s === "cancelado" ? "line-through" : "none",
                  }}>
                  {MAT_STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.blocks_next_stage || false}
                onChange={e => set("blocks_next_stage", e.target.checked)}
                className="w-4 h-4 rounded border-gray-300" />
              <span className="text-sm font-medium text-gray-700">Bloquea la siguiente etapa</span>
            </label>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Notas</label>
            <textarea value={form.notes || ""} onChange={e => set("notes", e.target.value)} rows={2}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
          </div>
        </div>

        <DialogFooter className="flex justify-between sm:justify-between">
          <button onClick={handleDelete} disabled={deleting}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50">
            <Trash2 className="w-4 h-4" /> {deleting ? "Eliminando..." : "Eliminar"}
          </button>
          <div className="flex gap-2">
            <button onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-gray-500 hover:bg-gray-100 transition-colors">
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50"
              style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
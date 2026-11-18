import React, { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2 } from "lucide-react";

const STATUS_OPTS = ["borrador", "enviada", "recibida_parcial", "recibida", "cancelada"];

export default function PurchaseOrderModal({ open, onOpenChange, editing, onSave }) {
  const [form, setForm] = useState({});
  const [lines, setLines] = useState([]);
  const [saving, setSaving] = useState(false);

  const { data: suppliers = [] } = useQuery({
    queryKey: ["bidos-suppliers"],
    queryFn: () => base44.entities.Supplier.list("name", 500),
    enabled: open,
  });
  const { data: materials = [] } = useQuery({
    queryKey: ["bidos-materials"],
    queryFn: () => base44.entities.MaterialItem.list("name", 500),
    enabled: open,
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["bidos-projects-for-po"],
    queryFn: () => base44.entities.OpProject.list("-created_date", 200),
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        supplier_id: editing.supplier_id || "",
        supplier_name: editing.supplier_name || "",
        project_id: editing.project_id || "",
        project_name: editing.project_name || "",
        city_name: editing.city_name || "",
        status: editing.status || "borrador",
        order_date: editing.order_date || "",
        expected_date: editing.expected_date || "",
        notes: editing.notes || "",
      });
      setLines(editing.items || []);
    } else {
      setForm({ status: "borrador", order_date: new Date().toISOString().split("T")[0] });
      setLines([]);
    }
  }, [open, editing]);

  const total = useMemo(() =>
    lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0), [lines]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const addLine = () => setLines(l => [...l, { material_id: "", material_name: "", quantity: 1, unit_cost: 0 }]);
  const updateLine = (i, patch) => setLines(ls => ls.map((l, idx) => idx === i ? { ...l, ...patch } : l));
  const removeLine = (i) => setLines(ls => ls.filter((_, idx) => idx !== i));

  const handleMaterial = (i, materialId) => {
    const m = materials.find(x => x.id === materialId);
    updateLine(i, { material_id: materialId, material_name: m?.name || "", unit_cost: m?.cost_unit || 0 });
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ ...form, items: lines, total });
      onOpenChange(false);
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar orden de compra" : "Nueva orden de compra"}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
          <div className="sm:col-span-2">
            <Label className="text-xs font-semibold text-gray-600 mb-1">Proveedor</Label>
            <select
              value={form.supplier_id || ""}
              onChange={e => {
                const s = suppliers.find(x => x.id === e.target.value);
                set("supplier_id", e.target.value);
                set("supplier_name", s?.name || "");
                if (s?.city_name) set("city_name", s.city_name);
              }}
              className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white"
            >
              <option value="">—</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Proyecto (opcional)</Label>
            <select
              value={form.project_id || ""}
              onChange={e => {
                const p = projects.find(x => x.id === e.target.value);
                set("project_id", e.target.value);
                set("project_name", p?.title || "");
              }}
              className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white"
            >
              <option value="">—</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Ciudad</Label>
            <Input value={form.city_name || ""} onChange={e => set("city_name", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Estatus</Label>
            <select value={form.status || "borrador"} onChange={e => set("status", e.target.value)}
              className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white">
              {STATUS_OPTS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Fecha de orden</Label>
            <Input type="date" value={form.order_date || ""} onChange={e => set("order_date", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Fecha esperada</Label>
            <Input type="date" value={form.expected_date || ""} onChange={e => set("expected_date", e.target.value)} />
          </div>
        </div>

        {/* Líneas */}
        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <Label className="text-xs font-semibold text-gray-600">Líneas</Label>
            <Button size="sm" variant="outline" onClick={addLine}><Plus className="w-4 h-4 mr-1" />Agregar</Button>
          </div>
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={l.material_id || ""}
                  onChange={e => handleMaterial(i, e.target.value)}
                  className="col-span-5 h-9 rounded-md border border-gray-200 px-2 text-sm bg-white"
                >
                  <option value="">—</option>
                  {materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <Input type="number" placeholder="Cant." value={l.quantity} onChange={e => updateLine(i, { quantity: Number(e.target.value) })} className="col-span-2 h-9" />
                <Input type="number" placeholder="Costo" value={l.unit_cost} onChange={e => updateLine(i, { unit_cost: Number(e.target.value) })} className="col-span-3 h-9" />
                <span className="col-span-1 text-right text-xs text-gray-500">
                  ${((Number(l.quantity) || 0) * (Number(l.unit_cost) || 0)).toLocaleString()}
                </span>
                <button onClick={() => removeLine(i)} className="col-span-1 p-1.5 rounded hover:bg-red-50">
                  <Trash2 className="w-4 h-4 text-red-500" />
                </button>
              </div>
            ))}
            {!lines.length && <p className="text-xs text-gray-400 text-center py-4">Sin líneas. Agrega materiales.</p>}
          </div>
          <div className="text-right mt-2 text-sm font-bold text-gray-900">Total: ${total.toLocaleString()} MXN</div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} style={{ backgroundColor: "#013144", color: "white" }}>
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
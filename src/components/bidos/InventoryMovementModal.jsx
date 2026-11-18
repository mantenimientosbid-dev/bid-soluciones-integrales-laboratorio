import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function InventoryMovementModal({ open, onOpenChange, presetItem, onDone }) {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const { data: materials = [] } = useQuery({
    queryKey: ["bidos-materials"],
    queryFn: () => base44.entities.MaterialItem.list("name", 500),
    enabled: open && !presetItem,
  });

  useEffect(() => {
    if (!open) return;
    if (presetItem) {
      setForm({
        inventory_item_id: presetItem.id,
        material_id: presetItem.material_id || "",
        material_name: presetItem.material_name || "",
        city_name: presetItem.city_name || "",
        warehouse: presetItem.warehouse || "",
        unit: presetItem.unit || "",
        type: "entrada",
        quantity: 1,
        notes: "",
      });
    } else {
      setForm({ type: "entrada", quantity: 1, date: new Date().toISOString().split("T")[0] });
    }
  }, [open, presetItem]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const res = await base44.functions.invoke("registerInventoryMovement", form);
      onDone?.(res.data);
      onOpenChange(false);
    } catch (e) {
      alert("Error: " + (e?.response?.data?.error || e.message));
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Movimiento de inventario</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
          {!presetItem && (
            <div className="sm:col-span-2">
              <Label className="text-xs font-semibold text-gray-600 mb-1">Material</Label>
              <select
                value={form.material_id || ""}
                onChange={e => {
                  const m = materials.find(x => x.id === e.target.value);
                  set("material_id", e.target.value);
                  set("material_name", m?.name || "");
                  set("unit", m?.unit || "");
                }}
                className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white"
              >
                <option value="">—</option>
                {materials.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          )}
          {presetItem && (
            <div className="sm:col-span-2">
              <Label className="text-xs font-semibold text-gray-600 mb-1">Material</Label>
              <Input value={form.material_name || ""} disabled />
            </div>
          )}
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Tipo</Label>
            <select value={form.type || "entrada"} onChange={e => set("type", e.target.value)}
              className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white">
              <option value="entrada">Entrada</option>
              <option value="salida">Salida</option>
              <option value="ajuste">Ajuste (+/-)</option>
            </select>
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Cantidad</Label>
            <Input type="number" value={form.quantity || 0} onChange={e => set("quantity", Number(e.target.value))} />
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Ciudad</Label>
            <Input value={form.city_name || ""} onChange={e => set("city_name", e.target.value)} />
          </div>
          <div>
            <Label className="text-xs font-semibold text-gray-600 mb-1">Almacén</Label>
            <Input value={form.warehouse || ""} onChange={e => set("warehouse", e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label className="text-xs font-semibold text-gray-600 mb-1">Notas</Label>
            <Input value={form.notes || ""} onChange={e => set("notes", e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={save} disabled={saving} style={{ backgroundColor: "#013144", color: "white" }}>
            {saving ? "Registrando..." : "Registrar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
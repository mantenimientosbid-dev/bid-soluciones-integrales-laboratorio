import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

const BID_NAVY = "#013144";

// Modal para crear/editar un PLAN de membresía (admin). Los precios/planes los
// carga el admin; NO hay valores por defecto inventados.
export default function MembresiaPlanModal({ plan, onClose, onSave }) {
  const [name, setName] = useState(plan?.name || "");
  const [price, setPrice] = useState(plan?.price ?? "");
  const [periodicity, setPeriodicity] = useState(plan?.periodicity || "mensual");
  const [description, setDescription] = useState(plan?.description || "");
  const [benefits, setBenefits] = useState((plan?.benefits || []).join("\n"));
  const [order, setOrder] = useState(plan?.order_index ?? 0);
  const [active, setActive] = useState(plan?.active !== false);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const data = {
        name: name.trim(),
        price: price === "" ? 0 : Number(price),
        periodicity,
        description: description.trim(),
        benefits: benefits.split("\n").map((b) => b.trim()).filter(Boolean),
        order_index: Number(order) || 0,
        active,
      };
      await onSave(plan?.id || null, data);
      onClose();
    } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-extrabold" style={{ color: BID_NAVY }}>
            {plan ? "Editar plan" : "Nuevo plan de membresía"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-gray-500">Nombre</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Plan Hogar" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-500">Precio (MXN)</Label>
              <Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" min={0} />
            </div>
            <div>
              <Label className="text-xs text-gray-500">Periodicidad</Label>
              <select className="w-full border rounded-lg px-3 py-2 text-sm" value={periodicity} onChange={(e) => setPeriodicity(e.target.value)}>
                <option value="mensual">Mensual</option>
                <option value="anual">Anual</option>
              </select>
            </div>
          </div>
          <div>
            <Label className="text-xs text-gray-500">Descripción</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Resumen del plan" />
          </div>
          <div>
            <Label className="text-xs text-gray-500">Beneficios (uno por línea)</Label>
            <Textarea value={benefits} onChange={(e) => setBenefits(e.target.value)} rows={5} placeholder={"Descuento 10% en servicios\nVisita de revisión anual\nSoporte prioritario"} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-500">Orden</Label>
              <Input type="number" value={order} onChange={(e) => setOrder(e.target.value)} min={0} />
            </div>
            <label className="flex items-end gap-2 pb-2">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="w-4 h-4" />
              <span className="text-sm font-medium" style={{ color: BID_NAVY }}>Activo</span>
            </label>
          </div>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onClose} className="flex-1">Cancelar</Button>
            <Button onClick={save} disabled={busy} className="flex-1 text-white" style={{ backgroundColor: BID_NAVY }}>
              {busy ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
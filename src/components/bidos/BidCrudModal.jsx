import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

export default function BidCrudModal({ open, onOpenChange, title, fields, values, onChange, onSave, saving }) {
  const set = (key, val) => onChange({ ...values, [key]: val });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
          {fields.map(f => {
            const val = values?.[f.key] ?? f.default ?? "";
            return (
              <div key={f.key} className={f.full ? "sm:col-span-2" : ""}>
                <Label className="text-xs font-semibold text-gray-600 mb-1 block">{f.label}</Label>
                {f.type === "select" ? (
                  <select
                    value={val}
                    onChange={e => set(f.key, e.target.value)}
                    className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white"
                  >
                    <option value="">—</option>
                    {f.options.map(o => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : f.type === "textarea" ? (
                  <Textarea value={val} onChange={e => set(f.key, e.target.value)} rows={2} />
                ) : (
                  <Input
                    type={f.type === "number" ? "number" : "text"}
                    value={val}
                    onChange={e => set(f.key, f.type === "number" ? Number(e.target.value) : e.target.value)}
                  />
                )}
              </div>
            );
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={onSave} disabled={saving} style={{ backgroundColor: "#013144", color: "white" }}>
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
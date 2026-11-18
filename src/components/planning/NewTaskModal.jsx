import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from "@/components/ui/select";

export default function NewTaskModal({ open, onClose, projectId, onSaved }) {
  const [form, setForm] = useState({
    title: "", description: "", date: "", responsible_technician_id: "",
    priority: "media", status: "pendiente",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ title: "", description: "", date: "", responsible_technician_id: "", priority: "media", status: "pendiente" });
    }
  }, [open]);

  const { data: technicians = [] } = useQuery({
    queryKey: ["Technician-active"],
    queryFn: () => base44.entities.Technician.filter({ active: true }),
  });

  const upd = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    if (!form.title.trim()) return;
    const tech = technicians.find(t => t.id === form.responsible_technician_id);
    setSaving(true);
    const payload = {
      project_id: projectId,
      title: form.title.trim(),
      description: form.description || "",
      date: form.date || null,
      responsible_technician_id: form.responsible_technician_id || "",
      responsible_name: tech?.name || "",
      priority: form.priority,
      status: form.status,
      created_from: "manual",
    };
    await base44.entities.PlanningTask.create(payload);
    setSaving(false);
    onSaved?.();
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-[#013144]">Nueva actividad</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-[#013144]">Título *</Label>
            <Input value={form.title} onChange={e => upd("title", e.target.value)} placeholder="Nombre de la actividad" />
          </div>

          <div>
            <Label className="text-[#013144]">Descripción</Label>
            <Textarea value={form.description} onChange={e => upd("description", e.target.value)} rows={2} />
          </div>

          <div>
            <Label className="text-[#013144]">Responsable</Label>
            <Select value={form.responsible_technician_id} onValueChange={v => upd("responsible_technician_id", v)}>
              <SelectTrigger><SelectValue placeholder="Selecciona un técnico" /></SelectTrigger>
              <SelectContent>
                {technicians.map(t => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[#013144]">Fecha</Label>
              <Input type="date" value={form.date} onChange={e => upd("date", e.target.value)} />
            </div>
            <div>
              <Label className="text-[#013144]">Prioridad</Label>
              <Select value={form.priority} onValueChange={v => upd("priority", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="baja">Baja</SelectItem>
                  <SelectItem value="media">Media</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="urgente">Urgente</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-[#013144]">Estado</Label>
            <Select value={form.status} onValueChange={v => upd("status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pendiente">Pendiente</SelectItem>
                <SelectItem value="en_progreso">En progreso</SelectItem>
                <SelectItem value="bloqueada">Bloqueada</SelectItem>
                <SelectItem value="completada">Completada</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button
            onClick={handleSubmit}
            disabled={saving || !form.title.trim()}
            style={{ backgroundColor: "#013144", color: "#FFCC16" }}
          >
            {saving ? "Guardando…" : "Crear actividad"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
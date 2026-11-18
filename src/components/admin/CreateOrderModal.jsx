import React, { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";

const emptyForm = {
  client_name: "",
  client_email: "",
  client_phone: "",
  client_whatsapp: "",
  service_address: "",
  city: "",
  service_date: "",
  service_time: "",
  technician_name: "",
  status: "solicitado",
  payment_status: "pendiente",
  payment_method: "",
  technician_notes: "",
};

const emptyService = { service_name: "", price: "" };

export default function CreateOrderModal({ open, onClose, onSave, isPending }) {
  const [form, setForm] = useState(emptyForm);
  const [services, setServices] = useState([{ ...emptyService }]);

  useEffect(() => {
    if (!open) {
      setForm(emptyForm);
      setServices([{ ...emptyService }]);
    }
  }, [open]);

  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const fv = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const updateService = (idx, key, val) => {
    setServices(prev => prev.map((s, i) => i === idx ? { ...s, [key]: val } : s));
  };

  const addService = () => setServices(prev => [...prev, { ...emptyService }]);
  const removeService = (idx) => setServices(prev => prev.filter((_, i) => i !== idx));

  const totalPrice = services.reduce((sum, s) => sum + (parseFloat(s.price) || 0), 0);

  const handleSave = () => {
    const parsedServices = services
      .filter(s => s.service_name.trim())
      .map(s => ({ service_name: s.service_name, price: parseFloat(s.price) || 0 }));

    onSave({
      ...form,
      services: parsedServices,
      total_price: totalPrice,
    });
  };

  const isValid = form.client_name && form.client_email && form.service_address && form.service_date;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crear Pedido Manual</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 mt-2">
          {/* Cliente */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Datos del Cliente</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Nombre *</Label>
                <Input className="mt-1 rounded-xl" value={form.client_name} onChange={f("client_name")} placeholder="Nombre completo" />
              </div>
              <div>
                <Label>Email *</Label>
                <Input className="mt-1 rounded-xl" value={form.client_email} onChange={f("client_email")} placeholder="correo@ejemplo.com" />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input className="mt-1 rounded-xl" value={form.client_phone} onChange={f("client_phone")} placeholder="+52 442..." />
              </div>
              <div>
                <Label>WhatsApp</Label>
                <Input className="mt-1 rounded-xl" value={form.client_whatsapp} onChange={f("client_whatsapp")} placeholder="+52 442..." />
              </div>
            </div>
          </div>

          {/* Dirección */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Dirección del Servicio</p>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Label>Dirección *</Label>
                <Input className="mt-1 rounded-xl" value={form.service_address} onChange={f("service_address")} placeholder="Calle, número, colonia" />
              </div>
              <div>
                <Label>Ciudad</Label>
                <Input className="mt-1 rounded-xl" value={form.city} onChange={f("city")} placeholder="Querétaro" />
              </div>
            </div>
          </div>

          {/* Fecha y hora */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Programación</p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Fecha *</Label>
                <Input type="date" className="mt-1 rounded-xl" value={form.service_date} onChange={f("service_date")} />
              </div>
              <div>
                <Label>Hora</Label>
                <Input type="time" className="mt-1 rounded-xl" value={form.service_time} onChange={f("service_time")} />
              </div>
              <div>
                <Label>Técnico</Label>
                <Input className="mt-1 rounded-xl" value={form.technician_name} onChange={f("technician_name")} placeholder="Nombre del técnico" />
              </div>
            </div>
          </div>

          {/* Servicios */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Servicios</p>
              <button
                onClick={addService}
                className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg"
                style={{ backgroundColor: "#013144", color: "white" }}
              >
                <Plus className="w-3 h-3" /> Agregar
              </button>
            </div>
            <div className="space-y-2">
              {services.map((svc, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <Input
                    className="flex-1 rounded-xl"
                    placeholder="Nombre del servicio"
                    value={svc.service_name}
                    onChange={e => updateService(idx, "service_name", e.target.value)}
                  />
                  <Input
                    type="number"
                    className="w-28 rounded-xl"
                    placeholder="$MXN"
                    value={svc.price}
                    onChange={e => updateService(idx, "price", e.target.value)}
                  />
                  {services.length > 1 && (
                    <button onClick={() => removeService(idx)} className="text-red-400 hover:text-red-600 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {totalPrice > 0 && (
              <p className="text-right text-sm font-bold mt-2" style={{ color: "#013144" }}>
                Total: ${totalPrice.toLocaleString()} MXN
              </p>
            )}
          </div>

          {/* Estado y pago */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Estado</Label>
              <Select value={form.status} onValueChange={fv("status")}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="solicitado">Solicitado</SelectItem>
                  <SelectItem value="confirmado">Confirmado</SelectItem>
                  <SelectItem value="en_proceso">En servicio</SelectItem>
                  <SelectItem value="completado">Completado</SelectItem>
                  <SelectItem value="cancelado">Cancelado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Estado de pago</Label>
              <Select value={form.payment_status} onValueChange={fv("payment_status")}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendiente">Pendiente</SelectItem>
                  <SelectItem value="pagado">Pagado</SelectItem>
                  <SelectItem value="reembolsado">Reembolsado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Notas */}
          <div>
            <Label>Notas del técnico</Label>
            <textarea
              className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400/40 resize-none"
              rows={2}
              value={form.technician_notes}
              onChange={f("technician_notes")}
              placeholder="Observaciones adicionales..."
            />
          </div>

          <button
            onClick={handleSave}
            disabled={!isValid || isPending}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#013144" }}
          >
            {isPending ? "Guardando..." : "Crear Pedido"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SPECIALTIES = [
  { value: "plomeria", label: "Plomería" },
  { value: "electricidad", label: "Electricidad" },
  { value: "pintura", label: "Pintura" },
  { value: "carpinteria", label: "Carpintería" },
  { value: "cerrajeria", label: "Cerrajería" },
  { value: "impermeabilizacion", label: "Impermeabilización" },
  { value: "albanileria", label: "Albañilería" },
  { value: "limpieza", label: "Limpieza" },
  { value: "jardin", label: "Jardín" },
  { value: "mantenimiento_general", label: "Mantenimiento general" },
];

export default function ApproveBiderModal({ application, onClose, onApproved }) {
  const initialSpec = (application.selected_specialties && application.selected_specialties.length > 0)
    ? application.selected_specialties
    : (application.specialty && application.specialty !== "general" ? [application.specialty] : []);
  const [selected, setSelected] = useState(initialSpec);
  const [baseRate, setBaseRate] = useState(0);
  const [rates, setRates] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const toggle = (val) => setSelected(prev =>
    prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]
  );

  const submit = async () => {
    if (selected.length === 0) { setError("Selecciona al menos una especialidad."); return; }
    setSaving(true);
    setError("");
    try {
      const specialtyRates = selected.map(s => ({ service: s, rate: Number(rates[s]) || 0 }));
      const certs = (application.documents || []).filter(d => d.type === "certificado").map(d => d.name);

      // Buscar técnico existente por email (ligar en lugar de duplicar)
      const existing = await base44.entities.Technician.filter({ email: application.email });
      let techId;
      if (existing && existing.length > 0) {
        await base44.entities.Technician.update(existing[0].id, {
          name: application.full_name,
          phone: application.phone,
          whatsapp: application.whatsapp,
          email: application.email,
          city: application.work_zone,
          work_zone: application.work_zone,
          specialties: selected,
          certifications: certs,
          bio: application.skills,
          years_experience: application.years_experience,
          base_rate: Number(baseRate) || 0,
          specialty_rates: specialtyRates,
          active: true,
          accepting_orders: true,
          application_id: application.id,
        });
        techId = existing[0].id;
      } else {
        const tech = await base44.entities.Technician.create({
          name: application.full_name,
          phone: application.phone,
          whatsapp: application.whatsapp,
          email: application.email,
          city: application.work_zone,
          work_zone: application.work_zone,
          specialties: selected,
          certifications: certs,
          bio: application.skills,
          years_experience: application.years_experience,
          base_rate: Number(baseRate) || 0,
          specialty_rates: specialtyRates,
          active: true,
          accepting_orders: true,
          application_id: application.id,
        });
        techId = tech.id;
      }

      await base44.entities.BiderApplication.update(application.id, {
        status: "aprobado",
        technician_id: techId,
        selected_specialties: selected,
        base_rate: Number(baseRate) || 0,
        specialty_rates: specialtyRates,
      });
      onApproved();
    } catch (e) { setError(e.message); }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[110] bg-black/50 flex items-start justify-center overflow-auto p-4">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl my-8">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 rounded-t-2xl" style={{ backgroundColor: "#013144" }}>
          <h3 className="text-white font-bold text-lg">Aprobar a {application.full_name}</h3>
          <button onClick={onClose} className="p-2 rounded-lg text-white hover:bg-white/10"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-5">
          {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

          {/* Especialidades */}
          <div>
            <Label className="font-bold" style={{ color: "#013144" }}>Especialidades *</Label>
            <p className="text-xs text-gray-400 mb-2">Selecciona todas las que apliquen</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SPECIALTIES.map(s => {
                const on = selected.includes(s.value);
                return (
                  <button key={s.value} type="button" onClick={() => toggle(s.value)}
                    className="px-3 py-2.5 rounded-lg text-sm font-medium border-2 transition-all"
                    style={{ borderColor: on ? "#013144" : "#e5e7eb", backgroundColor: on ? "#013144" : "white", color: on ? "white" : "#374151" }}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tarifa base */}
          <div>
            <Label htmlFor="baseRate" style={{ color: "#013144" }}>Tarifa / Comisión base general (MXN)</Label>
            <p className="text-xs text-gray-400 mb-1">Modelo subcontratación: pago base por trabajo</p>
            <Input id="baseRate" type="number" min={0} value={baseRate} onChange={e => setBaseRate(e.target.value)} placeholder="0" className="mt-1" />
          </div>

          {/* Tarifas por especialidad */}
          {selected.length > 0 && (
            <div>
              <Label className="font-bold" style={{ color: "#013144" }}>Tarifas por especialidad (opcional)</Label>
              <p className="text-xs text-gray-400 mb-2">Override por servicio. Deja en 0 para usar la tarifa base.</p>
              <div className="space-y-2">
                {selected.map(s => {
                  const lbl = SPECIALTIES.find(x => x.value === s)?.label || s;
                  return (
                    <div key={s} className="flex items-center gap-3">
                      <span className="text-sm flex-1">{lbl}</span>
                      <Input type="number" min={0} value={rates[s] ?? ""} onChange={e => setRates(prev => ({ ...prev, [s]: e.target.value }))} placeholder="0" className="w-32" />
                      <span className="text-xs text-gray-400">MXN</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button onClick={submit} disabled={saving} className="flex-1 h-12 font-bold text-base" style={{ backgroundColor: "#16a34a", color: "white" }}>
              {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <><CheckCircle2 className="w-5 h-5 mr-1.5" /> Confirmar aprobación</>}
            </Button>
            <Button variant="outline" onClick={onClose} className="h-12 px-6">Cancelar</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
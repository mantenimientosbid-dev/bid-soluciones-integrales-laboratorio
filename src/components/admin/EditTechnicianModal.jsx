import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Plus, Trash2, Star, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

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

export default function EditTechnicianModal({ tech, onClose, onSave, currentRate, onRateSaved }) {
  const [form, setForm] = useState({
    name: tech.name || "",
    email: tech.email || "",
    phone: tech.phone || "",
    whatsapp: tech.whatsapp || "",
    city: tech.city || "",
    work_zone: tech.work_zone || "",
    bio: tech.bio || "",
    years_experience: tech.years_experience ?? "",
    identity_verified: !!tech.identity_verified,
    background_checked: !!tech.background_checked,
    active: tech.active !== false,
    accepting_orders: tech.accepting_orders !== false,
  });
  const [specialties, setSpecialties] = useState(tech.specialties || []);
  const [baseRate, setBaseRate] = useState(tech.base_rate ?? "");
  const [specialtyRates, setSpecialtyRates] = useState(() => {
    const map = {};
    (tech.specialty_rates || []).forEach(r => { map[r.service] = r.rate; });
    return map;
  });
  const [certHistory, setCertHistory] = useState(tech.certification_history || []);
  const [newCert, setNewCert] = useState({ name: "", date: "", notes: "" });
  const [rateDay, setRateDay] = useState(tech.tarifa_dia_completo ?? currentRate?.rate_day ?? "");
  const [rateHalf, setRateHalf] = useState(tech.tarifa_medio_dia ?? currentRate?.rate_half_day ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const f = k => e => setForm(p => ({ ...p, [k]: e.target.value }));
  const fc = k => e => setForm(p => ({ ...p, [k]: e.target.checked }));
  const toggleSpec = v => setSpecialties(prev => prev.includes(v) ? prev.filter(s => s !== v) : [...prev, v]);

  const addCert = () => {
    if (!newCert.name) return;
    setCertHistory(prev => [...prev, { name: newCert.name, date: newCert.date, notes: newCert.notes }]);
    setNewCert({ name: "", date: "", notes: "" });
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const specRatesArr = specialties.map(s => ({ service: s, rate: Number(specialtyRates[s]) || 0 }));
      await onSave({
        ...form,
        years_experience: form.years_experience ? Number(form.years_experience) : undefined,
        specialties,
        base_rate: baseRate !== "" ? Number(baseRate) : undefined,
        specialty_rates: specRatesArr,
        certification_history: certHistory,
        tarifa_dia_completo: rateDay !== "" ? Number(rateDay) : undefined,
        tarifa_medio_dia: rateHalf !== "" ? Number(rateHalf) : undefined,
      });
      onClose();
    } catch (e) {
      setError(e?.message || String(e));
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={!!tech} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Editar técnico</DialogTitle></DialogHeader>
        <div className="space-y-4 mt-2">
          {/* Rating (read-only) */}
          <div className="flex items-center gap-2 text-sm">
            <Star className="w-4 h-4 text-amber-500" />
            <span className="font-semibold">Rating: {tech.average_rating != null ? Number(tech.average_rating).toFixed(1) : "—"}</span>
            <span className="text-gray-400">· {tech.total_jobs ?? 0} trabajos</span>
          </div>

          {/* Contacto */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase mb-2">Contacto</p>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Nombre *</Label><Input className="mt-1" value={form.name} onChange={f("name")} /></div>
              <div><Label>Email *</Label><Input className="mt-1" value={form.email} onChange={f("email")} /></div>
              <div><Label>Teléfono</Label><Input className="mt-1" value={form.phone} onChange={f("phone")} /></div>
              <div><Label>WhatsApp</Label><Input className="mt-1" value={form.whatsapp} onChange={f("whatsapp")} /></div>
              <div><Label>Ciudad</Label><Input className="mt-1" value={form.city} onChange={f("city")} /></div>
              <div><Label>Zona de trabajo</Label><Input className="mt-1" value={form.work_zone} onChange={f("work_zone")} /></div>
            </div>
          </div>

          {/* Especialidades */}
          <div>
            <Label className="mb-2">Especialidades</Label>
            <div className="grid grid-cols-2 gap-2">
              {SPECIALTIES.map(s => {
                const on = specialties.includes(s.value);
                return (
                  <button key={s.value} type="button" onClick={() => toggleSpec(s.value)}
                    className="px-3 py-2.5 rounded-lg text-sm font-medium border-2 transition-all text-left"
                    style={{ borderColor: on ? "#013144" : "#e5e7eb", backgroundColor: on ? "#013144" : "white", color: on ? "white" : "#374151" }}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tarifas */}
          <div className="rounded-xl border border-gray-200 p-3 space-y-3 bg-gray-50/60">
            <p className="text-xs font-bold text-gray-500 uppercase">Tarifas (subcontratación por trabajo)</p>
            <div>
              <Label>Tarifa base general (MXN)</Label>
              <Input className="mt-1" type="number" min={0} value={baseRate} onChange={e => setBaseRate(e.target.value)} placeholder="0" />
            </div>
            {specialties.length > 0 && (
              <div>
                <Label className="mb-1">Tarifas por especialidad (override)</Label>
                <p className="text-xs text-gray-400 mb-1">Deja en 0 para usar la tarifa base</p>
                <div className="space-y-2">
                  {specialties.map(s => {
                    const lbl = SPECIALTIES.find(x => x.value === s)?.label || s;
                    return (
                      <div key={s} className="flex items-center gap-2">
                        <span className="text-sm flex-1">{lbl}</span>
                        <Input type="number" min={0} value={specialtyRates[s] ?? ""} onChange={e => setSpecialtyRates(prev => ({ ...prev, [s]: e.target.value }))} placeholder="0" className="w-28" />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Certificaciones / Cursos */}
          <div>
            <Label className="mb-1">Certificaciones / Cursos</Label>
            <div className="space-y-2 mb-2">
              {certHistory.length === 0 ? (
                <p className="text-xs text-gray-400">Sin cursos registrados.</p>
              ) : certHistory.map((c, i) => (
                <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-blue-50 border border-blue-100">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{c.name}</p>
                    <p className="text-xs text-gray-400">{c.date || ""}{c.notes ? ` · ${c.notes}` : ""}</p>
                  </div>
                  <button type="button" onClick={() => setCertHistory(prev => prev.filter((_, idx) => idx !== i))} className="p-1 rounded text-red-400 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Nombre del curso" value={newCert.name} onChange={e => setNewCert(p => ({ ...p, name: e.target.value }))} />
              <Input type="date" value={newCert.date} onChange={e => setNewCert(p => ({ ...p, date: e.target.value }))} />
            </div>
            <Input className="mt-2" placeholder="Notas (opcional)" value={newCert.notes} onChange={e => setNewCert(p => ({ ...p, notes: e.target.value }))} />
            <button type="button" onClick={addCert} disabled={!newCert.name}
              className="mt-2 flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
              <Plus className="w-4 h-4" /> Agregar curso
            </button>
          </div>

          {/* Experiencia */}
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Años de experiencia</Label><Input className="mt-1" type="number" value={form.years_experience} onChange={f("years_experience")} /></div>
          </div>
          <div><Label>Bio</Label><Textarea className="mt-1" value={form.bio} onChange={f("bio")} /></div>

          {/* Verificación */}
          <div className="flex gap-4 flex-wrap">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.identity_verified} onChange={fc("identity_verified")} /> Identidad verificada
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.background_checked} onChange={fc("background_checked")} /> Antecedentes OK
            </label>
          </div>

          {/* Estado */}
          <div className="flex gap-4 flex-wrap">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.active} onChange={fc("active")} /> Activo
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.accepting_orders} onChange={fc("accepting_orders")} /> Acepta órdenes
            </label>
          </div>

          {/* OpBiderRate legacy (mantener compatibilidad) */}
          <div className="rounded-lg border border-gray-200 p-3 bg-gray-50/60 space-y-2">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Tarifa por jornada</p>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Costo día completo</Label><Input className="mt-1" type="number" min={0} value={rateDay} onChange={e => setRateDay(e.target.value)} placeholder="0" /></div>
              <div><Label>Costo medio día</Label><Input className="mt-1" type="number" min={0} value={rateHalf} onChange={e => setRateHalf(e.target.value)} placeholder="0" /></div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm border border-red-200">{error}</div>
          )}
          <button onClick={handleSave} disabled={!form.name || !form.email || saving}
            className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#013144" }}>
            {saving ? (<span className="flex items-center justify-center gap-1"><Loader2 className="w-4 h-4 animate-spin" /> Guardando...</span>) : "Guardar cambios"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
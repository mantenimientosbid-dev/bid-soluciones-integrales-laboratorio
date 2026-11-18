import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AdminSidebar from "../components/AdminSidebar";
import { Plus, Trash2, Save, Loader2, FileText, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const SEGMENTOS = [
  { value: "condominio", label: "Condominio" },
  { value: "poliza_mantenimiento", label: "Póliza de mantenimiento" },
  { value: "negocio", label: "Negocio" },
  { value: "individual", label: "Individual (hogar)" },
];

const PENDING_NOTE = "Pendiente de cargar — escribe aquí el contenido real.";

export default function AdminFichas() {
  const queryClient = useQueryClient();
  const [activeSegmento, setActiveSegmento] = useState("condominio");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const { data: fichas = [] } = useQuery({
    queryKey: ["fichas-informativas"],
    queryFn: () => base44.entities.FichaInformativa.list(),
  });

  const { data: services = [] } = useQuery({
    queryKey: ["services-catalog"],
    queryFn: () => base44.entities.Service.list(),
  });

  useEffect(() => {
    const existing = fichas.find(f => f.segmento === activeSegmento);
    if (existing) {
      setForm(existing);
    } else {
      setForm({
        segmento: activeSegmento,
        titulo: "",
        bajada: "",
        introduccion: "",
        que_incluye: [],
        como_funciona: [],
        beneficios: "",
        has_planes: false,
        planes: [],
        cta_texto: "",
      });
    }
  }, [activeSegmento, fichas]);

  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const fv = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  async function handleSave() {
    setSaving(true);
    try {
      if (form.id) {
        await base44.entities.FichaInformativa.update(form.id, { ...form });
      } else {
        await base44.entities.FichaInformativa.create({ ...form });
      }
      queryClient.invalidateQueries({ queryKey: ["fichas-informativas"] });
    } catch (e) {
      alert("Error al guardar: " + (e?.message || e));
    } finally {
      setSaving(false);
    }
  }

  function addIncluye() {
    setForm(p => ({ ...p, que_incluye: [...(p.que_incluye || []), { titulo: "", descripcion: "", service_id: "", service_name: "" }] }));
  }
  function updateIncluye(i, field, val) {
    setForm(p => ({ ...p, que_incluye: p.que_incluye.map((it, idx) => idx === i ? { ...it, [field]: val } : it) }));
  }
  function removeIncluye(i) {
    setForm(p => ({ ...p, que_incluye: p.que_incluye.filter((_, idx) => idx !== i) }));
  }
  function linkService(i, serviceId) {
    const svc = services.find(s => s.id === serviceId);
    updateIncluye(i, "service_id", serviceId);
    updateIncluye(i, "service_name", svc?.name || "");
  }

  function addPaso() {
    setForm(p => ({ ...p, como_funciona: [...(p.como_funciona || []), { titulo: "", descripcion: "" }] }));
  }
  function updatePaso(i, field, val) {
    setForm(p => ({ ...p, como_funciona: p.como_funciona.map((it, idx) => idx === i ? { ...it, [field]: val } : it) }));
  }
  function removePaso(i) {
    setForm(p => ({ ...p, como_funciona: p.como_funciona.filter((_, idx) => idx !== i) }));
  }

  function addPlan() {
    setForm(p => ({ ...p, planes: [...(p.planes || []), { nombre: "", precio: 0, periodo: "", caracteristicas: [] }] }));
  }
  function updatePlan(i, field, val) {
    setForm(p => ({ ...p, planes: p.planes.map((pl, idx) => idx === i ? { ...pl, [field]: val } : pl) }));
  }
  function removePlan(i) {
    setForm(p => ({ ...p, planes: p.planes.filter((_, idx) => idx !== i) }));
  }

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-6 pt-6 pb-5 flex items-center gap-3 border-b border-gray-200 bg-white">
          <FileText className="w-6 h-6" style={{ color: BID_NAVY }} />
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">Fichas informativas</h1>
            <p className="text-sm text-gray-400 mt-0.5">Una ficha por segmento — el contenido lo cargas tú</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 flex gap-2 overflow-x-auto">
          {SEGMENTOS.map(seg => (
            <button
              key={seg.value}
              onClick={() => setActiveSegmento(seg.value)}
              className="px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all"
              style={{
                backgroundColor: activeSegmento === seg.value ? BID_NAVY : "white",
                color: activeSegmento === seg.value ? BID_GOLD : "#6B7280",
                border: `1px solid ${activeSegmento === seg.value ? BID_NAVY : "#E5E7EB"}`,
              }}
            >
              {seg.label}
            </button>
          ))}
        </div>

        {!form ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : (
          <div className="px-6 pb-8 pt-4 space-y-4 max-w-3xl">
            {/* Pendiente note */}
            {!form.titulo && (
              <div className="rounded-xl p-3 text-sm flex items-center gap-2" style={{ background: "#FFF6D6", border: "1px solid #FFCC16", color: "#013144" }}>
                <span style={{ color: BID_GOLD }}>⚠</span> {PENDING_NOTE}
              </div>
            )}

            {/* Básico */}
            <Section title="Contenido principal">
              <Field label="Título de la ficha">
                <Input value={form.titulo || ""} onChange={f("titulo")} placeholder="Ej. Mantenimiento integral para tu condominio" />
              </Field>
              <Field label="Bajada (una línea de propuesta de valor)">
                <Input value={form.bajada || ""} onChange={f("bajada")} placeholder="Ej. Soluciones de mantenimiento profesional para áreas comunes" />
              </Field>
              <Field label="Introducción (2-3 líneas)">
                <Textarea rows={3} value={form.introduccion || ""} onChange={f("introduccion")} placeholder="Texto introductorio..." />
              </Field>
            </Section>

            {/* Qué incluye */}
            <Section title="Qué incluye">
              {(form.que_incluye || []).map((item, i) => (
                <div key={i} className="rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50">
                  <div className="flex items-start gap-2">
                    <Input className="flex-1" placeholder="Título del punto" value={item.titulo} onChange={e => updateIncluye(i, "titulo", e.target.value)} />
                    <button onClick={() => removeIncluye(i)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                  </div>
                  <Input placeholder="Descripción (opcional)" value={item.descripcion} onChange={e => updateIncluye(i, "descripcion", e.target.value)} />
                  <div className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-gray-400 shrink-0" />
                    <Select value={item.service_id || ""} onValueChange={v => linkService(i, v)}>
                      <SelectTrigger className="flex-1 h-9"><SelectValue placeholder="Ligar servicio del catálogo (opcional)" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={null}>(Sin servicio ligado)</SelectItem>
                        {services.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
              <button onClick={addIncluye} className="flex items-center gap-1.5 text-sm font-semibold py-2 px-3 rounded-lg" style={{ color: BID_NAVY, border: `1px dashed ${BID_NAVY}` }}>
                <Plus className="w-4 h-4" /> Agregar punto
              </button>
            </Section>

            {/* Cómo funciona */}
            <Section title="Cómo funciona (pasos del proceso)">
              {(form.como_funciona || []).map((step, i) => (
                <div key={i} className="rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50">
                  <div className="flex items-start gap-2">
                    <span className="flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold shrink-0" style={{ background: BID_NAVY, color: BID_GOLD }}>{i + 1}</span>
                    <Input className="flex-1" placeholder="Título del paso" value={step.titulo} onChange={e => updatePaso(i, "titulo", e.target.value)} />
                    <button onClick={() => removePaso(i)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                  </div>
                  <Input placeholder="Descripción (opcional)" value={step.descripcion} onChange={e => updatePaso(i, "descripcion", e.target.value)} />
                </div>
              ))}
              <button onClick={addPaso} className="flex items-center gap-1.5 text-sm font-semibold py-2 px-3 rounded-lg" style={{ color: BID_NAVY, border: `1px dashed ${BID_NAVY}` }}>
                <Plus className="w-4 h-4" /> Agregar paso
              </button>
            </Section>

            {/* Beneficios */}
            <Section title="Beneficios y garantía">
              <Textarea rows={4} value={form.beneficios || ""} onChange={f("beneficios")} placeholder="Beneficios clave, garantía, respaldo..." />
            </Section>

            {/* Planes */}
            <Section title="Planes / Precios (opcional)">
              <div className="flex items-center justify-between py-2">
                <span className="text-sm text-gray-600">¿Esta ficha incluye planes comparables?</span>
                <Switch checked={!!form.has_planes} onCheckedChange={fv("has_planes")} />
              </div>
              {form.has_planes && (
                <>
                  {(form.planes || []).map((plan, i) => (
                    <div key={i} className="rounded-xl border border-gray-200 p-3 space-y-2 bg-gray-50">
                      <div className="flex items-start gap-2">
                        <Input className="flex-1" placeholder="Nombre del plan" value={plan.nombre} onChange={e => updatePlan(i, "nombre", e.target.value)} />
                        <button onClick={() => removePlan(i)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                      </div>
                      <div className="flex gap-2">
                        <Input type="number" placeholder="Precio" value={plan.precio || 0} onChange={e => updatePlan(i, "precio", Number(e.target.value))} className="w-32" />
                        <Input placeholder="Periodo (ej. /mes)" value={plan.periodo || ""} onChange={e => updatePlan(i, "periodo", e.target.value)} />
                      </div>
                      <Textarea rows={3} placeholder="Características (una por línea)" value={(plan.caracteristicas || []).join("\n")} onChange={e => updatePlan(i, "caracteristicas", e.target.value.split("\n").filter(Boolean))} />
                    </div>
                  ))}
                  <button onClick={addPlan} className="flex items-center gap-1.5 text-sm font-semibold py-2 px-3 rounded-lg" style={{ color: BID_NAVY, border: `1px dashed ${BID_NAVY}` }}>
                    <Plus className="w-4 h-4" /> Agregar plan
                  </button>
                </>
              )}
            </Section>

            {/* CTA */}
            <Section title="Llamado a la acción">
              <Textarea rows={2} value={form.cta_texto || ""} onChange={f("cta_texto")} placeholder="Ej. Contáctanos hoy para una evaluación gratuita" />
              <p className="text-xs text-gray-400">Los datos de contacto (tel, email, web) se agregan automáticamente del Design System.</p>
            </Section>

            {/* Save */}
            <div className="sticky bottom-4 flex justify-end pt-2">
              <Button onClick={handleSave} disabled={saving} className="font-bold" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                Guardar ficha
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)" }}>
      <h2 className="font-bold text-gray-900 mb-3 text-sm uppercase tracking-wider">{title}</h2>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <Label className="text-sm font-semibold text-gray-700">{label}</Label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
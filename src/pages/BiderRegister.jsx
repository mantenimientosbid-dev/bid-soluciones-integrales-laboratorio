import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import { Wrench, ChevronLeft, CheckCircle2, Sparkles } from "lucide-react";
import HomeButton from "../components/HomeButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DocUploadField from "../components/bider/DocUploadField";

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

const DOC_TYPES = [
  { type: "ine", label: "INE / Identificación *", hint: "Obligatorio" },
  { type: "comprobante", label: "Comprobante de domicilio *", hint: "Obligatorio" },
  { type: "foto", label: "Tu foto", hint: "Opcional" },
  { type: "certificado", label: "Certificados / Cartas", hint: "Opcional" },
];

export default function BiderRegister() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({
    full_name: "", phone: "", email: "", whatsapp: "", work_zone: "", years_experience: "", skills: "",
  });
  const [selectedSpecs, setSelectedSpecs] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [uploadingType, setUploadingType] = useState(null);
  const [error, setError] = useState("");

  const set = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const toggleSpec = (val) => setSelectedSpecs(prev =>
    prev.includes(val) ? prev.filter(v => v !== val) : [...prev, val]
  );

  const handleDocUpload = async (type, file) => {
    if (!file) return;
    setUploadingType(type);
    setError("");
    try {
      const res = await base44.integrations.Core.UploadFile({ file });
      setDocuments(prev => [...prev.filter(d => d.type !== type), { type, name: file.name, url: res.file_url }]);
    } catch (e) { setError("Error al subir documento: " + e.message); }
    setUploadingType(null);
  };

  const removeDoc = (type) => setDocuments(prev => prev.filter(d => d.type !== type));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (selectedSpecs.length === 0) { setError("Selecciona al menos una especialidad."); return; }
    if (!documents.find(d => d.type === "ine")) { setError("Sube tu INE / identificación."); return; }
    if (!documents.find(d => d.type === "comprobante")) { setError("Sube tu comprobante de domicilio."); return; }

    setLoading(true);
    try {
      await base44.entities.BiderApplication.create({
        full_name: form.full_name,
        phone: form.phone,
        email: form.email,
        whatsapp: form.whatsapp,
        work_zone: form.work_zone,
        specialty: "general",
        selected_specialties: selectedSpecs,
        years_experience: Number(form.years_experience) || 0,
        skills: form.skills,
        documents,
        status: "recibida",
      });
      setSubmitted(true);
    } catch (e) { setError(e.message || "No se pudo enviar la solicitud. Intenta de nuevo."); }
    setLoading(false);
  };

  // Pantalla de confirmación
  if (submitted) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col max-w-lg mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <button onClick={() => navigate("/bider")} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
            <ChevronLeft className="w-4 h-4" /> Volver
          </button>
          <HomeButton variant="light" />
        </div>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl shadow-lg p-8 text-center mt-8">
          <div className="w-20 h-20 mx-auto rounded-full flex items-center justify-center mb-5"
            style={{ backgroundColor: "#FFCC16" }}>
            <CheckCircle2 className="w-10 h-10" style={{ color: "#013144" }} />
          </div>
          <h1 className="text-2xl font-bold mb-2" style={{ color: "#013144" }}>¡Gracias!</h1>
          <p className="text-gray-600 text-sm leading-relaxed mb-6">
            Recibimos tu solicitud. La revisaremos y te contactaremos.
          </p>
          <Button onClick={() => navigate("/")} className="w-full h-12 font-bold text-base rounded-xl"
            style={{ backgroundColor: "#013144", color: "white" }}>
            Volver al inicio
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col max-w-lg mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <button onClick={() => navigate("/bider")} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          <ChevronLeft className="w-4 h-4" /> Volver
        </button>
        <HomeButton variant="light" />
      </div>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: "#013144" }}>
            <Wrench className="w-6 h-6" style={{ color: "#FFCC16" }} />
          </div>
          <div>
            <h1 className="text-2xl font-bold" style={{ color: "#013144" }}>Regístrate como Bider</h1>
            <p className="text-sm text-gray-500">Únete al equipo de técnicos de BID</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>
          )}

          {/* Nombre */}
          <div>
            <Label htmlFor="full_name">Nombre completo *</Label>
            <Input id="full_name" value={form.full_name} onChange={e => set("full_name", e.target.value)}
              placeholder="Tu nombre completo" required className="mt-1 rounded-xl h-12" />
          </div>

          {/* Teléfono + Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="phone">Teléfono *</Label>
              <Input id="phone" type="tel" value={form.phone} onChange={e => set("phone", e.target.value)}
                placeholder="+52 55..." required className="mt-1 rounded-xl h-12" />
            </div>
            <div>
              <Label htmlFor="email">Email *</Label>
              <Input id="email" type="email" value={form.email} onChange={e => set("email", e.target.value)}
                placeholder="tu@email.com" required className="mt-1 rounded-xl h-12" />
            </div>
          </div>

          {/* WhatsApp */}
          <div>
            <Label htmlFor="whatsapp">WhatsApp *</Label>
            <Input id="whatsapp" type="tel" value={form.whatsapp} onChange={e => set("whatsapp", e.target.value)}
              placeholder="+52 55..." required className="mt-1 rounded-xl h-12" />
          </div>

          {/* Zona */}
          <div>
            <Label htmlFor="work_zone">Zona / Colonia donde trabajas *</Label>
            <Input id="work_zone" value={form.work_zone} onChange={e => set("work_zone", e.target.value)}
              placeholder="Ej. Coyoacán, CDMX" required className="mt-1 rounded-xl h-12" />
          </div>

          {/* Especialidades (multi-select) */}
          <div>
            <Label className="mb-1">Especialidades que solicitas *</Label>
            <p className="text-xs text-gray-400 mb-2">Selecciona todas las que apliquen</p>
            <div className="grid grid-cols-2 gap-2">
              {SPECIALTIES.map(s => {
                const on = selectedSpecs.includes(s.value);
                return (
                  <button key={s.value} type="button" onClick={() => toggleSpec(s.value)}
                    className="px-3 py-3 rounded-xl text-sm font-medium border-2 transition-all text-left"
                    style={{
                      borderColor: on ? "#013144" : "#e5e7eb",
                      backgroundColor: on ? "#013144" : "white",
                      color: on ? "white" : "#374151",
                    }}>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Experiencia + aptitudes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <Label htmlFor="years_experience">Años de experiencia</Label>
              <Input id="years_experience" type="number" min={0} value={form.years_experience}
                onChange={e => set("years_experience", e.target.value)} placeholder="0" className="mt-1 rounded-xl h-12" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="skills">Experiencia / Aptitudes</Label>
              <Textarea id="skills" value={form.skills} onChange={e => set("skills", e.target.value)}
                placeholder="Cuéntanos sobre tu experiencia, trabajos anteriores, habilidades..."
                rows={2} className="mt-1 rounded-xl" />
            </div>
          </div>

          {/* Documentos */}
          <div>
            <div className="flex items-center gap-1.5 mb-2">
              <Label className="mb-0">Documentos</Label>
            </div>
            <p className="text-xs text-gray-400 mb-3">Puedes tomar una foto o subir un archivo</p>
            <div className="space-y-3">
              {DOC_TYPES.map(d => (
                <DocUploadField
                  key={d.type}
                  label={d.label}
                  hint={d.hint}
                  doc={documents.find(doc => doc.type === d.type)}
                  uploading={uploadingType === d.type}
                  onUpload={(file) => handleDocUpload(d.type, file)}
                  onRemove={() => removeDoc(d.type)}
                />
              ))}
            </div>
          </div>

          {/* Submit */}
          <Button type="submit" disabled={loading}
            className="w-full h-14 font-bold text-base rounded-xl mt-2"
            style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
            {loading ? "Enviando..." : (<><Sparkles className="w-5 h-5 mr-1.5 inline" />Enviar solicitud</>)}
          </Button>

          <p className="text-xs text-center text-gray-400">
            Tu solicitud será revisada por nuestro equipo. Te contactaremos pronto.
          </p>
        </form>
      </motion.div>
    </div>
  );
}
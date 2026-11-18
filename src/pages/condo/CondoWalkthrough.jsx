import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera, ChevronRight, ArrowLeft, CheckCircle, Loader2,
  Building2, User, Mail, Phone, Hash, Plus, X, Send,
  FileText, Download, Home, Waves, Dumbbell, Trees, Shield, Calendar,
  MapPin, AlertTriangle
} from "lucide-react";
import CondoMaintenancePlans from "../../components/condo/CondoMaintenancePlans";
import AddressAutocomplete from "../../components/AddressAutocomplete";

const AREAS = [
  { id: "jardin",          label: "Jardín",           emoji: "🌿" },
  { id: "pasillo",         label: "Pasillos",         emoji: "🚶" },
  { id: "alberca",         label: "Alberca",          emoji: "🏊" },
  { id: "estacionamiento", label: "Estacionamiento",  emoji: "🅿️" },
  { id: "seguridad",       label: "Seguridad",        emoji: "🔒" },
  { id: "fachada",         label: "Fachada",          emoji: "🏢" },
  { id: "azotea",          label: "Azotea",           emoji: "🏠" },
  { id: "otro",            label: "Otro",             emoji: "📌" },
];

const AMENIDADES = [
  { id: "casa_club",   label: "Casa Club",        icon: Home },
  { id: "alberca",     label: "Alberca",          icon: Waves },
  { id: "juegos",      label: "Área de Juegos",   icon: Trees },
  { id: "gimnasio",    label: "Gimnasio",         icon: Dumbbell },
  { id: "salon",       label: "Salón de Eventos", icon: Calendar },
  { id: "vigilancia",  label: "Vigilancia 24h",   icon: Shield },
];

const STEPS = ["Perfil", "Walkthrough", "Problemas", "Planes y PDF"];

export default function CondoWalkthrough() {
  const navigate = useNavigate();
  const fileInputRef = useRef();
  const [currentArea, setCurrentArea] = useState(null);
  const [step, setStep] = useState(0);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [downloadLoading, setDownloadLoading] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [profile, setProfile] = useState({
    condoName: "", address: "", city: "", adminName: "",
    adminEmail: "", adminPhone: "", totalUnits: "", amenidades: [],
  });

  const [photos, setPhotos] = useState([]);
  const [uploadingArea, setUploadingArea] = useState(null);

  // Auto-load condo data from logged-in admin
  useEffect(() => {
    base44.auth.me().then(async (user) => {
      if (user) {
        const updates = {
          adminName: user.full_name || "",
          adminEmail: user.email || "",
          adminPhone: user.phone || "",
        };
        if (user.condo_id) {
          const condos = await base44.entities.Condo.filter({ id: user.condo_id });
          const condo = condos[0];
          if (condo) {
            const amenidades = AMENIDADES
              .filter(am => condo[`has_${am.id}`])
              .map(am => am.id);
            updates.condoName = condo.name || "";
            updates.address = condo.location || "";
            updates.city = condo.city || "";
            updates.totalUnits = String(condo.total_units || "");
            updates.amenidades = amenidades;
          }
        }
        setProfile(prev => ({ ...prev, ...updates }));
      }
    }).catch(() => {}).finally(() => setLoadingProfile(false));
  }, []);

  const handleProfileChange = (field, value) =>
    setProfile(prev => ({ ...prev, [field]: value }));

  const toggleAmenidad = (id) => {
    setProfile(prev => ({
      ...prev,
      amenidades: prev.amenidades.includes(id)
        ? prev.amenidades.filter(a => a !== id)
        : [...prev.amenidades, id],
    }));
  };

  const profileValid = profile.condoName && profile.address && profile.adminName && profile.adminEmail;

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !currentArea) return;
    setUploadingArea(currentArea);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    const photoId = Date.now();
    setPhotos(prev => [...prev, { id: photoId, areaId: currentArea, url: file_url, analyzing: true, issue: null }]);
    setUploadingArea(null);
    e.target.value = "";

    const areaLabel = AREAS.find(a => a.id === currentArea)?.label || currentArea;
    const result = await base44.integrations.Core.InvokeLLM({
      prompt: `Eres experto en mantenimiento de condominios. Analiza esta imagen del área "${areaLabel}".
Detecta el problema principal visible. Responde SOLO con JSON:
{
  "issue_title": "Descripción breve (máx 8 palabras)",
  "category": "eléctrico|plomería|jardinería|limpieza|seguridad|carpintería|pintura|impermeabilización|general",
  "severity": "bajo|medio|urgente|ninguno",
  "priority": "baja|media|alta|urgente",
  "service": "servicio de mantenimiento recomendado",
  "price_min": 500,
  "price_max": 2000
}`,
      file_urls: [file_url],
      response_json_schema: {
        type: "object",
        properties: {
          issue_title: { type: "string" },
          category:    { type: "string" },
          severity:    { type: "string" },
          priority:    { type: "string" },
          service:     { type: "string" },
          price_min:   { type: "number" },
          price_max:   { type: "number" },
        },
      },
    });
    setPhotos(prev => prev.map(p => p.id === photoId ? { ...p, analyzing: false, issue: result } : p));
  };

  const removePhoto = (photoId) => setPhotos(prev => prev.filter(p => p.id !== photoId));
  const issues = photos.filter(p => p.issue && p.issue.severity !== "ninguno");
  const areaPhotoCount = (areaId) => photos.filter(p => p.areaId === areaId).length;
  const areaIssueCount = (areaId) => photos.filter(p => p.areaId === areaId && p.issue && p.issue.severity !== "ninguno").length;

  const handleDownloadPDF = async () => {
    setDownloadLoading(true);
    const res = await base44.functions.invoke("generateCondoPDF", { profile, issues });
    const url = res.data?.pdf_url;
    if (url) {
      try {
        // Fetch as blob so download works on mobile/tablet/desktop
        const response = await fetch(url);
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `reporte-${(profile.condoName || 'condominio').replace(/\s+/g, '-').toLowerCase()}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
      } catch {
        // Fallback: open in new tab
        window.open(url, "_blank");
      }
    }
    setDownloadLoading(false);
  };

  const handleSendEmail = async () => {
    setSendingEmail(true);
    await base44.functions.invoke("generateCondoPDF", { profile, issues });
    setSendingEmail(false);
    setEmailSent(true);
  };

  if (loadingProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <Loader2 className="w-8 h-8 text-[#1E3A8A] animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Header — full width, sticky */}
      <div className="bg-[#0F2554] px-4 sm:px-8 pt-6 pb-4 sticky top-0 z-20 shadow-lg">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => step === 0 ? navigate("/condo") : setStep(s => s - 1)}
              className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-all"
            >
              <ArrowLeft className="w-4 h-4 text-white" />
            </button>
            <div className="flex flex-col items-center">
              <span className="text-white font-bold text-sm sm:text-base">Diagnóstico de Condominio</span>
              {profile.condoName && <span className="text-white/50 text-xs">{profile.condoName}</span>}
            </div>
            <div className="w-9" />
          </div>

          {/* Step indicators */}
          <div className="flex items-center">
            {STEPS.map((s, i) => (
              <React.Fragment key={i}>
                <div className={`flex items-center gap-1.5 transition-all ${i < step ? "opacity-70" : i === step ? "opacity-100" : "opacity-30"}`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all shrink-0 ${
                    i < step ? "bg-green-400 text-white" : i === step ? "bg-white text-[#0F2554]" : "bg-white/20 text-white"
                  }`}>
                    {i < step ? "✓" : i + 1}
                  </div>
                  <span className="text-white text-xs font-medium hidden md:block whitespace-nowrap">{s}</span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`flex-1 h-0.5 rounded-full mx-1.5 transition-all ${i < step ? "bg-green-400" : "bg-white/20"}`} />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6">
        <AnimatePresence mode="wait">

          {/* ─── STEP 0: Perfil ─── */}
          {step === 0 && (
            <motion.div key="step0" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-6">
                <h2 className="text-2xl font-black text-[#0F2554] mb-1">Perfil del Condominio</h2>
                <p className="text-gray-500 text-sm">Verifica o completa los datos antes de iniciar el recorrido</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
                {/* Condo info */}
                <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3 shadow-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <Building2 className="w-4 h-4 text-[#1E3A8A]" />
                    <p className="text-xs font-bold text-[#0F2554] uppercase tracking-wider">Información del Condominio</p>
                  </div>
                  <input
                    value={profile.condoName}
                    onChange={e => handleProfileChange("condoName", e.target.value)}
                    placeholder="Nombre del condominio *"
                    className="w-full h-11 border border-gray-200 rounded-xl px-3 text-sm focus:outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                  <AddressAutocomplete
                    value={profile.address}
                    onChange={val => handleProfileChange("address", val)}
                    placeholder="Dirección completa *"
                    onPlaceSelected={(place) => {
                      const comps = place.address_components || [];
                      const get = (type) => comps.find(c => c.types.includes(type))?.long_name || "";
                      const city = get("locality") || get("sublocality_level_1") || get("administrative_area_level_2");
                      if (city) handleProfileChange("city", city);
                    }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={profile.city}
                      onChange={e => handleProfileChange("city", e.target.value)}
                      placeholder="Ciudad"
                      className="h-11 border border-gray-200 rounded-xl px-3 text-sm focus:outline-none focus:border-blue-400"
                    />
                    <div className="relative">
                      <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="number"
                        value={profile.totalUnits}
                        onChange={e => handleProfileChange("totalUnits", e.target.value)}
                        placeholder="Nº de casas"
                        className="w-full h-11 border border-gray-200 rounded-xl pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400"
                      />
                    </div>
                  </div>
                </div>

                {/* Admin info */}
                <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3 shadow-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <User className="w-4 h-4 text-[#1E3A8A]" />
                    <p className="text-xs font-bold text-[#0F2554] uppercase tracking-wider">Datos del Administrador</p>
                  </div>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      value={profile.adminName}
                      onChange={e => handleProfileChange("adminName", e.target.value)}
                      placeholder="Nombre completo *"
                      className="w-full h-11 border border-gray-200 rounded-xl pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="email"
                      value={profile.adminEmail}
                      onChange={e => handleProfileChange("adminEmail", e.target.value)}
                      placeholder="Correo electrónico * (recibirá el PDF)"
                      className="w-full h-11 border border-gray-200 rounded-xl pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="tel"
                      value={profile.adminPhone}
                      onChange={e => handleProfileChange("adminPhone", e.target.value)}
                      placeholder="Teléfono del administrador"
                      className="w-full h-11 border border-gray-200 rounded-xl pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400"
                    />
                  </div>
                </div>
              </div>

              {/* Amenidades */}
              <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-6 shadow-sm">
                <p className="text-xs font-bold text-[#0F2554] uppercase tracking-wider mb-3">Áreas y Amenidades del Condominio</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {AMENIDADES.map(am => {
                    const Icon = am.icon;
                    const active = profile.amenidades.includes(am.id);
                    return (
                      <button
                        key={am.id}
                        onClick={() => toggleAmenidad(am.id)}
                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 text-xs font-semibold transition-all ${
                          active ? "border-[#1E3A8A] bg-[#1E3A8A]/5 text-[#1E3A8A]" : "border-gray-200 text-gray-500 hover:border-gray-300"
                        }`}
                      >
                        <Icon className={`w-5 h-5 ${active ? "text-[#1E3A8A]" : "text-gray-400"}`} />
                        <span className="text-center leading-tight">{am.label}</span>
                        {active && <CheckCircle className="w-3.5 h-3.5 text-[#1E3A8A]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={() => setStep(1)}
                disabled={!profileValid}
                className="w-full sm:w-auto sm:px-12 h-14 bg-[#1E3A8A] hover:bg-[#0F2554] text-white rounded-2xl font-bold text-base disabled:opacity-40 flex items-center justify-center gap-2 transition-all shadow-lg"
              >
                Iniciar Walkthrough de Fotos <ChevronRight className="w-5 h-5" />
              </button>
            </motion.div>
          )}

          {/* ─── STEP 1: Captura de Fotos ─── */}
          {step === 1 && (
            <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-5">
                <h2 className="text-2xl font-black text-[#0F2554] mb-1">Recorrido Fotográfico</h2>
                <p className="text-gray-500 text-sm">Toca el botón <strong>+</strong> de cada área para capturar. La IA analiza automáticamente.</p>
              </div>

              {/* Summary banner */}
              {photos.length > 0 && (
                <div className="bg-[#1E3A8A] rounded-2xl p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-white">
                    <p className="font-bold text-sm">{photos.filter(p => !p.analyzing).length} fotos analizadas · {issues.length} problemas</p>
                    <p className="text-white/60 text-xs">Estimado: ${issues.reduce((s,i) => s + (i.issue?.price_min || 0), 0).toLocaleString()} MXN</p>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {["urgente","alta","media"].map(pr => {
                      const c = issues.filter(i => i.issue?.priority === pr).length;
                      return c > 0 ? (
                        <span key={pr} className={`text-xs px-3 py-1 rounded-full font-bold ${
                          pr === "urgente" ? "bg-red-500 text-white" :
                          pr === "alta" ? "bg-orange-500 text-white" : "bg-blue-400 text-white"
                        }`}>{c} {pr}</span>
                      ) : null;
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 mb-6">
                {AREAS.map(area => {
                  const count = areaPhotoCount(area.id);
                  const issueCount = areaIssueCount(area.id);
                  const areaPhotos = photos.filter(p => p.areaId === area.id);
                  const isUploading = uploadingArea === area.id;
                  return (
                    <div key={area.id} className={`bg-white rounded-2xl border overflow-hidden shadow-sm transition-all ${
                      issueCount > 0 ? "border-orange-200" : count > 0 ? "border-green-200" : "border-gray-100"
                    }`}>
                      <div className="flex items-center justify-between p-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">{area.emoji}</span>
                          <div>
                            <p className="font-bold text-[#0F2554] text-sm">{area.label}</p>
                            <p className="text-xs text-gray-400">
                              {count === 0 ? "Sin fotos" : `${count} foto${count > 1 ? "s" : ""} · ${issueCount > 0 ? `${issueCount} problema${issueCount > 1 ? "s" : ""}` : "✓ OK"}`}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => { setCurrentArea(area.id); fileInputRef.current?.click(); }}
                          disabled={isUploading}
                          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                            isUploading ? "bg-gray-100" : "bg-[#1E3A8A] hover:bg-[#0F2554] active:scale-95"
                          }`}
                        >
                          {isUploading ? <Loader2 className="w-4 h-4 text-gray-400 animate-spin" /> : <Plus className="w-5 h-5 text-white" />}
                        </button>
                      </div>
                      {areaPhotos.length > 0 && (
                        <div className="px-3 pb-3 flex gap-2 flex-wrap border-t border-gray-50 pt-3">
                          {areaPhotos.map(p => (
                            <div key={p.id} className="relative group">
                              <img src={p.url} alt="" className="w-14 h-14 rounded-lg object-cover" />
                              {p.analyzing && (
                                <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                                  <Loader2 className="w-4 h-4 text-white animate-spin" />
                                </div>
                              )}
                              {!p.analyzing && p.issue?.severity !== "ninguno" && p.issue && (
                                <div className={`absolute bottom-0 left-0 right-0 rounded-b-lg py-0.5 text-center text-[8px] font-bold ${
                                  p.issue.priority === "urgente" ? "bg-red-500 text-white" :
                                  p.issue.priority === "alta" ? "bg-orange-500 text-white" : "bg-blue-500 text-white"
                                }`}>{p.issue.priority}</div>
                              )}
                              {!p.analyzing && p.issue?.severity === "ninguno" && (
                                <div className="absolute bottom-0 left-0 right-0 rounded-b-lg py-0.5 text-center text-[8px] font-bold bg-green-500 text-white">OK</div>
                              )}
                              <button
                                onClick={() => removePhoto(p.id)}
                                className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <X className="w-3 h-3 text-white" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoSelect} />

              <button
                onClick={() => setStep(2)}
                disabled={photos.length === 0 || photos.some(p => p.analyzing)}
                className="w-full sm:w-auto sm:px-12 h-14 bg-[#1E3A8A] hover:bg-[#0F2554] text-white rounded-2xl font-bold text-base disabled:opacity-40 flex items-center justify-center gap-2 transition-all shadow-lg"
              >
                {photos.some(p => p.analyzing)
                  ? <><Loader2 className="w-5 h-5 animate-spin" /> Analizando imágenes...</>
                  : <>Ver {issues.length} problema{issues.length !== 1 ? "s" : ""} detectado{issues.length !== 1 ? "s" : ""} <ChevronRight className="w-5 h-5" /></>
                }
              </button>
            </motion.div>
          )}

          {/* ─── STEP 2: Revisión ─── */}
          {step === 2 && (
            <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-5">
                <h2 className="text-2xl font-black text-[#0F2554] mb-1">Problemas Detectados</h2>
                <p className="text-gray-500 text-sm">{issues.length} problema{issues.length !== 1 ? "s" : ""} en <strong>{profile.condoName}</strong></p>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {[
                  { label: "Urgentes", color: "bg-red-50 border-red-100 text-red-600", count: issues.filter(i => i.issue?.priority === "urgente").length },
                  { label: "Alta",     color: "bg-orange-50 border-orange-100 text-orange-600", count: issues.filter(i => i.issue?.priority === "alta").length },
                  { label: "Media",    color: "bg-blue-50 border-blue-100 text-blue-600", count: issues.filter(i => i.issue?.priority === "media").length },
                  { label: "Baja",     color: "bg-gray-50 border-gray-100 text-gray-600", count: issues.filter(i => i.issue?.priority === "baja").length },
                ].map(s => (
                  <div key={s.label} className={`rounded-2xl border p-4 text-center ${s.color}`}>
                    <div className="text-3xl font-black">{s.count}</div>
                    <div className="text-xs font-semibold mt-0.5">{s.label}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-6">
                {issues.map(photo => {
                  const area = AREAS.find(a => a.id === photo.areaId);
                  const prCol = photo.issue.priority === "urgente" ? "bg-red-100 text-red-700 border-red-200" :
                    photo.issue.priority === "alta" ? "bg-orange-100 text-orange-700 border-orange-200" :
                    photo.issue.priority === "media" ? "bg-blue-100 text-blue-700 border-blue-200" :
                    "bg-gray-100 text-gray-700 border-gray-200";
                  return (
                    <div key={photo.id} className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                      <img src={photo.url} alt="" className="w-full h-36 object-cover" />
                      <div className="p-3">
                        <div className="flex items-start justify-between gap-2 mb-1.5">
                          <p className="font-bold text-[#0F2554] text-sm leading-snug">{photo.issue.issue_title}</p>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border shrink-0 ${prCol}`}>
                            {photo.issue.priority}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mb-1">{area?.emoji} {area?.label} · {photo.issue.category}</p>
                        <p className="text-xs font-bold text-[#1E3A8A]">
                          ${photo.issue.price_min?.toLocaleString()} – ${photo.issue.price_max?.toLocaleString()} MXN
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Total */}
              <div className="bg-[#0F2554] rounded-2xl p-5 mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-white/60 text-sm">Estimado total de mantenimientos</p>
                  <p className="text-3xl font-black text-white">${issues.reduce((s,i) => s + (i.issue?.price_min || 0), 0).toLocaleString()} <span className="text-base font-normal text-white/50">MXN</span></p>
                </div>
                <button
                  onClick={() => setStep(3)}
                  className="h-12 px-8 bg-[#F59E0B] hover:bg-[#fbbf24] text-[#1E2A5A] rounded-xl font-bold text-sm flex items-center gap-2 transition-all"
                >
                  Ver Planes y PDF <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}

          {/* ─── STEP 3: Planes + PDF ─── */}
          {step === 3 && (
            <motion.div key="step3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-5">
                <h2 className="text-2xl font-black text-[#0F2554] mb-1">Planes de Mantenimiento</h2>
                <p className="text-gray-500 text-sm">Elige cómo distribuir los {issues.length} mantenimientos para presentar al administrador</p>
              </div>

              <CondoMaintenancePlans issues={issues} />

              {/* PDF Card */}
              <div className="mt-6 bg-gradient-to-br from-[#0F2554] to-[#1a3a7a] rounded-2xl p-5 sm:p-6 shadow-xl">
                <div className="flex items-start gap-4 mb-4">
                  <div className="w-12 h-12 bg-white/15 rounded-xl flex items-center justify-center shrink-0">
                    <FileText className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <p className="text-white font-black text-lg leading-tight">Reporte PDF Profesional</p>
                    <p className="text-white/60 text-sm mt-0.5">Con logo BID · Fotos · Problemas · 4 Planes de mantenimiento</p>
                    <p className="text-white/40 text-xs mt-1">Se enviará a: <strong className="text-white/70">{profile.adminEmail}</strong></p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4 text-white/60 text-xs">
                  <div className="bg-white/10 rounded-xl px-3 py-2 flex items-center gap-2">
                    <Building2 className="w-4 h-4" />
                    <span>{profile.condoName}</span>
                  </div>
                  <div className="bg-white/10 rounded-xl px-3 py-2 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4" />
                    <span>{issues.length} problemas detectados</span>
                  </div>
                  <div className="bg-white/10 rounded-xl px-3 py-2 flex items-center gap-2">
                    <User className="w-4 h-4" />
                    <span>{profile.adminName}</span>
                  </div>
                </div>

                {emailSent ? (
                  <div className="bg-green-500/25 border border-green-400/40 rounded-xl p-4 flex items-center gap-3">
                    <CheckCircle className="w-6 h-6 text-green-400 shrink-0" />
                    <div>
                      <p className="text-green-300 font-bold text-sm">¡PDF enviado exitosamente!</p>
                      <p className="text-green-400/70 text-xs">Revisado en: {profile.adminEmail}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      onClick={handleDownloadPDF}
                      disabled={downloadLoading}
                      className="flex-1 h-13 py-3.5 bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition-all"
                    >
                      {downloadLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                      Descargar PDF
                    </button>
                    <button
                      onClick={handleSendEmail}
                      disabled={sendingEmail}
                      className="flex-1 h-13 py-3.5 bg-[#F59E0B] hover:bg-[#fbbf24] text-[#1E2A5A] rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-amber-900/30"
                    >
                      {sendingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      {sendingEmail ? "Generando y enviando..." : "Enviar por Email"}
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => navigate("/condo/dashboard/admin")}
                  className="flex-1 h-12 border-2 border-gray-200 text-gray-600 hover:border-gray-300 rounded-2xl font-semibold text-sm transition-all"
                >
                  Ir al panel de administración
                </button>
                <button
                  onClick={() => { setStep(0); setPhotos([]); setEmailSent(false); }}
                  className="flex-1 h-12 border-2 border-blue-200 text-[#1E3A8A] hover:bg-blue-50 rounded-2xl font-semibold text-sm transition-all"
                >
                  Nuevo diagnóstico
                </button>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>
    </div>
  );
}
import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Camera, X, ArrowLeft, CheckCircle, Loader2, Sparkles, Home, Building2
} from "lucide-react";
import HomeButton from "../../components/HomeButton";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const AREAS = [
  { id: "jardin",          label: "Jardín",           emoji: "🌿" },
  { id: "pasillo",         label: "Pasillo",          emoji: "🚶" },
  { id: "alberca",         label: "Alberca",          emoji: "🏊" },
  { id: "estacionamiento", label: "Estacionamiento", emoji: "🅿️" },
  { id: "seguridad",       label: "Seguridad",        emoji: "🔒" },
  { id: "otro",            label: "Otro",             emoji: "📌" },
];

export default function CondoReportFlow() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileInputRef = useRef();
  const [user, setUser] = useState(null);
  const [condo, setCondo] = useState(null);

  const [description, setDescription] = useState("");
  const [area, setArea] = useState(null);
  const [building, setBuilding] = useState("");
  const [unit, setUnit] = useState("");
  const [isCommon, setIsCommon] = useState(true);
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [aiTitle, setAiTitle] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      if (u?.condo_id) {
        base44.entities.Condo.filter({ id: u.condo_id }).then(r => r[0] && setCondo(r[0])).catch(() => {});
      }
    }).catch(() => {});
  }, []);

  const submitReport = useMutation({
    mutationFn: async (data) => {
      const rep = await base44.entities.CondoReport.create(data);
      // Notificar al admin (global) del nuevo reporte del condominio
      try {
        await base44.entities.AdminNotification.create({
          title: `Nuevo reporte en ${condo?.name || "condominio"}`,
          message: `${data.issue_title || "Reporte"} — área: ${data.area}${data.building ? ` · ${data.building}` : ""}${data.unit ? ` / ${data.unit}` : ""}`,
          type: "alert",
          client_name: condo?.name || "Condominio",
        });
      } catch (_) {}
      return rep;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["condo-reports"] }); qc.invalidateQueries({ queryKey: ["condo-resumen"] }); setDone(true); },
  });

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const urls = [];
      for (const f of files.slice(0, 5)) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file: f });
        urls.push(file_url);
      }
      setPhotos(prev => [...prev, ...urls].slice(0, 5));
    } catch (_) {}
    setUploading(false);
    e.target.value = "";
  };

  const removePhoto = (i) => setPhotos(prev => prev.filter((_, idx) => idx !== i));

  const suggestTitle = async () => {
    if (!photos[0]) return;
    setAiLoading(true);
    try {
      const r = await base44.integrations.Core.InvokeLLM({
        prompt: `Analiza esta imagen de un problema en un condominio (área: ${area || "general"}). Devuelve SOLO un JSON {"issue_title": "descripción breve máx 8 palabras"}.`,
        file_urls: [photos[0]],
        response_json_schema: { type: "object", properties: { issue_title: { type: "string" } } },
      });
      setAiTitle(r?.issue_title || "");
    } catch (_) {}
    setAiLoading(false);
  };

  const canSubmit = !!description.trim() && !!area && !!user?.email;

  const handleSubmit = () => {
    if (!canSubmit) return;
    submitReport.mutate({
      condo_id: user.condo_id,
      reporter_email: user.email,
      reporter_name: user.full_name || "Residente",
      image_url: photos[0] || "",
      photos,
      issue_title: aiTitle || description.slice(0, 60) || "Problema reportado",
      issue_description: description.trim(),
      area,
      building: building.trim(),
      unit: unit.trim(),
      is_common_area: isCommon,
      status: "pendiente",
      priority: "media",
    });
  };

  if (done) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col max-w-lg mx-auto">
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-5">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle className="w-10 h-10 text-green-500" />
          </div>
          <div>
            <h2 className="text-2xl font-bold" style={{ color: BID_NAVY }}>¡Reporte enviado!</h2>
            <p className="text-gray-500 text-sm mt-2">El administrador de tu condominio lo recibió y lo revisará pronto. Verás el estado en tu panel.</p>
          </div>
          <button onClick={() => navigate("/condo/dashboard/user")} className="w-full font-bold py-4 rounded-2xl text-white" style={{ backgroundColor: BID_NAVY }}>
            Ver mis reportes
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col max-w-lg mx-auto">
      <div className="bg-white border-b border-gray-100 px-5 py-4 sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <button onClick={() => navigate("/condo/dashboard/user")} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
            <ArrowLeft className="w-4 h-4 text-gray-500" />
          </button>
          <span className="text-sm font-bold" style={{ color: BID_NAVY }}>Reportar problema</span>
          <HomeButton variant="light" />
        </div>
      </div>

      <div className="flex-1 px-5 py-6 space-y-6">
        {/* Condominio */}
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Building2 className="w-4 h-4" style={{ color: BID_NAVY }} />
          {condo?.name ? condo.name : "Condominio"}
        </div>

        {/* Descripción */}
        <div>
          <label className="text-sm font-bold mb-2 block" style={{ color: BID_NAVY }}>¿Qué pasó? *</label>
          <textarea
            value={description} onChange={e => setDescription(e.target.value)}
            placeholder="Describe el problema (ej: fuga de agua en el pasillo, foco fundido...)"
            rows={4}
            className="w-full border-2 border-gray-200 rounded-2xl px-4 py-3 text-base outline-none focus:border-[#013144] resize-none"
          />
        </div>

        {/* Área */}
        <div>
          <label className="text-sm font-bold mb-2 block" style={{ color: BID_NAVY }}>¿En qué área? *</label>
          <div className="grid grid-cols-3 gap-2">
            {AREAS.map(a => (
              <button key={a.id} onClick={() => setArea(a.id)}
                className={`p-3 rounded-2xl border-2 flex flex-col items-center gap-1 text-xs font-semibold transition-all ${
                  area === a.id ? "border-[#013144] bg-[#013144]/5" : "border-gray-200 bg-white text-gray-600"
                }`}>
                <span className="text-xl">{a.emoji}</span>{a.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ubicación dentro del condominio */}
        <div>
          <label className="text-sm font-bold mb-2 block" style={{ color: BID_NAVY }}>Ubicación (opcional)</label>
          <div className="grid grid-cols-2 gap-3">
            <input value={building} onChange={e => setBuilding(e.target.value)} placeholder="Edificio/Torre"
              className="h-12 border-2 border-gray-200 rounded-xl px-3 text-sm outline-none focus:border-[#013144]" />
            <input value={unit} onChange={e => setUnit(e.target.value)} placeholder="Depto/Unidad"
              className="h-12 border-2 border-gray-200 rounded-xl px-3 text-sm outline-none focus:border-[#013144]" />
          </div>
        </div>

        {/* Área común vs unidad */}
        <div>
          <label className="text-sm font-bold mb-2 block" style={{ color: BID_NAVY }}>¿A quién corresponde?</label>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setIsCommon(true)}
              className={`p-3 rounded-2xl border-2 flex items-center gap-2 text-sm font-semibold ${isCommon ? "border-[#013144] bg-[#013144]/5" : "border-gray-200 text-gray-500"}`}>
              <Building2 className="w-4 h-4" /> Área común
            </button>
            <button onClick={() => setIsCommon(false)}
              className={`p-3 rounded-2xl border-2 flex items-center gap-2 text-sm font-semibold ${!isCommon ? "border-[#013144] bg-[#013144]/5" : "border-gray-200 text-gray-500"}`}>
              <Home className="w-4 h-4" /> Mi unidad
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-1.5">
            {isCommon ? "Lo revisa y atiende el administrador del condominio." : "Si es de tu unidad, te sugeriremos solicitar un servicio particular al final."}
          </p>
        </div>

        {/* Fotos */}
        <div>
          <label className="text-sm font-bold mb-2 block" style={{ color: BID_NAVY }}>Fotos (opcional)</label>
          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-3">
              {photos.map((p, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden">
                  <img src={p} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => removePhoto(i)} className="absolute top-1 right-1 w-6 h-6 bg-black/60 rounded-full flex items-center justify-center text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <button onClick={() => fileInputRef.current?.click()} disabled={uploading || photos.length >= 5}
            className="w-full h-14 border-2 border-dashed border-gray-300 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold text-gray-600 hover:border-[#013144] disabled:opacity-50">
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Camera className="w-5 h-5" /> {photos.length ? "Agregar otra foto" : "Tomar o subir foto"} (máx 5)</>}
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={handleFiles} />
        </div>

        {/* IA sugerir título */}
        {photos[0] && (
          <div className="bg-[#FFF8E1] border border-[#FFE082] rounded-2xl p-3">
            <button onClick={suggestTitle} disabled={aiLoading}
              className="flex items-center gap-2 text-sm font-bold" style={{ color: BID_NAVY }}>
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" style={{ color: BID_GOLD }} />}
              Sugerir título con IA
            </button>
            {aiTitle && (
              <input value={aiTitle} onChange={e => setAiTitle(e.target.value)}
                className="mt-2 w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm outline-none" />
            )}
          </div>
        )}
      </div>

      {/* Submit */}
      <div className="px-5 pb-8 pt-3 bg-white border-t border-gray-100">
        <button onClick={handleSubmit} disabled={!canSubmit || submitReport.isPending}
          className="w-full h-14 rounded-2xl font-bold text-base flex items-center justify-center gap-2 disabled:opacity-50"
          style={{ backgroundColor: BID_NAVY, color: "white" }}>
          {submitReport.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle className="w-5 h-5" />}
          Enviar reporte
        </button>
        {!canSubmit && <p className="text-center text-xs text-gray-400 mt-2">Completa la descripción y el área</p>}
      </div>
    </div>
  );
}
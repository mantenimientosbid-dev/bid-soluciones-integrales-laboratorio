import React, { useState, useRef, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Camera, Upload, X, ChevronRight, CheckCircle, MessageSquare, AlertTriangle, Layers } from "lucide-react";
import HomeButton from "../components/HomeButton";
import { base44 } from "@/api/base44Client";

const ALL_STEPS = [
  { id: "puertas",      label: "Puertas",     icon: "🚪", hint: "Toma fotos de todas las puertas, incluyendo marcos y bisagras" },
  { id: "pintura",      label: "Pintura",     icon: "🎨", hint: "Manchas, descascarado o áreas con daño de pintura" },
  { id: "electricidad", label: "Electricidad",icon: "⚡", hint: "Tablero eléctrico, contactos, luces que no funcionan" },
  { id: "plomeria",     label: "Plomería",    icon: "🚿", hint: "Llaves, tuberías, fugas y sanitarios" },
  { id: "estructura",   label: "Estructura",  icon: "🧱", hint: "Grietas en paredes, humedad, pisos dañados" },
  { id: "exterior",     label: "Exterior",    icon: "🌿", hint: "Fachada, jardín, puertas de acceso, garaje" },
  { id: "limpieza",     label: "Limpieza",    icon: "🧹", hint: "Pisos, azulejos, ventanas y áreas sucias" },
  { id: "otro",         label: "Otros",       icon: "📷", hint: "Cualquier otro problema que hayas notado" },
];

export default function HomeScanCapture() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const fileInputRef = useRef();
  const cameraInputRef = useRef();

  // Use selected category IDs from landing or fall back to all
  const selectedIds = state?.selectedCategoryIds
    || JSON.parse(sessionStorage.getItem("homescan_categories") || "null");
  const STEPS = selectedIds?.length > 0
    ? ALL_STEPS.filter(s => selectedIds.includes(s.id))
    : ALL_STEPS;

  const [currentStep, setCurrentStep] = useState(0);

  // Initialize from sessionStorage so photos survive navigation/auth redirects
  const [stepsData, setStepsData] = useState(() => {
    const saved = sessionStorage.getItem("homescan_stepsdata_capture");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Merge with default structure to ensure all steps are present
        return STEPS.reduce((acc, s) => ({
          ...acc,
          [s.id]: parsed[s.id] || { photos: [], note: "" }
        }), {});
      } catch {}
    }
    return STEPS.reduce((acc, s) => ({ ...acc, [s.id]: { photos: [], note: "" } }), {});
  });

  // Persist to sessionStorage on every change
  useEffect(() => {
    sessionStorage.setItem("homescan_stepsdata_capture", JSON.stringify(stepsData));
  }, [stepsData]);
  const [uploading, setUploading] = useState(false);
  const [similarityCheck, setSimilarityCheck] = useState(null); // { newUrl, similarUrl, resolve }
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  const checkSimilarity = async (newUrl, existingPhotos) => {
    if (existingPhotos.length === 0) return { isSimilar: false };
    const result = await base44.integrations.Core.InvokeLLM({
      prompt: `Eres un inspector de problemas de hogar. Compara la ÚLTIMA imagen con las imágenes anteriores.

Dime:
1. ¿La última imagen muestra EXACTAMENTE el mismo problema desde el mismo lugar que alguna imagen anterior? (duplicado obvio)
2. ¿La última imagen muestra un problema SIMILAR (mismo tipo, ej. humedad) pero en otra zona o con otra severidad? (problema similar pero diferente)
3. ¿Es completamente diferente?

Responde JSON: { "isDuplicate": boolean, "isSimilar": boolean, "mostSimilarIndex": number (índice de la foto más similar, -1 si ninguna), "reason": "breve explicación en español" }`,
      file_urls: [...existingPhotos, newUrl],
      response_json_schema: {
        type: "object",
        properties: {
          isDuplicate: { type: "boolean" },
          isSimilar: { type: "boolean" },
          mostSimilarIndex: { type: "number" },
          reason: { type: "string" }
        }
      }
    });
    return result;
  };

  const step = STEPS[currentStep];
  const photos = stepsData[step?.id]?.photos || [];
  const note = stepsData[step?.id]?.note || "";
  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    setUploading(true);
    const uploaded = await Promise.all(
      files.map(async (file) => {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        return file_url;
      })
    );
    setUploading(false);
    e.target.value = "";

    // Check each new photo against existing ones sequentially
    const currentPhotos = stepsData[step.id]?.photos || [];
    let acceptedPhotos = [];

    for (const newUrl of uploaded) {
      const allSoFar = [...currentPhotos, ...acceptedPhotos];
      if (allSoFar.length === 0) {
        acceptedPhotos.push(newUrl);
        continue;
      }

      setCheckingDuplicate(true);
      const check = await checkSimilarity(newUrl, allSoFar);
      setCheckingDuplicate(false);

      if (check.isDuplicate) {
        // Duplicate: ask user if it's really the same or a new issue
        const userDecision = await new Promise((resolve) => {
          setSimilarityCheck({
            newUrl,
            similarUrl: allSoFar[check.mostSimilarIndex] || allSoFar[allSoFar.length - 1],
            reason: check.reason,
            mode: "duplicate",
            resolve,
          });
        });
        setSimilarityCheck(null);
        if (userDecision === "keep") acceptedPhotos.push(newUrl);
        // if "discard", we skip it
      } else if (check.isSimilar) {
        // Similar but possibly different: confirm it's a new problem
        const userDecision = await new Promise((resolve) => {
          setSimilarityCheck({
            newUrl,
            similarUrl: allSoFar[check.mostSimilarIndex] || allSoFar[allSoFar.length - 1],
            reason: check.reason,
            mode: "similar",
            resolve,
          });
        });
        setSimilarityCheck(null);
        if (userDecision !== "discard") acceptedPhotos.push(newUrl);
      } else {
        acceptedPhotos.push(newUrl);
      }
    }

    if (acceptedPhotos.length > 0) {
      setStepsData(prev => ({
        ...prev,
        [step.id]: { ...prev[step.id], photos: [...prev[step.id].photos, ...acceptedPhotos] }
      }));
    }
  };

  const removePhoto = (idx) => {
    setStepsData(prev => ({
      ...prev,
      [step.id]: { ...prev[step.id], photos: prev[step.id].photos.filter((_, i) => i !== idx) },
    }));
  };

  const handleNoteChange = (value) => {
    setStepsData(prev => ({
      ...prev,
      [step.id]: { ...prev[step.id], note: value },
    }));
  };

  const persistAndNavigate = (data) => {
    // Persist to sessionStorage for auth continuity
    sessionStorage.setItem("homescan_stepsdata", JSON.stringify(data));
    navigate("/HomeScanAnalysis", { state: { stepsData: data } });
  };

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      persistAndNavigate(stepsData);
    }
  };

  const handleSkip = () => {
    if (currentStep < STEPS.length - 1) setCurrentStep(currentStep + 1);
    else persistAndNavigate(stepsData);
  };

  if (!step) return null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col max-w-lg mx-auto">
      {/* Top bar */}
      <div className="bg-white border-b border-gray-100 px-5 py-4 sticky top-0 z-10">
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={() => currentStep > 0 ? setCurrentStep(currentStep - 1) : navigate("/HomeScanLanding")}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
          <div className="flex items-center gap-2">
            <HomeButton variant="light" />
            <span className="text-sm font-semibold text-gray-700">{currentStep + 1} de {STEPS.length}</span>
          </div>
          <button onClick={handleSkip} className="text-sm text-gray-400 font-medium hover:text-gray-600">
            Omitir
          </button>
        </div>
        {/* Progress */}
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-[#2563EB] rounded-full"
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
      </div>

      {/* Step pills */}
      <div className="flex gap-2 px-5 py-3 overflow-x-auto bg-white border-b border-gray-50">
        {STEPS.map((s, i) => {
          const done = stepsData[s.id]?.photos?.length > 0 || stepsData[s.id]?.note;
          return (
            <button
              key={s.id}
              onClick={() => setCurrentStep(i)}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                i === currentStep
                  ? "bg-[#0A1628] text-white"
                  : done
                  ? "bg-green-50 text-green-700"
                  : "bg-gray-100 text-gray-500"
              }`}
            >
              {done && i !== currentStep ? <CheckCircle className="w-3 h-3" /> : <span>{s.icon}</span>}
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 px-5 py-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={step.id}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.25 }}
          >
            <div className="text-4xl mb-3">{step.icon}</div>
            <h2 className="text-2xl font-bold text-[#0A1628] mb-2">{step.label}</h2>
            <p className="text-gray-500 text-sm mb-6 leading-relaxed">{step.hint}</p>

            {/* Photo grid */}
            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mb-4">
                {photos.map((url, i) => (
                  <div key={i} className="relative aspect-square rounded-xl overflow-hidden bg-gray-100">
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      onClick={() => removePhoto(i)}
                      className="absolute top-1 right-1 w-5 h-5 bg-black/60 rounded-full flex items-center justify-center"
                    >
                      <X className="w-3 h-3 text-white" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Two upload buttons */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              {/* Camera capture */}
              <button
                onClick={() => cameraInputRef.current?.click()}
                disabled={uploading}
                className="flex flex-col items-center gap-2 border-2 border-dashed border-[#2563EB]/40 bg-blue-50/40 rounded-2xl p-5 hover:border-[#2563EB] hover:bg-blue-50 transition-all disabled:opacity-50"
              >
                <Camera className="w-7 h-7 text-[#2563EB]" />
                <span className="text-xs font-semibold text-[#2563EB]">Tomar foto</span>
              </button>

              {/* Upload from gallery */}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex flex-col items-center gap-2 border-2 border-dashed border-gray-200 bg-gray-50 rounded-2xl p-5 hover:border-gray-300 hover:bg-gray-100 transition-all disabled:opacity-50"
              >
                <Upload className="w-7 h-7 text-gray-400" />
                <span className="text-xs font-semibold text-gray-500">Subir foto</span>
              </button>
            </div>

            {(uploading || checkingDuplicate) && (
              <div className="flex items-center justify-center gap-2 py-2 text-sm text-blue-600">
                <div className="w-4 h-4 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
                {uploading ? "Subiendo..." : "Analizando foto..."}
              </div>
            )}

            {/* Hidden file inputs */}
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={handleFileUpload} />
            <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileUpload} />

            {/* Similarity Check Modal */}
            <AnimatePresence>
              {similarityCheck && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 bg-black/60 z-50 flex items-end sm:items-center justify-center p-4"
                >
                  <motion.div
                    initial={{ y: 60, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 60, opacity: 0 }}
                    className="bg-white rounded-3xl p-5 w-full max-w-sm shadow-2xl"
                  >
                    <div className={`flex items-center gap-2 mb-3 ${similarityCheck.mode === 'duplicate' ? 'text-red-600' : 'text-amber-600'}`}>
                      {similarityCheck.mode === 'duplicate' ? <Layers className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                      <h3 className="font-bold text-base">
                        {similarityCheck.mode === 'duplicate' ? 'Foto muy similar detectada' : 'Problema parecido detectado'}
                      </h3>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div className="text-center">
                        <img src={similarityCheck.similarUrl} alt="anterior" className="w-full aspect-square object-cover rounded-xl" />
                        <p className="text-xs text-gray-500 mt-1">Foto anterior</p>
                      </div>
                      <div className="text-center">
                        <img src={similarityCheck.newUrl} alt="nueva" className="w-full aspect-square object-cover rounded-xl" />
                        <p className="text-xs text-gray-500 mt-1">Foto nueva</p>
                      </div>
                    </div>

                    <p className="text-sm text-gray-600 mb-4 bg-gray-50 rounded-xl px-3 py-2">{similarityCheck.reason}</p>

                    {similarityCheck.mode === 'duplicate' ? (
                      <div className="space-y-2">
                        <button
                          onClick={() => similarityCheck.resolve('discard')}
                          className="w-full py-3 bg-red-50 text-red-700 font-semibold rounded-xl text-sm hover:bg-red-100 transition-all"
                        >
                          🗑 Es la misma foto, descartar
                        </button>
                        <button
                          onClick={() => similarityCheck.resolve('keep')}
                          className="w-full py-3 bg-[#1E3A8A]/5 text-[#1E3A8A] font-semibold rounded-xl text-sm hover:bg-[#1E3A8A]/10 transition-all"
                        >
                          ✅ Es un problema diferente, conservar
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <button
                          onClick={() => similarityCheck.resolve('keep')}
                          className="w-full py-3 bg-[#1E3A8A] text-white font-semibold rounded-xl text-sm hover:bg-[#162544] transition-all"
                        >
                          ✅ Sí, es un problema nuevo/diferente
                        </button>
                        <button
                          onClick={() => similarityCheck.resolve('discard')}
                          className="w-full py-3 bg-gray-100 text-gray-600 font-semibold rounded-xl text-sm hover:bg-gray-200 transition-all"
                        >
                          🗑 Es el mismo problema, descartar
                        </button>
                      </div>
                    )}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Note */}
            <div className="mt-2">
              <div className="flex items-center gap-2 mb-2">
                <MessageSquare className="w-4 h-4 text-gray-400" />
                <span className="text-sm font-semibold text-gray-700">Describe el problema (opcional)</span>
              </div>
              <textarea
                value={note}
                onChange={e => handleNoteChange(e.target.value)}
                placeholder="Ej: Hay una mancha de humedad en la pared derecha..."
                rows={3}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none"
              />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom CTA */}
      <div className="px-5 pb-8 pt-4 bg-white border-t border-gray-100">
        <button
          onClick={handleNext}
          disabled={uploading}
          className="w-full h-14 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-bold text-base flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {currentStep === STEPS.length - 1 ? "Analizar fotos" : "Siguiente"}
          <ChevronRight className="w-5 h-5" />
        </button>
        {photos.length === 0 && (
          <p className="text-center text-xs text-gray-400 mt-2">Puedes omitir si no hay nada que reportar</p>
        )}
      </div>
    </div>
  );
}
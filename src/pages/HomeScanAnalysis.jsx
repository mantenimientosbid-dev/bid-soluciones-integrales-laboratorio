import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, XCircle, RotateCcw, Pencil, ChevronRight, Loader2, AlertTriangle } from "lucide-react";
import HomeButton from "../components/HomeButton";
import { base44 } from "@/api/base44Client";

const STEPS_META = {
  puertas: "Puertas",
  banos: "Baños",
  cocina: "Cocina",
  paredes: "Paredes",
  instalaciones: "Instalaciones",
  exterior: "Exterior",
  otros: "Otros",
};

export default function HomeScanAnalysis() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const stepsData = state?.stepsData || {};

  // Flatten all photos with their category and note
  const allPhotos = Object.entries(stepsData).flatMap(([cat, data]) => {
    const photos = Array.isArray(data) ? data : (data?.photos || []);
    const note = Array.isArray(data) ? "" : (data?.note || "");
    return photos.map((url) => ({ url, category: cat, note }));
  }).filter(p => p.url);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [analyses, setAnalyses] = useState([]); // {url, category, label, confirmed, userNote, annotationUrl}
  const [analyzing, setAnalyzing] = useState(false);
  const [mode, setMode] = useState("review"); // "review" | "annotate" | "describe"
  const [userNote, setUserNote] = useState("");
  const [reanalyzing, setReanalyzing] = useState(false);

  // Canvas annotation
  const canvasRef = useRef(null);
  const imgRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [drawColor] = useState("#EF4444");

  const currentPhoto = allPhotos[currentIdx];

  useEffect(() => {
    if (allPhotos.length === 0) {
      navigate("/HomeScanResults");
      return;
    }
    if (!analyses[currentIdx]) {
      analyzePhoto(currentPhoto.url, currentPhoto.category, currentPhoto.note || "");
    }
  }, [currentIdx]);

  const analyzePhoto = async (url, category, extra) => {
    setAnalyzing(true);
    const result = await base44.integrations.Core.InvokeLLM({
      prompt: `Eres un experto en mantenimiento del hogar de la empresa BID Soluciones Integrales. Analiza esta imagen de "${STEPS_META[category] || category}".${extra ? ` Contexto adicional del usuario: "${extra}"` : ""}

Detecta el problema principal visible (si existe). Usa EXACTAMENTE los precios reales de BID según el servicio detectado:

PRECIOS REALES BID (precio cliente en MXN):
- Electricidad: Cambio Foco LED $380, Cambio Apagador $380, Cambio Contacto $380, Instalación Lámpara/Plafón $520, Ventilador de Techo $680, Cambio Breaker $620, Revisión Eléctrica $450, Detector Humo/CO $680, Instalación Timbre $550, Cámara Seguridad $1200
- Plomería: Fuga Lavabo/Llaves $520, Cambio Mezcladora $780, Destape Lavabo/Tarja $480, Destape Sanitario/WC $480, Cambio Regadera $450, Cambio Válvula WC $620, Cambio Mangueras $480, Instalación Calentador $1400, Fuga Tubería $980, Cambio Bomba Agua $2200, Desazolve Coladera $480, Instalación Fregadero $1200
- Carpintería: Ajuste Puerta $450, Cambio Chapa/Cerrojo $580, Cerradura Seguridad $680, Reparación Cajón $420, Instalación Repisa $480, Mueble de Baño $780, Reparación Alacena $620, Cambio Bisagras $420, Closet Modular $1600, Reparación Muebles $780
- Pintura: Retoque Pared 2m² $480, Resane y Sellado $480, Pintura Habitación $1600, Pintura Fachada $2800, Pintura Pasillos $3200, Sellado Grietas $520, Pintura Barandales $780, Pintura Puertas $780, Pintura Cochera $1400
- Albañilería: Cambio Loseta/Azulejo $880, Reparación Muro Grieta/Humedad $780, Reparación Plafón Yeso $880, Sellado Ventanas $480, Reparación Barda $1400, Nivelación Piso $1400
- Jardinería: Poda y Limpieza $780, Mantenimiento Mensual $680, Instalación Pasto $2200, Sistema de Riego $1600, Limpieza Áreas Verdes $580
- Limpieza: Limpieza Profunda 80m² $1200, Lavado Presión $780, Lavado Ventanas $580, Limpieza Azotea $780, Limpieza Estacionamiento $980, Limpieza Post-Obra $1800
- Handyman: Instalación Cortinero $420, Soporte TV $620, Colgado Cuadros $300, Persianas/Blackout $580, Instalación Espejo $480, Armado Muebles $780, Revisión General Hogar $480, Sellado Silicón $450
- Especiales: Impermeabilización Azotea $2800, Instalación Boiler/Solar $1800, Fumigación Preventiva $680, Recarga A/C Split $1200, Instalación Punto Red/TV $780, Cerrajería Urgente $680

Responde SOLO con este JSON usando el precio exacto del servicio más adecuado:
{
  "label": "Descripción breve del problema detectado (ej: Humedad en pared nivel medio) o 'Sin problemas visibles' si no hay nada",
  "category": "plomería|electricidad|albañilería|carpintería|pintura|limpieza|general",
  "severity": "bajo|medio|urgente|ninguno",
  "service": "nombre del servicio BID recomendado",
  "price_min": 0,
  "price_max": 0
}

IMPORTANTE: price_min y price_max deben reflejar el precio real del servicio. Por ejemplo, si detectas destape de tarja, price_min=480 y price_max=680 (si incluye revisión). Si hay reparación de muro con grieta, price_min=780 y price_max=1180.`,
      file_urls: [url],
      response_json_schema: {
        type: "object",
        properties: {
          label: { type: "string" },
          category: { type: "string" },
          severity: { type: "string" },
          service: { type: "string" },
          price_min: { type: "number" },
          price_max: { type: "number" },
        },
      },
    });
    setAnalyses((prev) => {
      const updated = [...prev];
      updated[currentIdx] = {
        url,
        category,
        confirmed: false,
        ...result,
      };
      return updated;
    });
    setAnalyzing(false);
    setReanalyzing(false);
  };

  const handleConfirm = () => {
    const updatedAnalyses = analyses.map((a, i) =>
      i === currentIdx ? { ...a, confirmed: true } : a
    );
    setAnalyses(updatedAnalyses);

    if (currentIdx < allPhotos.length - 1) {
      setCurrentIdx(currentIdx + 1);
      setMode("review");
      setUserNote("");
    } else {
      const newIssues = updatedAnalyses.filter((a) => a.severity && a.severity !== "ninguno");
      // Always replace — each scan is independent. sessionStorage persists through login redirect for unauthenticated users.
      sessionStorage.setItem("homescan_issues", JSON.stringify(newIssues));
      navigate("/HomeScanResults", { state: { issues: newIssues } });
    }
  };

  const handleReanalyze = async () => {
    setMode("review");
    setReanalyzing(true);
    await analyzePhoto(currentPhoto.url, currentPhoto.category, userNote);
    setUserNote("");
  };

  // Canvas drawing
  const startDraw = (e) => {
    setDrawing(true);
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const x = (e.touches?.[0]?.clientX ?? e.clientX) - rect.left;
    const y = (e.touches?.[0]?.clientY ?? e.clientY) - rect.top;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };
  const draw = (e) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    const x = (e.touches?.[0]?.clientX ?? e.clientX) - rect.left;
    const y = (e.touches?.[0]?.clientY ?? e.clientY) - rect.top;
    ctx.lineTo(x, y);
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();
  };
  const endDraw = () => setDrawing(false);

  const analysis = analyses[currentIdx];
  const progress = allPhotos.length > 0 ? ((currentIdx + 1) / allPhotos.length) * 100 : 0;

  if (allPhotos.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500">No hay fotos para analizar.</p>
      </div>
    );
  }

  const severityColors = {
    bajo: "bg-green-50 text-green-700",
    medio: "bg-amber-50 text-amber-700",
    urgente: "bg-red-50 text-red-700",
    ninguno: "bg-gray-50 text-gray-500",
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col max-w-lg mx-auto">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-5 py-4 sticky top-0 z-10">
        <div className="flex items-center justify-between mb-3">
          <HomeButton variant="light" />
          <h1 className="text-base font-bold text-[#0A1628]">Validación de fotos</h1>
          <span className="text-sm text-gray-500 font-medium">{currentIdx + 1}/{allPhotos.length}</span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <motion.div className="h-full bg-[#2563EB] rounded-full" animate={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="flex-1 px-5 py-5">
        <AnimatePresence mode="wait">
          <motion.div key={currentIdx} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}>
            {/* Photo */}
            <div className="relative rounded-2xl overflow-hidden bg-gray-200 aspect-[4/3] mb-4">
              <img ref={imgRef} src={currentPhoto.url} alt="" className="w-full h-full object-cover" />
              {mode === "annotate" && (
                <canvas
                  ref={canvasRef}
                  width={400}
                  height={300}
                  className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
                  onMouseDown={startDraw}
                  onMouseMove={draw}
                  onMouseUp={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={draw}
                  onTouchEnd={endDraw}
                />
              )}
              <div className="absolute top-3 left-3 bg-black/50 backdrop-blur-sm rounded-full px-2.5 py-1 text-xs text-white font-medium">
                {STEPS_META[currentPhoto.category] || currentPhoto.category}
              </div>
            </div>

            {/* Analysis result */}
            {analyzing || reanalyzing ? (
              <div className="bg-white rounded-2xl border border-gray-100 p-6 flex flex-col items-center gap-3">
                <Loader2 className="w-8 h-8 text-[#2563EB] animate-spin" />
                <p className="text-sm font-semibold text-gray-700">Analizando imagen con IA...</p>
                <p className="text-xs text-gray-400">Detectando problemas de mantenimiento</p>
              </div>
            ) : analysis ? (
              <div className="bg-white rounded-2xl border border-gray-100 p-5">
                <p className="text-xs text-gray-400 mb-1 font-medium uppercase tracking-wider">Detectamos</p>
                <p className="text-base font-bold text-[#0A1628] mb-3">{analysis.label}</p>

                <div className="flex items-center gap-2 mb-4 flex-wrap">
                  {analysis.severity && analysis.severity !== "ninguno" && (
                    <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${severityColors[analysis.severity]}`}>
                      {analysis.severity === "urgente" && "⚠️ "}Severidad: {analysis.severity}
                    </span>
                  )}
                  {analysis.category && (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-semibold capitalize">{analysis.category}</span>
                  )}
                  {analysis.price_min > 0 && (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-gray-50 text-gray-600 font-semibold">
                      ${analysis.price_min}–${analysis.price_max}
                    </span>
                  )}
                </div>

                {mode === "review" && (
                  <>
                    <p className="text-sm font-semibold text-gray-700 mb-3">¿Esto es correcto?</p>
                    <div className="flex gap-3">
                      <button
                        onClick={handleConfirm}
                        className="flex-1 h-12 bg-green-500 hover:bg-green-600 text-white rounded-xl font-semibold text-sm flex items-center justify-center gap-2"
                      >
                        <CheckCircle className="w-4 h-4" /> Sí, correcto
                      </button>
                      <button
                        onClick={() => setMode("incorrect")}
                        className="flex-1 h-12 border-2 border-red-200 text-red-600 hover:bg-red-50 rounded-xl font-semibold text-sm flex items-center justify-center gap-2"
                      >
                        <XCircle className="w-4 h-4" /> No es correcto
                      </button>
                    </div>
                  </>
                )}

                {mode === "incorrect" && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-gray-700">¿Cómo deseas corregirlo?</p>
                    <button
                      onClick={() => setMode("annotate")}
                      className="w-full h-11 border-2 border-gray-200 rounded-xl text-sm font-semibold text-gray-700 flex items-center justify-center gap-2 hover:bg-gray-50"
                    >
                      <Pencil className="w-4 h-4 text-[#2563EB]" /> Marcar en la foto
                    </button>
                    <button
                      onClick={() => setMode("describe")}
                      className="w-full h-11 border-2 border-gray-200 rounded-xl text-sm font-semibold text-gray-700 flex items-center justify-center gap-2 hover:bg-gray-50"
                    >
                      <RotateCcw className="w-4 h-4 text-[#2563EB]" /> Describir el problema
                    </button>
                  </div>
                )}

                {mode === "annotate" && (
                  <div className="space-y-3">
                    <p className="text-xs text-gray-500">Dibuja sobre la foto para señalar el problema</p>
                    <textarea
                      value={userNote}
                      onChange={(e) => setUserNote(e.target.value)}
                      placeholder="Describe el problema (opcional)"
                      className="w-full text-sm border border-gray-200 rounded-xl p-3 resize-none h-20 focus:outline-none focus:border-blue-300"
                    />
                    <button
                      onClick={handleReanalyze}
                      className="w-full h-12 bg-[#2563EB] text-white rounded-xl font-semibold text-sm"
                    >
                      Reanalizar con mis anotaciones
                    </button>
                  </div>
                )}

                {mode === "describe" && (
                  <div className="space-y-3">
                    <textarea
                      value={userNote}
                      onChange={(e) => setUserNote(e.target.value)}
                      placeholder="Describe el problema que ves en esta foto..."
                      className="w-full text-sm border border-gray-200 rounded-xl p-3 resize-none h-24 focus:outline-none focus:border-blue-300"
                    />
                    <button
                      onClick={handleReanalyze}
                      disabled={!userNote.trim()}
                      className="w-full h-12 bg-[#2563EB] text-white rounded-xl font-semibold text-sm disabled:opacity-50"
                    >
                      Reanalizar con descripción
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
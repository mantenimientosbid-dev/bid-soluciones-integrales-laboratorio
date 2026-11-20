import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Camera, ArrowRight, Zap, Shield, Tag,
  DoorOpen, Palette, Bolt, Droplets, Home, Leaf, Sparkles, Plus, Layers
} from "lucide-react";
import HomeButton from "../components/HomeButton";

const CATEGORIES = [
  { id: "puertas",        label: "Puertas",      icon: DoorOpen,   hint: "Marcos, bisagras, cerraduras" },
  { id: "pintura",        label: "Pintura",       icon: Palette,    hint: "Manchas, descascarado" },
  { id: "electricidad",   label: "Electricidad",  icon: Zap,        hint: "Contactos, tablero, luces" },
  { id: "plomeria",       label: "Plomería",      icon: Droplets,   hint: "Fugas, llaves, drenaje" },
  { id: "estructura",     label: "Estructura",    icon: Home,       hint: "Grietas, humedad, paredes" },
  { id: "exterior",       label: "Exterior",      icon: Leaf,       hint: "Jardín, fachada, garaje" },
  { id: "limpieza",       label: "Limpieza",      icon: Sparkles,   hint: "Pisos, azulejos, ventanas" },
  { id: "otro",           label: "Otro",          icon: Plus,       hint: "Cualquier otro problema" },
];

export default function HomeScanLanding() {
  const navigate = useNavigate();
  const [step, setStep] = useState("landing"); // "landing" | "categories"
  const [selected, setSelected] = useState([]);

  const toggle = (id) => {
    setSelected(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleContinue = () => {
    const selectedIds = selected.length > 0 ? selected : CATEGORIES.map(c => c.id);
    sessionStorage.setItem("homescan_categories", JSON.stringify(selectedIds));
    navigate("/HomeScanCapture", { state: { selectedCategoryIds: selectedIds } });
  };

  return (
    <div className="min-h-screen bg-[#0A1628] text-white flex flex-col max-w-lg mx-auto">
      <AnimatePresence mode="wait">
        {step === "landing" ? (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex flex-col min-h-screen"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-6 pb-2">
              <HomeButton variant="dark" />
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-[#2563EB] rounded-lg flex items-center justify-center">
                  <Camera className="w-4 h-4 text-white" />
                </div>
                <span className="font-bold text-sm tracking-tight">BID Home Scan</span>
              </div>
              <button onClick={() => setStep("categories")} className="text-sm text-blue-400 font-medium">
                Iniciar →
              </button>
            </div>

            {/* Hero */}
            <div className="flex-1 flex flex-col justify-center px-5 pt-8 pb-4">
              <div className="inline-flex items-center gap-2 bg-blue-900/40 border border-blue-700/50 rounded-full px-3 py-1.5 mb-6">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                <span className="text-xs text-blue-300 font-medium">Diagnóstico gratuito · 5 minutos</span>
              </div>

              <h1 className="text-3xl font-extrabold leading-tight mb-4">
                Escanea tu casa y recibe un plan de mantenimiento{" "}
                <span className="text-[#3B82F6]">en minutos</span>
              </h1>
              <p className="text-gray-400 text-base leading-relaxed mb-8">
                Detecta problemas, conoce precios exactos y agenda cada servicio cuando mejor te convenga.
              </p>

              <div className="flex items-center gap-2 mb-8">
                {[{ n: "1", label: "Elige área" }, { n: "2", label: "Toma fotos" }, { n: "3", label: "IA analiza" }].map((s, i, arr) => (
                  <React.Fragment key={s.n}>
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 bg-[#2563EB] rounded-full flex items-center justify-center text-xs font-bold">{s.n}</div>
                      <span className="text-sm text-gray-300">{s.label}</span>
                    </div>
                    {i < arr.length - 1 && <div className="flex-1 h-px bg-gray-700" />}
                  </React.Fragment>
                ))}
              </div>

              <button
                onClick={() => setStep("categories")}
                className="w-full h-14 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 transition-all"
              >
                <Camera className="w-5 h-5" />
                Comenzar diagnóstico
                <ArrowRight className="w-5 h-5" />
              </button>
              <p className="text-center text-xs text-gray-500 mt-3">Sin tarjeta requerida · 100% gratis</p>

              <Link
                to="/visual-studio"
                className="mt-3 w-full h-12 rounded-2xl border border-white/15 text-white/80 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white/5 transition-all"
              >
                <Layers className="w-4 h-4" />
                Visualizar una remodelación antes de contratar
              </Link>
            </div>

            {/* Features */}
            <div className="px-5 pb-10">
              <div className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-4">
                {[
                  { icon: Camera, text: "Toma fotos de tu hogar desde tu celular" },
                  { icon: Zap, text: "IA detecta problemas y genera diagnóstico" },
                  { icon: Tag, text: "10% de descuento con 2 servicios el mismo día, 15% con 3 o más" },
                  { icon: Shield, text: "Técnicos certificados y verificados" },
                ].map((f, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3 + i * 0.1 }}
                    className="flex items-center gap-3"
                  >
                    <div className="w-8 h-8 bg-blue-900/50 rounded-lg flex items-center justify-center shrink-0">
                      <f.icon className="w-4 h-4 text-blue-400" />
                    </div>
                    <span className="text-sm text-gray-300">{f.text}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="categories"
            initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col min-h-screen px-5 pt-6 pb-8"
          >
            {/* Top */}
            <div className="flex items-center justify-between mb-8">
              <button
                onClick={() => setStep("landing")}
                className="text-white/50 text-sm hover:text-white transition-all"
              >
                ← Volver
              </button>
              <HomeButton variant="dark" />
            </div>

            <h2 className="text-2xl font-extrabold mb-1">¿Qué quieres revisar?</h2>
            <p className="text-gray-400 text-sm mb-6">Selecciona una o varias áreas (opcional)</p>

            {/* Grid */}
            <div className="grid grid-cols-2 gap-3 mb-8">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = selected.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    onClick={() => toggle(cat.id)}
                    className={`relative flex flex-col items-start gap-2 p-4 rounded-2xl border-2 text-left transition-all active:scale-[0.97] ${
                      isSelected
                        ? "bg-[#2563EB]/20 border-[#2563EB] text-white"
                        : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:border-white/20"
                    }`}
                  >
                    {isSelected && (
                      <div className="absolute top-2 right-2 w-5 h-5 bg-[#2563EB] rounded-full flex items-center justify-center">
                        <span className="text-white text-[10px] font-bold">✓</span>
                      </div>
                    )}
                    <Icon className={`w-6 h-6 ${isSelected ? "text-[#3B82F6]" : "text-gray-400"}`} />
                    <div>
                      <p className="text-sm font-bold leading-tight">{cat.label}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{cat.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* CTA */}
            <button
              onClick={handleContinue}
              className="w-full h-14 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 transition-all"
            >
              {selected.length === 0 ? "Revisar todo" : `Continuar (${selected.length} área${selected.length > 1 ? "s" : ""})`}
              <ArrowRight className="w-5 h-5" />
            </button>
            {selected.length === 0 && (
              <p className="text-center text-xs text-gray-500 mt-2">O continúa sin seleccionar para revisar todo</p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
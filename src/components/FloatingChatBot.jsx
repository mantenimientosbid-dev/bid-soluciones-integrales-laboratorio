import React, { useState, useRef, useEffect } from "react";
import { X, Send, Loader2, ImagePlus, Camera, MessageCircle, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { base44 } from "@/api/base44Client";

// ── Preguntas guiadas para diagnóstico ──────────────────────────────────────
const DIAGNOSIS_QUESTIONS = [
  {
    id: "area",
    question: "¿En qué área de tu hogar está el problema?",
    options: ["Baño", "Cocina", "Sala/Comedor", "Recámara", "Jardín/Exterior", "Techo/Pared", "Instalación eléctrica", "Otro"],
  },
  {
    id: "since",
    question: "¿Desde cuándo tienes este problema?",
    options: ["Hoy", "Hace unos días", "Hace 1-2 semanas", "Hace más de un mes"],
  },
  {
    id: "severity",
    question: "¿Qué tan grave parece el problema?",
    options: ["Es una molestia menor", "Afecta el uso normal del área", "Es urgente, causa daño o riesgo"],
  },
];

const PHOTO_PROMPT = `Eres un técnico experto en mantenimiento del hogar de BID Soluciones Integrales (México).
Analiza la foto del problema del hogar junto con el contexto del usuario.

REGLAS ESTRICTAS:
1. Solo diagnostica problemas visibles del hogar: plomería, electricidad, pintura, humedad, grietas, fugas, instalaciones, carpintería, jardinería.
2. Si la imagen NO muestra un problema del hogar, responde únicamente: "No puedo identificar un problema de hogar en esta imagen. Por favor sube una foto más clara del área afectada."
3. NO inventes problemas que no puedas ver claramente en la imagen.
4. Si no ves con claridad, indica qué necesitarías para diagnosticar mejor.

FORMATO DE RESPUESTA (si sí detectas un problema):
🔍 **Problema detectado:** [nombre específico, ej: "Fuga en tubería de suministro"]
📍 **Área:** [área del hogar]
⚠️ **Gravedad:** [Leve / Moderada / Urgente]
🛠️ **Solución recomendada:** [pasos concretos, máximo 3 puntos]
👨‍🔧 **Servicio BID recomendado:** [nombre del servicio aplicable de BID]
💡 **Consejo preventivo:** [1 consejo corto]`;

const CHAT_SYSTEM = `Eres BidBot, el asistente virtual de BID Soluciones Integrales (México).
Solo responde preguntas relacionadas con:
- Servicios del hogar: plomería, electricidad, pintura, limpieza, jardinería, mantenimiento.
- Cómo reservar, precios, disponibilidad, técnicos.
- Home Scan, condominios, programa Bider.
- Descuentos: 10% con 2 servicios, 15% con 3 o más.
- Garantía de satisfacción incluida.

Si te preguntan algo fuera de estos temas, responde: "Solo puedo ayudarte con temas relacionados a servicios del hogar. Para otras consultas, contáctanos por WhatsApp al 446-106-7045."
Responde siempre en español, de forma amigable y concisa.`;

// ── Componente de mensaje ────────────────────────────────────────────────────
function MessageBubble({ msg }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className="max-w-[88%] px-3 py-2 text-sm leading-snug whitespace-pre-wrap"
        style={{
          backgroundColor: isUser ? "#1E3A8A" : "#FFFFFF",
          color: isUser ? "#FFFFFF" : "#374151",
          borderRadius: isUser ? "16px 16px 4px 16px" : "16px 16px 16px 4px",
          border: !isUser ? "1px solid #E5E7EB" : "none",
        }}
      >
        {msg.image && (
          <img src={msg.image} alt="Foto problema" className="rounded-lg mb-2 max-h-40 w-full object-cover" />
        )}
        {msg.content}
      </div>
    </div>
  );
}

// ── Componente principal ─────────────────────────────────────────────────────
export default function FloatingChatBot() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState(null); // null | "diagnose" | "chat"
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [diagStep, setDiagStep] = useState(0);
  const [diagAnswers, setDiagAnswers] = useState({});
  const [pendingImage, setPendingImage] = useState(null); // { url, file }
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (open) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, [messages, open]);

  const [vpStyle, setVpStyle] = useState({ top: 0, height: "100dvh" });

  useEffect(() => {
    if (!open || window.innerWidth >= 768) return;

    const update = () => {
      const vp = window.visualViewport;
      if (vp) {
        setVpStyle({
          top: vp.offsetTop,
          height: vp.height,
        });
      }
    };

    update();
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);

    return () => {
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [open]);

  const resetChat = () => {
    setMode(null);
    setMessages([]);
    setInput("");
    setDiagStep(0);
    setDiagAnswers({});
    setPendingImage(null);
  };

  // ── Modo diagnóstico: respuesta a pregunta guiada ──
  const handleDiagOption = (option) => {
    const question = DIAGNOSIS_QUESTIONS[diagStep];
    const newAnswers = { ...diagAnswers, [question.id]: option };
    setDiagAnswers(newAnswers);

    const userMsg = { role: "user", content: option };
    const nextStep = diagStep + 1;

    if (nextStep < DIAGNOSIS_QUESTIONS.length) {
      setMessages(prev => [
        ...prev,
        userMsg,
        { role: "assistant", content: DIAGNOSIS_QUESTIONS[nextStep].question },
      ]);
      setDiagStep(nextStep);
    } else {
      // Todas las preguntas respondidas → pedir foto
      setMessages(prev => [
        ...prev,
        userMsg,
        {
          role: "assistant",
          content: "Perfecto 📸 Ahora sube una foto del problema para que pueda analizarlo con detalle. También puedes agregar una descripción adicional si lo deseas.",
        },
      ]);
      setDiagStep(nextStep); // paso = 3 → fase de foto
    }
  };

  // ── Subir foto ──
  const handlePhotoSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setPendingImage({ url: file_url });
      setMessages(prev => [
        ...prev,
        { role: "user", content: "Foto cargada ✓", image: file_url },
        { role: "assistant", content: "Foto recibida. Puedes agregar una descripción adicional o simplemente presiona Analizar para que la IA revise el problema. 👇" },
      ]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "No pude cargar la foto. Intenta de nuevo." }]);
    }
    setUploadingPhoto(false);
    e.target.value = "";
  };

  // ── Analizar foto con IA ──
  const analyzeProblem = async () => {
    if (!pendingImage) return;
    setLoading(true);
    const contextStr = `Área: ${diagAnswers.area || "No especificada"}. Tiempo: ${diagAnswers.since || "No especificado"}. Gravedad percibida: ${diagAnswers.severity || "No especificada"}. Descripción adicional: ${input.trim() || "Sin descripción adicional."}`;
    const userMsg = { role: "user", content: input.trim() ? input.trim() : "Analiza el problema en la foto." };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    try {
      const res = await base44.integrations.Core.InvokeLLM({
        prompt: `${PHOTO_PROMPT}\n\nContexto del usuario:\n${contextStr}`,
        file_urls: [pendingImage.url],
      });
      setMessages(prev => [...prev, { role: "assistant", content: res }]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "No pude analizar la imagen. Contáctanos por WhatsApp al 446-106-7045 📱" }]);
    }
    setLoading(false);
    setPendingImage(null);
  };

  // ── Modo chat libre ──
  const sendChatMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const newMessages = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    try {
      const history = newMessages.map(m => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`).join("\n");
      const res = await base44.integrations.Core.InvokeLLM({ prompt: `${CHAT_SYSTEM}\n\nConversación:\n${history}\n\nAsistente:` });
      setMessages(prev => [...prev, { role: "assistant", content: res }]);
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Lo siento, no pude responder. Contáctanos por WhatsApp al 446-106-7045 📱" }]);
    }
    setLoading(false);
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); mode === "chat" ? sendChatMessage() : null; }
  };

  // ── Pantalla de inicio ──
  const StartScreen = () => (
    <div className="flex-1 flex flex-col items-center justify-center p-5 gap-4" style={{ backgroundColor: "#F8FAFC" }}>
      <div className="w-16 h-16 rounded-full flex items-center justify-center text-4xl" style={{ backgroundColor: "#EEF2FF" }}>🤖</div>
      <div className="text-center">
        <p className="font-bold text-base text-gray-800">¡Hola! Soy BidBot</p>
        <p className="text-sm text-gray-500 mt-1">¿En qué puedo ayudarte hoy?</p>
      </div>
      <div className="w-full space-y-3 mt-2">
        <button
          onClick={() => {
            setMode("diagnose");
            setMessages([{ role: "assistant", content: DIAGNOSIS_QUESTIONS[0].question }]);
          }}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 border-blue-100 bg-white hover:bg-blue-50 transition-all text-left"
        >
          <Camera className="w-5 h-5 shrink-0" style={{ color: "#1E3A8A" }} />
          <div>
            <p className="text-sm font-semibold text-gray-800">Diagnosticar un problema</p>
            <p className="text-xs text-gray-400">Sube una foto y la IA lo analiza</p>
          </div>
          <ChevronRight className="w-4 h-4 ml-auto text-gray-300" />
        </button>
        <button
          onClick={() => {
            setMode("chat");
            setMessages([{ role: "assistant", content: "¡Hola! Soy BidBot 🤖 Pregúntame lo que quieras sobre nuestros servicios." }]);
          }}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 border-blue-100 bg-white hover:bg-blue-50 transition-all text-left"
        >
          <MessageCircle className="w-5 h-5 shrink-0" style={{ color: "#1E3A8A" }} />
          <div>
            <p className="text-sm font-semibold text-gray-800">Hacer una pregunta</p>
            <p className="text-xs text-gray-400">Servicios, precios, reservas…</p>
          </div>
          <ChevronRight className="w-4 h-4 ml-auto text-gray-300" />
        </button>
      </div>
    </div>
  );

  // ── Área de mensajes ──
  const MessagesArea = () => (
    <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-0" style={{ backgroundColor: "#F8FAFC" }}>
      {messages.map((msg, i) => <MessageBubble key={i} msg={msg} />)}
      {/* Opciones de pregunta guiada */}
      {mode === "diagnose" && diagStep < DIAGNOSIS_QUESTIONS.length && !loading && (
        <div className="flex flex-wrap gap-2 pt-1">
          {DIAGNOSIS_QUESTIONS[diagStep].options.map(opt => (
            <button
              key={opt}
              onClick={() => handleDiagOption(opt)}
              className="text-xs px-3 py-1.5 rounded-full border border-blue-200 bg-white hover:bg-blue-50 text-gray-700 transition-all"
            >
              {opt}
            </button>
          ))}
        </div>
      )}
      {loading && (
        <div className="flex justify-start">
          <div className="bg-white border border-gray-200 rounded-2xl px-3 py-2">
            <Loader2 className="w-4 h-4 animate-spin" style={{ color: "#1E3A8A" }} />
          </div>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );

  // ── Barra de input ──
  const InputBar = ({ extraPb = false }) => {
    const showAnalyzeBtn = mode === "diagnose" && diagStep >= DIAGNOSIS_QUESTIONS.length && pendingImage;
    const showPhotoBtn = mode === "diagnose" && diagStep >= DIAGNOSIS_QUESTIONS.length;

    return (
      <div
        className="p-3 border-t border-gray-100 bg-white shrink-0"
        style={{ paddingBottom: extraPb ? "env(safe-area-inset-bottom, 12px)" : undefined }}
      >
        {/* Preview de imagen pendiente */}
        {pendingImage && (
          <div className="mb-2 flex items-center gap-2">
            <img src={pendingImage.url} className="h-10 w-10 rounded-lg object-cover border" alt="preview" />
            <span className="text-xs text-gray-500">Foto lista para analizar</span>
            <button onClick={() => setPendingImage(null)} className="ml-auto text-xs text-red-400">✕</button>
          </div>
        )}
        <div className="flex gap-2 items-center">
          {showPhotoBtn && (
            <>
              {/* Sin capture → permite elegir cámara o galería en móvil */}
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoSelect} />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploadingPhoto}
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-gray-200 hover:bg-gray-50"
                title="Tomar foto o elegir de galería"
              >
                {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin text-gray-400" /> : <Camera className="w-4 h-4 text-gray-500" />}
              </button>
            </>
          )}
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKey}
            onFocus={() => setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "instant" }), 100)}
            placeholder={showPhotoBtn ? "Descripción adicional (opcional)..." : "Escribe una pregunta..."}
            className="flex-1 text-sm border border-gray-200 rounded-xl px-3 py-2 focus:outline-none"
          />
          {showAnalyzeBtn ? (
            <button
              onClick={analyzeProblem}
              disabled={loading}
              className="px-3 h-9 rounded-xl flex items-center justify-center text-xs font-bold text-white shrink-0"
              style={{ backgroundColor: "#1E3A8A" }}
            >
              Analizar
            </button>
          ) : mode === "chat" ? (
            <button
              onClick={sendChatMessage}
              disabled={!input.trim() || loading}
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: input.trim() && !loading ? "#1E3A8A" : "#E5E7EB" }}
            >
              <Send className="w-4 h-4 text-white" />
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  // ── Header ──
  const Header = ({ onClose, small = false }) => (
    <div className={`px-4 ${small ? "py-2.5" : "py-3"} flex items-center justify-between shrink-0`} style={{ backgroundColor: "#1E3A8A" }}>
      <div className="flex items-center gap-2">
        {mode && (
          <button onClick={resetChat} className="text-white/70 hover:text-white mr-1 text-xs">← Volver</button>
        )}
        <div className={`${small ? "w-6 h-6" : "w-8 h-8"} rounded-full flex items-center justify-center`} style={{ backgroundColor: "rgba(255,255,255,0.2)" }}>
          <span className={small ? "text-sm" : "text-lg"}>🤖</span>
        </div>
        <div>
          <p className="text-white font-bold text-sm">BidBot</p>
          {!small && <p className="text-xs" style={{ color: "rgba(255,255,255,0.7)" }}>Asistente virtual</p>}
        </div>
      </div>
      <button onClick={onClose} className="text-white hover:opacity-70 p-1">
        <X className={small ? "w-4 h-4" : "w-5 h-5"} />
      </button>
    </div>
  );

  // ── Tab button ──
  const TabButton = () => (
    <button
      onClick={() => setOpen(!open)}
      className="flex flex-col items-center justify-center gap-1 px-1.5 py-4 rounded-l-xl shadow-lg transition-all active:scale-95"
      style={{ backgroundColor: "#1E3A8A", minWidth: 36 }}
      title="BidBot"
    >
      <span className="text-xl">🤖</span>
      <span className="text-white text-[9px] font-bold" style={{ writingMode: "vertical-rl", textOrientation: "mixed", transform: "rotate(180deg)" }}>BidBot</span>
    </button>
  );

  return (
    <>
      {/* ── MÓVIL: pantalla completa ── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "100%" }}
            transition={{ duration: 0.25 }}
            className="md:hidden fixed z-[9999] flex flex-col bg-white"
            style={{ top: vpStyle.top, left: 0, right: 0, height: vpStyle.height, overflow: "hidden" }}
          >
            <Header onClose={() => setOpen(false)} />
            {!mode ? <StartScreen /> : <MessagesArea />}
            {mode && <InputBar extraPb />}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── DESKTOP/TABLET: panel lateral ── */}
      <div className="hidden md:block fixed right-0 z-[9999]" style={{ top: "50%" }}>
        <div className="flex items-center justify-end">
          <AnimatePresence>
            {open && (
              <motion.div
                initial={{ opacity: 0, x: 60, width: 0 }}
                animate={{ opacity: 1, x: 0, width: 320 }}
                exit={{ opacity: 0, x: 60, width: 0 }}
                transition={{ duration: 0.22 }}
                className="bg-white rounded-l-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden"
                style={{ width: 320, height: 460 }}
              >
                <Header onClose={() => setOpen(false)} small />
                {!mode ? <StartScreen /> : <MessagesArea />}
                {mode && <InputBar />}
              </motion.div>
            )}
          </AnimatePresence>
          <TabButton />
        </div>
      </div>

      {/* ── MÓVIL: tab trigger ── */}
      <div className="md:hidden fixed right-0 z-[9998]" style={{ top: "55%" }}>
        <TabButton />
      </div>
    </>
  );
}
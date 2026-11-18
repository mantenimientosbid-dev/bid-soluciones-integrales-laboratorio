import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Lock, CheckCircle, X, Tag, Clock, ShieldCheck, Sparkles, Wrench, Calendar, ChevronRight, AlertCircle, Loader2 } from "lucide-react";
import HomeButton from "../components/HomeButton";
import { base44 } from "@/api/base44Client";

const SEVERITY_CONFIG = {
  urgente: { label: "Urgente", color: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-500" },
  medio:   { label: "Medio",   color: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  bajo:    { label: "Bajo",    color: "bg-green-50 text-green-700 border-green-200", dot: "bg-green-500" },
};

export default function HomeScanResults() {
  const location = useLocation();
  const { state } = location;
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(location.search);
  const scanId = urlParams.get("scanId");

  // Prioridad de origen de los issues:
  //   1) ?scanId= en la URL → cargar ESE escaneo desde la BD (validado por RLS).
  //   2) state (navegación fresca desde HomeScanAnalysis) o sessionStorage (refrescos).
  // No se quita el camino 2: es el que usa el flujo recién terminado y los usuarios
  // sin sesión (el HomeScan funciona sin login hasta el momento de agendar).
  const [issues, setIssues] = useState(() => {
    if (scanId) return []; // se carga desde la BD en el effect
    const stored = JSON.parse(sessionStorage.getItem("homescan_issues") || "null");
    return stored || state?.issues || [];
  });
  // "loading" | "ready" | "notfound" — solo aplica al camino por scanId.
  const [loadState, setLoadState] = useState(scanId ? "loading" : "ready");

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState("register");
  const persistedRef = useRef(false);

  useEffect(() => {
    base44.auth.me().then(u => setUser(u)).catch(() => {});
  }, []);

  // Camino 1: cargar el escaneo por id desde la BD. RLS del lado del servidor
  // garantiza que solo el dueño (o admin) pueda leerlo; cualquier otro caso
  // (id inexistente o ajeno) resuelve con error → estado "notfound".
  useEffect(() => {
    if (!scanId) return;
    let cancelled = false;
    setLoadState("loading");
    base44.entities.HomeScan.get(scanId)
      .then((scan) => {
        if (cancelled) return;
        let parsed = [];
        try { parsed = JSON.parse(scan.validated_issues || "[]"); } catch { parsed = []; }
        if (!Array.isArray(parsed)) parsed = [];
        setIssues(parsed);
        setLoadState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setLoadState("notfound");
      });
    return () => { cancelled = true; };
  }, [scanId]);

  // Punto 4: al terminar un escaneo nuevo (state.issues presente, sin scanId en
  // la URL) y con sesión iniciada, persistir el escaneo en la BD y dejar la URL
  // con ?scanId= para que se pueda refrescar/compartir/volver. Solo para usuarios
  // autenticados (RLS exige owner_email = user.email). Si falla, se ignora y se
  // sigue mostrando desde state/sessionStorage.
  useEffect(() => {
    if (scanId) return;
    if (persistedRef.current) return;
    if (!state?.issues || state.issues.length === 0) return;
    if (!user) return;
    persistedRef.current = true;
    const issuesToSave = state.issues;
    const total = issuesToSave.reduce((s, i) => s + (i.price_min + i.price_max) / 2, 0);
    base44.entities.HomeScan.create({
      owner_email: user.email,
      status: "completed",
      validated_issues: JSON.stringify(issuesToSave),
      total_price: Math.round(total),
    })
      .then((rec) => navigate(`/HomeScanResults?scanId=${rec.id}`, { replace: true }))
      .catch(() => {});
  }, [scanId, state, user, navigate]);

  const totalPrice = issues.reduce((sum, i) => sum + (i.price_min + i.price_max) / 2, 0);
  const n = issues.length;
  const discountPct = n >= 3 ? 0.15 : n >= 2 ? 0.10 : 0;
  const discountAmount = Math.round(totalPrice * discountPct);
  const finalPrice = totalPrice - discountAmount;

  const categoryGroups = issues.reduce((acc, issue) => {
    const cat = issue.category || "otro";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(issue);
    return acc;
  }, {});
  const bundleCategories = Object.entries(categoryGroups).filter(([, items]) => items.length >= 2);

  if (loadState === "loading") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-[#2563EB] animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-gray-600">Cargando tu diagnóstico…</p>
        </div>
      </div>
    );
  }

  if (loadState === "notfound") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center max-w-sm">
          <div className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center" style={{ background: "#FEE2E2" }}>
            <AlertCircle className="w-7 h-7 text-red-500" />
          </div>
          <h2 className="font-bold text-[#0A1628] text-lg">No encontramos ese diagnóstico</h2>
          <p className="text-sm text-gray-500 mt-1 mb-5">
            El link no corresponde a un diagnóstico válido o ya no está disponible.
          </p>
          <button
            onClick={() => navigate(user ? "/" : "/HomeScanLanding")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background: "#013144" }}
          >
            {user ? "Ir a mi panel" : "Ir al inicio"}
          </button>
        </div>
      </div>
    );
  }

  const handleGoToBook = () => {
    if (!user) {
      setShowAuth(true);
      return;
    }
    const virtualServices = buildVirtualServices();
    sessionStorage.setItem("homescan_cart", JSON.stringify(virtualServices));
    navigate("/BookService?homescan=1");
  };

  const buildVirtualServices = () =>
    issues.map((issue, idx) => ({
      id: `hs_${idx}`,
      name: issue.service || issue.label,
      client_price: Math.round((issue.price_min + issue.price_max) / 2),
      internal_tokens: 2,
      estimated_duration_minutes: 60,
      category_name: issue.category || "Mantenimiento",
      common_materials: "",
      from_homescan: true,
    }));

  const handleAuth = () => {
    setAuthLoading(true);
    const virtualServices = buildVirtualServices();
    sessionStorage.setItem("homescan_cart", JSON.stringify(virtualServices));
    base44.auth.redirectToLogin("/BookService?homescan=1");
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div className="w-full max-w-2xl mx-auto flex flex-col flex-1">
      {/* Header */}
      <div className="bg-[#0A1628] text-white px-5 pt-10 pb-8">
        <div className="mb-4"><HomeButton variant="dark" /></div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-sm text-blue-400 font-medium mb-1">Diagnóstico completado</p>
          <h1 className="text-2xl font-extrabold mb-1">Tu diagnóstico está listo</h1>
          <p className="text-gray-400 text-sm">
            {n} problema{n !== 1 ? "s" : ""} detectado{n !== 1 ? "s" : ""} en tu hogar
          </p>
          <button
            onClick={() => navigate("/HomeScanLanding")}
            className="mt-4 flex items-center gap-2 bg-white/15 hover:bg-white/25 border border-white/20 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-all active:scale-95"
          >
            <Sparkles className="w-4 h-4 text-[#F59E0B]" />
            Agregar más servicios
          </button>
        </motion.div>
      </div>

      {/* Full results — always visible */}
      <div className="px-4 sm:px-6 py-5 space-y-4 pb-10">
        {/* Issues list */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-50">
            <h2 className="font-bold text-[#0A1628]">Problemas detectados</h2>
          </div>
          {issues.length === 0 ? (
            <div className="px-5 py-6 text-center text-gray-400 text-sm">
              <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
              ¡Tu hogar está en buen estado!
            </div>
          ) : (
            issues.map((issue, i) => {
              const sev = SEVERITY_CONFIG[issue.severity] || SEVERITY_CONFIG.bajo;
              return (
                <div key={i} className="flex items-start gap-3 px-4 sm:px-5 py-4 border-b border-gray-50 last:border-0">
                  <div className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${sev.dot}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#0A1628]">{issue.label}</p>
                    <p className="text-xs text-gray-400 capitalize">{issue.category} · {issue.service}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#0A1628]">${Math.round((issue.price_min + issue.price_max) / 2).toLocaleString()}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${sev.color}`}>{sev.label}</span>
                  </div>
                </div>
              );
            })
          )}
          <div className="px-5 py-4 bg-gray-50 flex items-center justify-between">
            <span className="text-sm font-bold text-gray-600">Total estimado</span>
            <span className="text-xl font-extrabold text-[#0A1628]">${Math.round(totalPrice).toLocaleString()}</span>
          </div>
        </div>

        {/* Bundle insights */}
        {bundleCategories.length > 0 && (
          <div className="space-y-3">
            {bundleCategories.map(([category, items]) => (
              <motion.div key={category} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3">
                <div className="w-9 h-9 bg-[#F59E0B]/20 rounded-xl flex items-center justify-center shrink-0">
                  <Wrench className="w-4 h-4 text-[#F59E0B]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#92600A] capitalize">💡 {items.length} problemas de {category} detectados</p>
                  <p className="text-xs text-amber-700 mt-0.5 leading-relaxed">
                    El técnico puede resolver <strong>todos en una sola visita</strong> — sin costo extra de desplazamiento.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {items.map((item, idx) => (
                      <span key={idx} className="bg-white border border-amber-200 text-amber-800 text-xs px-2 py-0.5 rounded-full font-medium">{item.label}</span>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Discount summary */}
        {n >= 2 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] rounded-2xl p-5 text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-white/60 text-sm line-through">${Math.round(totalPrice).toLocaleString()} MXN</p>
                <p className="text-3xl font-extrabold">${finalPrice.toLocaleString()} <span className="text-base font-normal text-white/50">MXN</span></p>
                <p className="text-green-300 text-sm font-semibold mt-0.5">{discountPct * 100}% off · {n} servicios en una visita 🎉</p>
              </div>
              <div className="text-right text-white/60 text-sm">
                <p>{n} servicios</p>
                <p className="text-xs">1 visita</p>
              </div>
            </div>
          </motion.div>
        )}

        {/* Value props */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {n === 1 && (
            <div className="bg-[#FEF9EC] border-b border-[#F59E0B]/30 px-5 py-3 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-[#1E3A8A]">💡 Agrega más servicios y ahorra</p>
                <p className="text-xs text-gray-600 mt-0.5">Con 2 servicios: <strong>10% off</strong>. Con 3 o más: <strong>15% off</strong>.</p>
              </div>
            </div>
          )}
          <div className="divide-y divide-gray-50">
            {[
              { icon: ShieldCheck, color: "text-green-600", bg: "bg-green-50", title: "Técnico verificado e identificado", desc: "Todos nuestros Biders pasan revisión de antecedentes" },
              { icon: Tag, color: "text-[#2563EB]", bg: "bg-blue-50", title: "Descuento por combinar servicios", desc: n >= 3 ? "¡Ya tienes 15% de descuento!" : n === 2 ? "10% de descuento por 2 servicios" : "10% off con 2 · 15% off con 3 o más" },
              { icon: Clock, color: "text-purple-600", bg: "bg-purple-50", title: "Agenda en minutos", desc: "Elige fecha y hora en el siguiente paso" },
              { icon: CheckCircle, color: "text-[#F59E0B]", bg: "bg-amber-50", title: "Garantía de satisfacción", desc: "Si no quedas satisfecho, el técnico regresa sin costo" },
            ].map(({ icon: Icon, color, bg, title, desc }) => (
              <div key={title} className="flex items-start gap-3 px-5 py-4">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                  <Icon className={`w-4 h-4 ${color}`} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#0A1628]">{title}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA — login gate aquí */}
        <div className="pt-1">
          {!user && (
            <div className="bg-blue-50 border border-blue-100 rounded-2xl px-4 py-3 mb-3 flex items-center gap-3">
              <Lock className="w-5 h-5 text-[#2563EB] shrink-0" />
              <p className="text-sm text-[#1E3A8A] font-medium">Crea tu cuenta gratuita para agendar y guardar tu diagnóstico</p>
            </div>
          )}
          <button
            onClick={handleGoToBook}
            className="w-full h-14 bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.98] text-white rounded-2xl font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-200 transition-all"
          >
            <Calendar className="w-5 h-5" />
            {user ? "Agendar y pagar servicio" : "Agendar servicio"}
            <ChevronRight className="w-5 h-5" />
          </button>
          <p className="text-center text-xs text-gray-400 mt-2">
            {user ? "Elige fecha, hora y paga con tarjeta" : "Gratis · Sin tarjeta de crédito"}
          </p>
        </div>
      </div>
      </div>

      {/* Auth Modal — se muestra al presionar Agendar sin sesión */}
      <AnimatePresence>
        {showAuth && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowAuth(false)}>
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-md px-6 pt-6 pb-10 sm:pb-8"
              onClick={e => e.stopPropagation()}>
              {/* Handle bar mobile */}
              <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5 sm:hidden" />
              <div className="flex items-center justify-between mb-2">
                <div>
                  <h2 className="text-xl font-extrabold text-[#0A1628]">Crear cuenta gratis</h2>
                  <p className="text-sm text-gray-500 mt-0.5">Para agendar y guardar tu diagnóstico</p>
                </div>
                <button onClick={() => setShowAuth(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Summary pill */}
              <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5 mb-5 flex items-center justify-between">
                <span className="text-sm text-[#1E3A8A] font-semibold">{n} servicio{n !== 1 ? "s" : ""} detectado{n !== 1 ? "s" : ""}</span>
                <span className="text-sm font-extrabold text-[#1E3A8A]">${finalPrice.toLocaleString()} MXN{discountPct > 0 ? ` · ${discountPct * 100}% off` : ""}</span>
              </div>

              <button onClick={handleAuth}
                className="w-full h-12 bg-white border-2 border-gray-200 rounded-xl font-semibold text-sm flex items-center justify-center gap-3 hover:bg-gray-50 mb-3 active:scale-[0.98] transition-all">
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                Continuar con Google
              </button>
              <div className="flex gap-2 mb-4 bg-gray-100 rounded-xl p-1">
                {["register", "login"].map(mode => (
                  <button key={mode} onClick={() => setAuthMode(mode)}
                    className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${authMode === mode ? "bg-white shadow-sm text-[#0A1628]" : "text-gray-500"}`}>
                    {mode === "register" ? "Registrarme" : "Ya tengo cuenta"}
                  </button>
                ))}
              </div>
              <button onClick={handleAuth} disabled={authLoading}
                className="w-full py-3.5 bg-[#2563EB] text-white rounded-xl font-bold text-base disabled:opacity-60 active:scale-[0.98] transition-all">
                {authLoading ? "Redirigiendo..." : authMode === "register" ? "Crear cuenta gratuita" : "Iniciar sesión"}
              </button>
              <p className="text-center text-xs text-gray-400 mt-4">Al continuar aceptas los Términos de uso y la Política de privacidad</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
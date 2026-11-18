import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Mail, Lock, ArrowRight, User, Building2, Wrench, Hash, ChevronRight, Shield } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import HomeButton from "../components/HomeButton";

const ROLES = [
  {
    key: "user",
    label: "Usuario",
    icon: User,
    title: { login: "Accede a tu cuenta", register: "Crea tu cuenta" },
    subtitle: { login: "Gestiona tu hogar y servicios", register: "Empieza a cuidar tu hogar" },
    redirect: "/Dashboard",
    color: "#1E3A8A",
  },
  {
    key: "condo_resident",
    label: "Condominio",
    icon: Building2,
    title: { login: "Accede a tu condominio", register: "Únete a tu condominio" },
    subtitle: { login: "Administra reportes y mantenimiento", register: "Gestiona tu comunidad" },
    redirect: "/condo/dashboard/user",
    color: "#0D9488",
  },
  {
    key: "bider",
    label: "Bider",
    icon: Wrench,
    title: { login: "Accede como Bider", register: "Únete como Bider" },
    subtitle: { login: "Gestiona tus servicios y gana dinero", register: "Empieza a ofrecer servicios" },
    redirect: "/bider/dashboard",
    color: "#D97706",
  },
];

export default function Auth() {
  const [mode, setMode] = useState("login");
  const [activeRole, setActiveRole] = useState(0);
  const [condoSubRole, setCondoSubRole] = useState(null); // null | "admin" | "residente"
  const [condoCode, setCondoCode] = useState("");
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.search);
  const fromBooking = params.get("from") === "booking";
  const nextUrl = params.get("next") || "/Dashboard";

  const role = ROLES[activeRole];

  useEffect(() => {
    base44.auth.isAuthenticated().then((authed) => {
      if (authed) navigate(fromBooking ? decodeURIComponent(nextUrl) : "/Dashboard");
    });
    const p = new URLSearchParams(window.location.search);
    if (p.get("mode") === "register") setMode("register");
    if (p.get("role") === "bider") { setMode("register"); setActiveRole(2); }
    if (p.get("role") === "condo") { setActiveRole(1); }
  }, []);

  const isCondoRole = activeRole === 1;

  const handleAuth = () => {
    if (isCondoRole) {
      if (!condoSubRole) return;
      // Store condo context for post-login redirect
      if (condoSubRole === "residente" && condoCode.trim()) {
        sessionStorage.setItem("condo_code", condoCode.trim().toUpperCase());
      }
      const redirectTo = condoSubRole === "admin" ? "/condo/walkthrough" : `/condo/landing?role=residente&code=${condoCode.trim().toUpperCase()}`;
      base44.auth.redirectToLogin(redirectTo);
      return;
    }
    const redirectTo = fromBooking ? decodeURIComponent(nextUrl) : role.redirect;
    base44.auth.redirectToLogin(redirectTo);
  };

  const condoAuthReady = !isCondoRole || (condoSubRole === "admin") || (condoSubRole === "residente" && condoCode.trim().length >= 4);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1E3A8A] via-[#1a3278] to-[#0f1f4a] flex items-center justify-center px-4 py-8">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-white/5 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-[#F59E0B]/10 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        {/* Home Button */}
        <div className="mb-5">
          <HomeButton variant="dark" />
        </div>

        {/* Logo */}
        <div className="text-center mb-6">
          <img
            src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png"
            alt="BID Soluciones Integrales"
            className="h-14 w-auto mx-auto mb-2"
          />
          <p className="text-white/50 text-xs">Tu plataforma de mantenimiento del hogar</p>
        </div>

        {/* Role Tabs — ocultos cuando viene de booking */}
        {!fromBooking && (
          <div className="flex gap-2 mb-4">
            {ROLES.map((r, i) => {
              const Icon = r.icon;
              const isActive = i === activeRole;
              return (
                <button
                  key={r.key}
                  onClick={() => setActiveRole(i)}
                  className={`flex-1 flex flex-col items-center gap-1 py-3 rounded-2xl text-xs font-semibold transition-all duration-200 border-2 ${
                    isActive
                      ? "bg-white text-[#1E3A8A] border-white shadow-lg scale-[1.03]"
                      : "bg-white/10 text-white/60 border-white/10 hover:bg-white/20 hover:text-white"
                  }`}
                >
                  <Icon className={`w-5 h-5 ${isActive ? "text-[#1E3A8A]" : ""}`} />
                  {r.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-2xl overflow-hidden">
          {/* Dynamic header */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeRole}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="px-8 pt-7 pb-5 text-center border-b border-gray-100"
              style={{ borderTop: `3px solid ${role.color}` }}
            >
              <h2 className="text-lg font-bold text-gray-900">{role.title[mode]}</h2>
              <p className="text-sm text-gray-500 mt-0.5">{role.subtitle[mode]}</p>
            </motion.div>
          </AnimatePresence>

          <div className="px-8 py-7 space-y-4">

            {/* Condo sub-role selector */}
            {isCondoRole && (
              <div className="mb-2">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 text-center">¿Cómo ingresas al condominio?</p>
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <button
                    onClick={() => setCondoSubRole("admin")}
                    className={`flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                      condoSubRole === "admin"
                        ? "border-[#0D9488] bg-teal-50 text-[#0D9488]"
                        : "border-gray-200 text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <Shield className="w-6 h-6" />
                    <span className="text-sm font-bold">Administrador</span>
                    <span className="text-[10px] text-center leading-tight opacity-70">Gestiona el condominio</span>
                  </button>
                  <button
                    onClick={() => setCondoSubRole("residente")}
                    className={`flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all ${
                      condoSubRole === "residente"
                        ? "border-[#F59E0B] bg-amber-50 text-[#D97706]"
                        : "border-gray-200 text-gray-500 hover:border-gray-300"
                    }`}
                  >
                    <User className="w-6 h-6" />
                    <span className="text-sm font-bold">Residente</span>
                    <span className="text-[10px] text-center leading-tight opacity-70">Reporta y da seguimiento</span>
                  </button>
                </div>

                {/* Condo code input for residents */}
                {condoSubRole === "residente" && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-2">
                    <p className="text-xs font-bold text-amber-800 mb-2 flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5" /> Código de tu condominio
                    </p>
                    <input
                      value={condoCode}
                      onChange={e => setCondoCode(e.target.value.toUpperCase())}
                      placeholder="Ej: A4B2XY"
                      maxLength={6}
                      className="w-full h-12 border border-amber-300 rounded-xl px-4 text-xl font-mono font-black tracking-widest text-center focus:outline-none focus:border-amber-500 uppercase bg-white"
                    />
                    <p className="text-[11px] text-amber-700 mt-2 text-center">Solicita este código al administrador de tu condominio</p>
                  </div>
                )}
              </div>
            )}

            {/* Google */}
            {(!isCondoRole || condoSubRole) && (
            <button
              onClick={handleAuth}
              disabled={isCondoRole && !condoAuthReady}
              className="w-full flex items-center justify-center gap-3 px-4 py-3.5 rounded-xl border-2 border-gray-200 hover:border-[#1E3A8A] hover:bg-blue-50 transition-all text-sm font-semibold text-gray-700"
            >
              <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continuar con Google
            </button>
            )}

            {(!isCondoRole || condoSubRole) && (
            <>
            {/* Divider */}
            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-gray-200" />
              <span className="text-xs text-gray-400 font-medium">o</span>
              <div className="flex-1 h-px bg-gray-200" />
            </div>

            {/* Fields (visual — auth goes through platform) */}
            <div className="space-y-3">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  placeholder="Correo electrónico"
                  readOnly
                  onFocus={handleAuth}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A] cursor-pointer"
                />
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="password"
                  placeholder="Contraseña"
                  readOnly
                  onFocus={handleAuth}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#1E3A8A] focus:ring-1 focus:ring-[#1E3A8A] cursor-pointer"
                />
              </div>
            </div>
            </>
            )}

            {/* Submit */}
            {(!isCondoRole || condoSubRole) && (
            <button
              onClick={handleAuth}
              disabled={isCondoRole && !condoAuthReady}
              className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl text-sm font-bold text-white shadow-lg transition-all active:scale-[0.98] disabled:opacity-40"
              style={{ backgroundColor: condoSubRole === "residente" ? "#D97706" : role.color }}
            >
              {mode === "login" ? "Iniciar sesión" : "Crear cuenta"}
              <ArrowRight className="w-4 h-4" />
            </button>
            )}

            {/* Toggle mode */}
            <p className="text-center text-xs text-gray-500 pt-1">
              {mode === "login" ? (
                <>¿No tienes cuenta?{" "}
                  <button onClick={() => setMode("register")} className="font-semibold hover:underline" style={{ color: role.color }}>
                    Crear cuenta
                  </button>
                </>
              ) : (
                <>¿Ya tienes cuenta?{" "}
                  <button onClick={() => setMode("login")} className="font-semibold hover:underline" style={{ color: role.color }}>
                    Inicia sesión
                  </button>
                </>
              )}
            </p>
          </div>
        </div>

        <p className="text-center text-white/30 text-xs mt-5">
          Al continuar, aceptas los Términos de Servicio y la Política de Privacidad de BID.
        </p>
      </div>
    </div>
  );
}
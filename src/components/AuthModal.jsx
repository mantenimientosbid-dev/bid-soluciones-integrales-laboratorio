import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { X, Mail, Chrome } from "lucide-react";

export default function AuthModal({ open, onClose, defaultTab = "login" }) {
  const [tab, setTab] = useState(defaultTab);

  const handleLogin = () => {
    base44.auth.redirectToLogin("/Dashboard");
  };

  const handleRegister = () => {
    base44.auth.redirectToLogin("/Dashboard");
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden rounded-2xl">
        <DialogTitle className="sr-only">Acceso a tu cuenta</DialogTitle>

        {/* Header */}
        <div className="bg-[#1E3A8A] px-6 pt-8 pb-6 text-center relative">
          <img
            src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png"
            alt="BID"
            className="h-12 w-auto mx-auto mb-4"
          />
          <p className="text-white/70 text-sm">Tu plataforma de mantenimiento del hogar</p>

          {/* Tabs */}
          <div className="flex mt-6 bg-white/10 rounded-xl p-1 gap-1">
            <button
              onClick={() => setTab("login")}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                tab === "login"
                  ? "bg-white text-[#1E3A8A]"
                  : "text-white/70 hover:text-white"
              }`}
            >
              Iniciar sesión
            </button>
            <button
              onClick={() => setTab("register")}
              className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-all ${
                tab === "register"
                  ? "bg-white text-[#1E3A8A]"
                  : "text-white/70 hover:text-white"
              }`}
            >
              Crear cuenta
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-8 space-y-3 bg-white">
          {tab === "login" ? (
            <>
              <p className="text-center text-sm text-gray-500 mb-6">
                Accede a tu cuenta para gestionar tus servicios y propiedades.
              </p>
              <button
                onClick={handleLogin}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl border-2 border-gray-200 hover:border-[#1E3A8A] hover:bg-blue-50 transition-all text-sm font-semibold text-gray-700"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continuar con Google
              </button>
              <button
                onClick={handleLogin}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-[#1E3A8A] hover:bg-[#1a3278] transition-all text-sm font-semibold text-white"
              >
                <Mail className="w-5 h-5" />
                Iniciar sesión con email
              </button>
              <p className="text-center text-xs text-gray-400 pt-2">
                ¿No tienes cuenta?{" "}
                <button onClick={() => setTab("register")} className="text-[#1E3A8A] font-semibold hover:underline">
                  Regístrate gratis
                </button>
              </p>
            </>
          ) : (
            <>
              <p className="text-center text-sm text-gray-500 mb-6">
                Únete a miles de propietarios que cuidan su hogar con BID.
              </p>
              <button
                onClick={handleRegister}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl border-2 border-gray-200 hover:border-[#1E3A8A] hover:bg-blue-50 transition-all text-sm font-semibold text-gray-700"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Registrarse con Google
              </button>
              <button
                onClick={handleRegister}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-[#F59E0B] hover:bg-[#d97706] transition-all text-sm font-semibold text-[#1E2A5A]"
              >
                <Mail className="w-5 h-5" />
                Crear cuenta con email
              </button>
              <p className="text-center text-xs text-gray-400 pt-2">
                ¿Ya tienes cuenta?{" "}
                <button onClick={() => setTab("login")} className="text-[#1E3A8A] font-semibold hover:underline">
                  Iniciar sesión
                </button>
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
import React from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Building2, Users, Zap, Shield, FileText, 
  ArrowRight, Camera, AlertCircle, TrendingUp, Clock, BarChart3, ClipboardList
} from "lucide-react";
import HomeButton from "../components/HomeButton";

export default function CondoInfo() {
  const navigate = useNavigate();

  const residentsFeatures = [
    { icon: Camera, title: "Reporta en segundos", desc: "Toma una foto del problema y listo" },
    { icon: Zap, title: "IA analiza al instante", desc: "Detecta el tipo y severidad automáticamente" },
    { icon: Clock, title: "Seguimiento en vivo", desc: "Ve el estado de tu reporte en tiempo real" },
  ];

  const adminFeatures = [
    { icon: BarChart3, title: "Panel centralizado", desc: "Todos los reportes en un solo lugar" },
    { icon: Shield, title: "Técnicos verificados", desc: "Asigna profesionales certificados" },
    { icon: TrendingUp, title: "Control de costos", desc: "Presupuestos claros y comparables" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0F1629] to-[#1a2744] text-white">
      {/* Header */}
      <div className="fixed top-0 left-0 right-0 z-50 px-5 py-4 flex items-center justify-between bg-[#0F1629]/80 backdrop-blur-lg border-b border-white/5">
        <HomeButton variant="dark" />
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-teal-400" />
          <span className="font-bold text-sm">BID Condominios</span>
        </div>
        <div className="w-12" />
      </div>

      <div className="pt-20 pb-10 w-full max-w-3xl mx-auto px-4 sm:px-5">
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10 sm:mb-14"
        >
          <div className="inline-flex items-center gap-2 bg-gradient-to-r from-blue-900/60 to-indigo-900/60 border border-blue-600/40 rounded-full px-4 py-2 mb-6">
            <span className="w-2 h-2 bg-amber-400 rounded-full animate-pulse" />
            <span className="text-xs text-blue-200 font-semibold">Plataforma integral para tu edificio</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-tight mb-3 text-white">
            Mantenimiento{" "}
            <span className="bg-gradient-to-r from-amber-400 to-blue-400 bg-clip-text text-transparent">sin complicaciones</span>
          </h1>
          <p className="text-gray-300 text-sm sm:text-base leading-relaxed max-w-lg mx-auto">
            Todo lo que necesitas: reportes rápidos, análisis automático, técnicos certificados y costos transparentes.
          </p>
        </motion.div>

        {/* Walkthrough CTA — destacado */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="mb-8"
        >
          <button
            onClick={() => navigate("/condo/walkthrough")}
            className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-3xl p-5 flex items-center gap-4 shadow-lg shadow-amber-900/30 transition-all"
          >
            <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center shrink-0">
              <ClipboardList className="w-7 h-7 text-white" />
            </div>
            <div className="text-left flex-1">
              <p className="font-black text-lg leading-tight">Diagnóstico de Condominio</p>
              <p className="text-white/80 text-sm mt-0.5">Walkthrough con IA · Fotos · Planes 1/3/6/12 meses · PDF por email</p>
            </div>
            <ArrowRight className="w-6 h-6 text-white/70 shrink-0" />
          </button>
        </motion.div>

        {/* Two Role Sections */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 mb-12"
        >
          {/* Residents */}
          <div className="bg-gradient-to-br from-blue-900/30 to-blue-900/10 border border-blue-600/40 rounded-3xl p-6 sm:p-8 overflow-hidden relative">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full -mr-16 -mt-16" />
            <div className="relative z-10">
              <div className="w-12 h-12 bg-blue-600/40 rounded-xl flex items-center justify-center mb-4">
                <Users className="w-6 h-6 text-amber-300" />
              </div>
              <h2 className="text-2xl font-black mb-2 text-white">Para Residentes</h2>
              <p className="text-sm text-gray-300 mb-6">Reporta problemas y sigue su solución</p>
              <div className="space-y-3 mb-6">
                {residentsFeatures.map((f, i) => {
                  const Icon = f.icon;
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-blue-600/50 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4 text-blue-200" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-blue-100">{f.title}</p>
                        <p className="text-xs text-gray-400">{f.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => navigate("/condo/landing")}
                className="w-full h-11 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-amber-900/40"
              >
                Acceder
              </button>
            </div>
          </div>

          {/* Admins */}
          <div className="bg-gradient-to-br from-blue-900/40 to-blue-900/20 border border-blue-500/40 rounded-3xl p-6 sm:p-8 overflow-hidden relative">
            <div className="absolute top-0 right-0 w-32 h-32 bg-blue-400/10 rounded-full -mr-16 -mt-16" />
            <div className="relative z-10">
              <div className="w-12 h-12 bg-blue-600/60 rounded-xl flex items-center justify-center mb-4">
                <Building2 className="w-6 h-6 text-blue-200" />
              </div>
              <h2 className="text-2xl font-black mb-2 text-white">Para Administradores</h2>
              <p className="text-sm text-gray-300 mb-6">Gestiona todos los reportes del edificio</p>
              <div className="space-y-3 mb-6">
                {adminFeatures.map((f, i) => {
                  const Icon = f.icon;
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-blue-600/50 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="w-4 h-4 text-blue-200" />
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-blue-100">{f.title}</p>
                        <p className="text-xs text-gray-400">{f.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => navigate("/condo/dashboard/admin")}
                className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm transition-all shadow-lg shadow-blue-900/40"
              >
                Panel de Admin
              </button>
            </div>
          </div>
        </motion.div>

        {/* How it works */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="bg-gradient-to-r from-white/10 to-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 mb-12"
        >
          <h2 className="text-2xl font-black mb-8 text-center text-white">El flujo es simple</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { icon: Camera, label: "Foto" },
              { icon: Zap, label: "IA analiza" },
              { icon: Shield, label: "Presupuesto" },
              { icon: AlertCircle, label: "Ejecuta" },
            ].map((step, i) => {
              const Icon = step.icon;
              return (
                <div key={i} className="flex flex-col items-center text-center">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-blue-500 rounded-2xl flex items-center justify-center mb-3 shadow-lg shadow-blue-900/40">
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <p className="text-xs font-semibold text-gray-200">{step.label}</p>
                </div>
              );
            })}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="text-center"
        >
          <p className="text-gray-400 text-sm mb-1">¿Primera vez?</p>
          <button
            onClick={() => navigate("/condo/landing")}
            className="text-amber-400 font-bold hover:underline text-sm"
          >
            Crear cuenta gratis
          </button>
        </motion.div>
      </div>
    </div>
  );
}
import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Camera, ArrowRight, Zap, CheckCircle } from "lucide-react";

export default function HomeScanPromo() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.5 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1E2A5A] via-[#1E3A8A] to-[#1E2A5A] p-6 md:p-8"
      >
        {/* Decorative blobs */}
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-blue-600/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-indigo-500/20 rounded-full blur-3xl" />

        <div className="relative flex flex-col md:flex-row md:items-center gap-6">
          {/* Left */}
          <div className="flex-1">
            <div className="inline-flex items-center gap-2 bg-blue-600/30 border border-blue-500/40 rounded-full px-3 py-1.5 mb-4">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              <span className="text-xs text-blue-300 font-semibold">Nuevo · BID Home Scan</span>
            </div>

            <h2 className="text-2xl md:text-3xl font-extrabold text-white leading-tight mb-2">
              Escanea tu casa y recibe un plan de mantenimiento <span className="text-[#60A5FA]">en minutos</span>
            </h2>
            <p className="text-gray-400 text-sm mb-5">
              Detecta problemas, conoce precios exactos y paga en partes.
            </p>

            <div className="flex flex-wrap gap-3 mb-6">
              {["Diagnóstico con IA", "Precios fijos", "Pago en partes"].map((f) => (
                <div key={f} className="flex items-center gap-1.5 text-xs text-gray-300">
                  <CheckCircle className="w-3.5 h-3.5 text-green-400" />
                  {f}
                </div>
              ))}
            </div>

            <Link to="/HomeScanLanding">
              <button className="inline-flex items-center gap-2 h-12 px-6 bg-[#F59E0B] hover:bg-[#d97706] text-[#1E2A5A] rounded-xl font-bold text-sm shadow-lg shadow-yellow-900/20 transition-all font-sans">
                <Camera className="w-4 h-4" />
                Comenzar diagnóstico gratis
                <ArrowRight className="w-4 h-4" />
              </button>
            </Link>
          </div>

          {/* Right: visual */}
          <div className="flex items-center justify-center md:justify-end gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-2xl p-4 w-40 text-center">
              <Zap className="w-8 h-8 text-yellow-400 mx-auto mb-2" />
              <p className="text-2xl font-extrabold text-white">5 min</p>
              <p className="text-xs text-gray-400">Diagnóstico completo</p>
            </div>
            <div className="flex flex-col gap-3">
              <div className="bg-yellow-400/20 backdrop-blur-sm border border-yellow-400/40 rounded-2xl p-3 text-center w-32">
                <p className="text-xl font-extrabold text-yellow-300">10% off</p>
                <p className="text-xs text-gray-300">Con 2 servicios</p>
              </div>
              <div className="bg-yellow-400/30 backdrop-blur-sm border border-yellow-400/50 rounded-2xl p-3 text-center w-32">
                <p className="text-xl font-extrabold text-yellow-300">15% off</p>
                <p className="text-xs text-gray-300">Con 3+ servicios</p>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
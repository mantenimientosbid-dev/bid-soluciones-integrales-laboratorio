import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { motion } from "framer-motion";
import { ArrowRight, Shield, Star, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#0A1628] via-[#0F1D35] to-[#162544]">
      {/* Background Pattern */}
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-20 left-10 w-72 h-72 bg-blue-500 rounded-full blur-3xl" />
        <div className="absolute bottom-10 right-20 w-96 h-96 bg-indigo-500 rounded-full blur-3xl" />
        <div className="absolute top-40 right-40 w-48 h-48 bg-amber-500 rounded-full blur-3xl" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 py-16 md:py-24">
        <div className="max-w-2xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-sm border border-white/10 mb-6">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              <span className="text-xs text-white/80 font-medium">Técnicos disponibles ahora</span>
            </div>

            <h1 className="text-4xl md:text-6xl font-extrabold text-white leading-[1.1] tracking-tight mb-5">
              Mantenimiento{" "}
              <span className="bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] bg-clip-text text-transparent">
                confiable
              </span>
              <br />
              para tu hogar
            </h1>

            <p className="text-lg text-white/60 leading-relaxed mb-8 max-w-lg">
              Precios claros. Técnicos certificados. Servicio garantizado. 
              Solicita en minutos y olvídate de las cotizaciones confusas.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mb-12">
              <Link to={createPageUrl("ServiceCatalog")}>
                <Button className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white h-13 px-8 rounded-2xl text-base font-semibold shadow-lg shadow-blue-600/30 w-full sm:w-auto">
                  Solicitar servicio
                  <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </Link>
              <Link to={createPageUrl("ServiceCatalog")}>
                <Button variant="outline" className="border-white/20 text-white hover:bg-white/10 h-13 px-8 rounded-2xl text-base font-medium w-full sm:w-auto bg-transparent">
                  Ver catálogo
                </Button>
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="flex flex-wrap gap-6"
          >
            {[
              { icon: Shield, label: "Técnicos verificados", color: "text-blue-400" },
              { icon: Star, label: "4.8 calificación promedio", color: "text-amber-400" },
              { icon: Clock, label: "Servicio en 24hrs", color: "text-green-400" },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <item.icon className={`w-4.5 h-4.5 ${item.color}`} />
                <span className="text-sm text-white/70 font-medium">{item.label}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
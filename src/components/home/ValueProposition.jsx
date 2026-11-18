import React from "react";
import { motion } from "framer-motion";
import { DollarSign, ShieldCheck, Zap } from "lucide-react";

const values = [
  {
    icon: DollarSign,
    title: "Precios claros",
    description: "Sin sorpresas ni cotizaciones confusas. Conoce el precio exacto antes de contratar.",
    gradient: "from-amber-500 to-orange-500",
    bg: "bg-amber-50"
  },
  {
    icon: ShieldCheck,
    title: "Técnicos certificados",
    description: "Todos nuestros técnicos pasan verificación de identidad, antecedentes y capacitación.",
    gradient: "from-blue-500 to-indigo-500",
    bg: "bg-blue-50"
  },
  {
    icon: Zap,
    title: "Rápido y confiable",
    description: "Agenda en minutos, servicio en 24 horas. Seguimiento en tiempo real de tu técnico.",
    gradient: "from-green-500 to-emerald-500",
    bg: "bg-green-50"
  }
];

export default function ValueProposition() {
  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <div className="text-center mb-12">
        <h2 className="text-2xl md:text-3xl font-bold text-[#0A1628]">¿Por qué elegir BID?</h2>
        <p className="text-gray-500 mt-2 max-w-lg mx-auto">
          Eliminamos los problemas más comunes al contratar servicios de mantenimiento
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {values.map((val, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1, duration: 0.5 }}
            className={`relative ${val.bg} rounded-3xl p-8 border border-gray-100`}
          >
            <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${val.gradient} flex items-center justify-center shadow-lg mb-5`}>
              <val.icon className="w-7 h-7 text-white" />
            </div>
            <h3 className="text-xl font-bold text-[#0A1628] mb-2">{val.title}</h3>
            <p className="text-gray-600 leading-relaxed">{val.description}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
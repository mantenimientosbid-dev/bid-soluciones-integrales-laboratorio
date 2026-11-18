import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle, ArrowRight, Zap, Calendar, Shield } from "lucide-react";
import HomeButton from "../components/HomeButton";

export default function HomeScanValueMessage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const issues = state?.issues || JSON.parse(sessionStorage.getItem("homescan_issues") || "[]");
  const issueCount = issues.length;

  const handleContinue = () => {
    navigate("/HomeScanResults", { state: { issues } });
  };

  return (
    <div className="min-h-screen bg-[#0A1628] text-white flex flex-col items-center justify-center px-6 max-w-lg mx-auto">
      <div className="w-full">
        {/* Home */}
        <div className="mb-8">
          <HomeButton variant="dark" />
        </div>

        {/* Icon */}
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200 }}
          className="w-20 h-20 bg-green-500/20 border-2 border-green-500/40 rounded-3xl flex items-center justify-center mb-6"
        >
          <CheckCircle className="w-10 h-10 text-green-400" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          <h2 className="text-3xl font-extrabold mb-3 leading-tight">
            {issueCount > 0
              ? `Detectamos ${issueCount} problema${issueCount > 1 ? "s" : ""} en tu hogar`
              : "Análisis completado"}
          </h2>
          <p className="text-gray-400 text-base leading-relaxed mb-8">
            Puedes agendar todos los servicios el mismo día o distribuirlos en diferentes fechas: un servicio este mes, otro el siguiente, a tu ritmo.
          </p>

          {/* Benefits */}
          <div className="space-y-3 mb-10">
            {[
              { icon: Zap,      text: "Agenda todos juntos el mismo día con un solo técnico" },
              { icon: Calendar, text: "O distribuye los servicios en distintas fechas, como prefieras" },
              { icon: Shield,   text: "Técnicos certificados y verificados por BID" },
            ].map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.1 }}
                className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-2xl px-4 py-3"
              >
                <div className="w-9 h-9 bg-[#2563EB]/20 rounded-xl flex items-center justify-center shrink-0">
                  <item.icon className="w-4 h-4 text-[#3B82F6]" />
                </div>
                <span className="text-sm text-gray-300">{item.text}</span>
              </motion.div>
            ))}
          </div>

          <button
            onClick={handleContinue}
            className="w-full h-14 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 transition-all active:scale-[0.98]"
          >
            Ver mi diagnóstico
            <ArrowRight className="w-5 h-5" />
          </button>
        </motion.div>
      </div>
    </div>
  );
}
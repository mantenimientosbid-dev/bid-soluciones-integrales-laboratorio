import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Users, DollarSign, ClipboardList, CheckCircle, ArrowRight, Star, Wrench } from "lucide-react";

const benefits = [
  { icon: Users, title: "Más clientes", desc: "Accede a cientos de solicitudes de clientes verificados en tu zona" },
  { icon: DollarSign, title: "Ingresos constantes", desc: "Recibe pagos seguros y puntales directamente a tu cuenta" },
  { icon: ClipboardList, title: "Trabajo organizado", desc: "Gestiona tus servicios, agenda y reseñas desde un solo lugar" },
];

const steps = [
  { n: "1", title: "Te registras", desc: "Completa tu perfil con tu especialidad y zona de trabajo" },
  { n: "2", title: "Recibes solicitudes", desc: "Los clientes cercanos te contactan según tu especialidad" },
  { n: "3", title: "Realizas el servicio", desc: "Acude al domicilio y realiza el trabajo con calidad" },
  { n: "4", title: "Recibes tu pago", desc: "El pago se procesa automáticamente al completar el servicio" },
];

export default function BiderLanding() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <div className="bg-gradient-to-br from-[#0A1628] to-[#1E3A8A] text-white py-20 px-4">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="inline-flex items-center gap-2 bg-white/10 rounded-full px-4 py-2 text-sm font-medium mb-6">
              <Wrench className="w-4 h-4 text-[#F59E0B]" />
              Programa Bider
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold mb-4 leading-tight">
              Gana dinero ofreciendo<br />tus servicios con BID
            </h1>
            <p className="text-white/70 text-lg mb-8">
              Regístrate, recibe solicitudes y haz crecer tu negocio
            </p>
            <Link
              to="/bider/register"
              className="inline-flex items-center gap-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#1E2A5A] font-bold px-8 py-4 rounded-2xl text-lg shadow-xl shadow-amber-500/30 transition-all"
            >
              Registrarme como Bider
              <ArrowRight className="w-5 h-5" />
            </Link>
          </motion.div>

          {/* Social proof */}
          <div className="flex items-center justify-center gap-6 mt-10 text-sm text-white/60">
            <span className="flex items-center gap-1"><Star className="w-4 h-4 text-amber-400 fill-amber-400" /> 4.9 promedio</span>
            <span>•</span>
            <span>+200 técnicos activos</span>
            <span>•</span>
            <span>Pago garantizado</span>
          </div>
        </div>
      </div>

      {/* Benefits */}
      <div className="max-w-4xl mx-auto px-4 py-16">
        <h2 className="text-2xl font-bold text-center text-[#0A1628] mb-10">¿Por qué unirte como Bider?</h2>
        <div className="grid md:grid-cols-3 gap-6">
          {benefits.map((b, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="bg-[#F8FAFC] rounded-2xl p-6 text-center"
            >
              <div className="w-12 h-12 bg-[#1E3A8A]/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <b.icon className="w-6 h-6 text-[#1E3A8A]" />
              </div>
              <h3 className="font-bold text-[#0A1628] mb-2">{b.title}</h3>
              <p className="text-sm text-gray-500 leading-relaxed">{b.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>

      {/* How it works */}
      <div className="bg-[#F8FAFC] py-16 px-4">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-2xl font-bold text-center text-[#0A1628] mb-10">¿Cómo funciona?</h2>
          <div className="space-y-4">
            {steps.map((s, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.08 }}
                className="flex items-start gap-4 bg-white rounded-2xl p-5 border border-gray-100"
              >
                <div className="w-10 h-10 bg-[#1E3A8A] text-white rounded-xl flex items-center justify-center font-bold text-lg shrink-0">
                  {s.n}
                </div>
                <div>
                  <h3 className="font-bold text-[#0A1628]">{s.title}</h3>
                  <p className="text-sm text-gray-500 mt-0.5">{s.desc}</p>
                </div>
                <CheckCircle className="w-5 h-5 text-green-400 ml-auto shrink-0 mt-0.5" />
              </motion.div>
            ))}
          </div>
        </div>
      </div>

      {/* Final CTA */}
      <div className="bg-[#0A1628] py-16 px-4 text-center">
        <h2 className="text-3xl font-extrabold text-white mb-3">¿Listo para empezar?</h2>
        <p className="text-white/60 mb-8">Únete a la red de Biders y comienza a ganar hoy</p>
        <Link
          to="/bider/register"
          className="inline-flex items-center gap-2 bg-[#F59E0B] hover:bg-[#D97706] text-[#1E2A5A] font-bold px-8 py-4 rounded-2xl text-lg transition-all"
        >
          Registrarme como Bider
          <ArrowRight className="w-5 h-5" />
        </Link>
      </div>
    </div>
  );
}
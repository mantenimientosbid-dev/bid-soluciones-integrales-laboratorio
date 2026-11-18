import React from "react";
import { motion } from "framer-motion";
import { Star, BadgeCheck, Briefcase } from "lucide-react";

export default function TechnicianShowcase({ technicians }) {
  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <div className="text-center mb-10">
        <h2 className="text-2xl md:text-3xl font-bold text-[#0A1628]">Nuestros técnicos</h2>
        <p className="text-gray-500 mt-2">Profesionales verificados y certificados</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
        {technicians.slice(0, 4).map((tech, i) => (
          <motion.div
            key={tech.id}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.08, duration: 0.4 }}
            className="bg-white rounded-2xl border border-gray-100 p-5 text-center hover:shadow-lg transition-all duration-300"
          >
            <div className="relative inline-block mb-4">
              <img
                src={tech.photo_url}
                alt={tech.name}
                className="w-20 h-20 rounded-2xl object-cover"
              />
              {tech.identity_verified && (
                <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center border-2 border-white">
                  <BadgeCheck className="w-3.5 h-3.5 text-white" />
                </div>
              )}
            </div>
            <h3 className="font-bold text-[#0A1628] text-sm mb-1">{tech.name}</h3>
            <p className="text-xs text-gray-500 mb-3">{tech.specialties?.[0]}</p>
            <div className="flex items-center justify-center gap-3 text-xs text-gray-500">
              <div className="flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span className="font-semibold text-gray-700">{tech.average_rating}</span>
              </div>
              <div className="flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5" />
                <span>{tech.total_jobs}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
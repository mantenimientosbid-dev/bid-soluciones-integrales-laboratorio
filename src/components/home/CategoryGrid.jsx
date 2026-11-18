import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { motion } from "framer-motion";
import {
  Zap, Droplets, Hammer, Paintbrush, Home,
  Building2, Shield, CalendarCheck, Clock
} from "lucide-react";

const iconMap = {
  Zap, Droplets, Hammer, Paintbrush, Home,
  Building2, Shield, CalendarCheck, Clock
};

const colorMap = {
  "#F59E0B": { bg: "bg-amber-50", text: "text-amber-600", border: "border-amber-100" },
  "#3B82F6": { bg: "bg-blue-50", text: "text-blue-600", border: "border-blue-100" },
  "#8B5CF6": { bg: "bg-violet-50", text: "text-violet-600", border: "border-violet-100" },
  "#EC4899": { bg: "bg-pink-50", text: "text-pink-600", border: "border-pink-100" },
  "#10B981": { bg: "bg-emerald-50", text: "text-emerald-600", border: "border-emerald-100" },
  "#6366F1": { bg: "bg-indigo-50", text: "text-indigo-600", border: "border-indigo-100" },
  "#EF4444": { bg: "bg-red-50", text: "text-red-600", border: "border-red-100" },
  "#14B8A6": { bg: "bg-teal-50", text: "text-teal-600", border: "border-teal-100" },
  "#F97316": { bg: "bg-orange-50", text: "text-orange-600", border: "border-orange-100" },
};

export default function CategoryGrid({ categories }) {
  return (
    <section className="max-w-7xl mx-auto px-4 py-12">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-[#0A1628]">Categorías</h2>
          <p className="text-gray-500 mt-1">Encuentra el servicio que necesitas</p>
        </div>
        <Link
          to={createPageUrl("ServiceCatalog")}
          className="text-sm font-semibold text-[#2563EB] hover:underline"
        >
          Ver todo →
        </Link>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
        {categories.map((cat, i) => {
          const Icon = iconMap[cat.icon] || Zap;
          const colors = colorMap[cat.color] || colorMap["#3B82F6"];
          return (
            <motion.div
              key={cat.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05, duration: 0.4 }}
            >
              <Link
                to={createPageUrl("ServiceCatalog") + `?category=${encodeURIComponent(cat.name)}`}
                className={`group flex flex-col items-center gap-3 p-4 md:p-6 rounded-2xl border ${colors.border} ${colors.bg} hover:shadow-md transition-all duration-300 hover:scale-[1.02]`}
              >
                <div className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl ${colors.bg} flex items-center justify-center`}>
                  <Icon className={`w-6 h-6 md:w-7 md:h-7 ${colors.text}`} />
                </div>
                <span className="text-xs md:text-sm font-semibold text-[#0A1628] text-center leading-tight">
                  {cat.name}
                </span>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
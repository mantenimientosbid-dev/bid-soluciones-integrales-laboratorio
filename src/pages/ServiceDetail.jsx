import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft, Star, Clock, Package,
  ChevronRight, BadgeCheck, Plus, ShieldCheck, PackagePlus
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

const difficultyLabels = {
  basico: { label: "Básico", color: "bg-green-50 text-green-700" },
  intermedio: { label: "Intermedio", color: "bg-amber-50 text-amber-700" },
  avanzado: { label: "Avanzado", color: "bg-red-50 text-red-700" },
};

export default function ServiceDetail() {
  const urlParams = new URLSearchParams(window.location.search);
  const serviceId = urlParams.get("id");

  const { data: services = [] } = useQuery({
    queryKey: ["all-services"],
    queryFn: () => base44.entities.Service.filter({ active: true }, "name", 100),
  });

  const service = services.find(s => s.id === serviceId);

  // Get related services from same category
  const related = services
    .filter(s => s.id !== serviceId && s.category_name === service?.category_name)
    .slice(0, 4);

  if (!service) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Skeleton className="h-8 w-48 mb-4" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  const diff = difficultyLabels[service.difficulty_level] || difficultyLabels.basico;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Back */}
      <Link
        to={createPageUrl("ServiceCatalog")}
        className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-800 mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Catálogo
      </Link>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        {/* Main Card */}
        <div className="bg-white rounded-3xl border border-gray-100 p-6 md:p-8 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div>
              <Badge variant="secondary" className="bg-blue-50 text-blue-700 mb-3">
                {service.category_name}
              </Badge>
              <h1 className="text-2xl md:text-3xl font-bold text-[#0A1628]">{service.name}</h1>
            </div>
            {service.average_rating > 0 && (
              <div className="flex items-center gap-1.5 bg-amber-50 px-3 py-1.5 rounded-xl">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                <span className="font-bold text-amber-700">{service.average_rating}</span>
                <span className="text-xs text-amber-600">({service.total_orders})</span>
              </div>
            )}
          </div>

          <p className="text-gray-600 leading-relaxed mb-8">{service.description}</p>

          {/* Price Section */}
          <div className="bg-gradient-to-r from-[#0A1628] to-[#162544] rounded-2xl p-6 mb-6">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-white/60 text-sm mb-1">Precio fijo</p>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-white">
                    ${service.client_price?.toLocaleString()}
                  </span>
                  <span className="text-white/50 text-lg">MXN</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-white/70">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">{service.estimated_duration_minutes} min</span>
              </div>
            </div>
          </div>

          {/* Details Grid */}
          {(() => {
            const parts = (service.common_materials || "").split("|");
            const included = parts[0]?.trim() || "Incluidos en el servicio";
            const extra = parts[1]?.trim() || null;
            return (
              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="bg-[#1E3A8A]/5 border border-[#1E3A8A]/15 rounded-xl p-4 col-span-2">
                  <div className="flex items-center gap-2 mb-2">
                    <Package className="w-4 h-4 text-[#1E3A8A]" />
                    <span className="text-xs font-semibold text-[#1E3A8A] uppercase tracking-wider">Materiales Incluidos</span>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {included.split(",").map((item, i) => (
                      <span key={i} className="bg-white text-[#1E3A8A] border border-[#1E3A8A]/20 text-xs font-medium px-2.5 py-1 rounded-full">
                        ✅ {item.trim()}
                      </span>
                    ))}
                  </div>
                </div>
                {extra && (
                  <div className="bg-[#FFF9EC] border border-[#F59E0B]/30 rounded-xl p-4 col-span-2">
                    <div className="flex items-center gap-2 mb-2">
                      <PackagePlus className="w-4 h-4 text-[#F59E0B]" />
                      <span className="text-xs font-semibold text-[#92600A] uppercase tracking-wider">Materiales Extra Necesarios</span>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {extra.split(",").map((item, i) => (
                        <span key={i} className="bg-white text-[#92600A] border border-[#F59E0B]/40 text-xs font-medium px-2.5 py-1 rounded-full">
                          ⚠️ {item.trim()}
                        </span>
                      ))}
                    </div>
                    <div className="mt-3 bg-[#1E3A8A]/5 border border-[#1E3A8A]/15 rounded-lg px-3 py-2">
                      <p className="text-xs text-[#1E3A8A] font-semibold">💡 Puedes adquirir estos materiales con nosotros.</p>
                      <p className="text-xs text-[#1E3A8A]/70 mt-0.5">Con nuestras pólizas de mantenimiento obtienes descuento especial en materiales extra.</p>
                    </div>
                  </div>
                )}
                <div className="bg-gray-50 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <ShieldCheck className="w-4 h-4 text-gray-400" />
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Dificultad</span>
                  </div>
                  <Badge className={diff.color}>{diff.label}</Badge>
                </div>
                <div className="bg-gray-50 rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <BadgeCheck className="w-4 h-4 text-gray-400" />
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Garantía</span>
                  </div>
                  <p className="text-sm text-gray-700">30 días</p>
                </div>
              </div>
            );
          })()}

          <Link to={createPageUrl("BookService") + `?serviceId=${service.id}`}>
            <Button className="w-full h-14 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl text-base font-semibold shadow-lg shadow-blue-600/20">
              Agendar servicio
              <ChevronRight className="w-5 h-5 ml-2" />
            </Button>
          </Link>
        </div>

        {/* Related Services (Upsell) */}
        {related.length > 0 && (
          <div className="bg-white rounded-3xl border border-gray-100 p-6 md:p-8">
            <h2 className="text-lg font-bold text-[#0A1628] mb-1">Aprovecha la visita del técnico</h2>
            <p className="text-sm text-gray-500 mb-5">Agrega servicios adicionales y ahorra tiempo</p>

            <div className="space-y-3">
              {related.map((rel) => (
                <Link
                  key={rel.id}
                  to={createPageUrl("ServiceDetail") + `?id=${rel.id}`}
                  className="flex items-center justify-between p-4 rounded-xl border border-gray-100 hover:border-blue-100 hover:bg-blue-50/30 transition-all group"
                >
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-[#0A1628] group-hover:text-[#2563EB] transition-colors">
                      {rel.name}
                    </h3>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                      <span>{rel.estimated_duration_minutes} min</span>
                      <span>·</span>
                      <div className="flex items-center gap-1">
                        <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                        <span>{rel.average_rating}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#0A1628]">${rel.client_price?.toLocaleString()}</span>
                    <Plus className="w-5 h-5 text-[#2563EB] opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
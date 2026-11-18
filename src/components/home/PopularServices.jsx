import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { motion } from "framer-motion";
import { Star, Clock, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function PopularServices({ services }) {
  const popular = services.filter(s => s.popular).slice(0, 6);

  return (
    <section className="max-w-7xl mx-auto px-4 py-12">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold text-[#0A1628]">Servicios populares</h2>
          <p className="text-gray-500 mt-1">Los más solicitados por nuestros clientes</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {popular.map((service, i) => (
          <motion.div
            key={service.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.4 }}
          >
            <Link
              to={createPageUrl("ServiceDetail") + `?id=${service.id}`}
              className="group block bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-lg hover:border-blue-100 transition-all duration-300"
            >
              <div className="flex items-start justify-between mb-3">
                <Badge variant="secondary" className="bg-blue-50 text-blue-700 font-medium text-xs">
                  {service.category_name}
                </Badge>
                <div className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span className="text-sm font-semibold text-gray-700">{service.average_rating}</span>
                </div>
              </div>

              <h3 className="text-lg font-bold text-[#0A1628] group-hover:text-[#2563EB] transition-colors mb-1.5">
                {service.name}
              </h3>
              <p className="text-sm text-gray-500 line-clamp-2 mb-4">{service.description}</p>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-2xl font-extrabold text-[#0A1628]">
                    ${service.client_price?.toLocaleString()}
                  </span>
                  <span className="text-sm text-gray-400 ml-1">MXN</span>
                </div>
                <div className="flex items-center gap-1.5 text-gray-400">
                  <Clock className="w-3.5 h-3.5" />
                  <span className="text-xs font-medium">{service.estimated_duration_minutes} min</span>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-1.5 text-[#2563EB] opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="text-sm font-semibold">Solicitar</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
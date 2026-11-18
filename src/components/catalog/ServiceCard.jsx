import React from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Star, Clock, ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export default function ServiceCard({ service }) {
  return (
    <Link
      to={createPageUrl("ServiceDetail") + `?id=${service.id}`}
      className="group block bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-lg hover:border-blue-100 transition-all duration-300"
    >
      <div className="flex items-start justify-between mb-3">
        <Badge variant="secondary" className="bg-gray-50 text-gray-600 font-medium text-xs">
          {service.category_name}
        </Badge>
        {service.average_rating > 0 && (
          <div className="flex items-center gap-1">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            <span className="text-sm font-semibold text-gray-700">{service.average_rating}</span>
          </div>
        )}
      </div>

      <h3 className="text-base font-bold text-[#0A1628] group-hover:text-[#2563EB] transition-colors mb-1">
        {service.name}
      </h3>
      <p className="text-sm text-gray-500 line-clamp-2 mb-4">{service.description}</p>

      <div className="flex items-center justify-between">
        <div>
          <span className="text-xl font-extrabold text-[#0A1628]">
            ${service.client_price?.toLocaleString()}
          </span>
          <span className="text-xs text-gray-400 ml-1">MXN</span>
        </div>
        <div className="flex items-center gap-1.5 text-gray-400">
          <Clock className="w-3.5 h-3.5" />
          <span className="text-xs font-medium">{service.estimated_duration_minutes} min</span>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-gray-50 flex items-center gap-1.5 text-[#2563EB] opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="text-sm font-semibold">Ver detalles</span>
        <ArrowRight className="w-4 h-4" />
      </div>
    </Link>
  );
}
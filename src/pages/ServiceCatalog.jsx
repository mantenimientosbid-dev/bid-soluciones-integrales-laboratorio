import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Search, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ServiceCard from "../components/catalog/ServiceCard";

export default function ServiceCatalog() {
  const urlParams = new URLSearchParams(window.location.search);
  const initialCategory = urlParams.get("category") || "Todos";

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: () => base44.entities.ServiceCategory.list("order", 20),
  });

  const { data: services = [], isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["all-services"],
    queryFn: () => base44.entities.Service.filter({ active: true }, "name", 100),
  });

  const filtered = useMemo(() => {
    return services.filter((s) => {
      const matchCategory = selectedCategory === "Todos" || s.category_name === selectedCategory;
      const matchSearch =
        !searchQuery ||
        s.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.description?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [services, selectedCategory, searchQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-[#0A1628] mb-2">Catálogo de servicios</h1>
        <p className="text-gray-500">Precios fijos y transparentes para todos nuestros servicios</p>
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <Input
          aria-label="Buscar servicio"
          placeholder="Buscar servicio..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-12 h-13 rounded-2xl border-gray-200 bg-white text-base shadow-sm focus:border-blue-300 focus:ring-blue-100"
        />
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-4 mb-6 no-scrollbar">
        <button
          onClick={() => setSelectedCategory("Todos")}
          className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold transition-all ${
            selectedCategory === "Todos"
              ? "bg-[#0A1628] text-white shadow-md"
              : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
          }`}
        >
          Todos
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.name)}
            className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-semibold transition-all ${
              selectedCategory === cat.name
                ? "bg-[#0A1628] text-white shadow-md"
                : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Results Count */}
      {!isLoading && !isError && services.length > 0 && <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">{filtered.length} servicios encontrados</p>
      </div>}

      {/* Grid */}
      {isLoading ? (
        <div role="status" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <span className="sr-only">Cargando servicios</span>
          {Array(6).fill(0).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-10 text-center">
          <h2 className="text-lg font-semibold text-[#0A1628] mb-2">No pudimos cargar los servicios</h2>
          <p className="text-gray-600 mb-5">Revisa tu conexión y vuelve a intentarlo.</p>
          <Button onClick={() => refetch()} disabled={isFetching} className="bg-[#013144] hover:bg-[#02465e]">
            {isFetching ? "Cargando..." : "Reintentar"}
          </Button>
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white px-6 py-10 text-center">
          <h2 className="text-lg font-semibold text-[#0A1628] mb-2">Aún no hay servicios disponibles</h2>
          <p className="text-gray-600 mb-5">El catálogo no tiene servicios para elegir en este momento. Puedes volver a cargarlo o regresar al inicio.</p>
          <div className="flex flex-wrap justify-center items-center gap-4">
            <Button onClick={() => refetch()} disabled={isFetching} className="bg-[#013144] hover:bg-[#02465e]">
              {isFetching ? "Cargando..." : "Volver a cargar"}
            </Button>
            <Link to={createPageUrl("Home")} className="text-[#013144] font-semibold underline underline-offset-4">Volver al inicio</Link>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16">
          <SlidersHorizontal className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-1">No se encontraron servicios</h3>
          <p className="text-gray-500">Intenta con otra búsqueda o categoría</p>
          <Button variant="outline" className="mt-5" onClick={() => { setSearchQuery(""); setSelectedCategory("Todos"); }}>
            Ver todos los servicios
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      )}
    </div>
  );
}

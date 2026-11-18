import React, { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Plus, Tag, ChevronRight, X, LayoutGrid, Check } from "lucide-react";

export default function UpsellAfterOrder({ order }) {
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(false);
  const [selectedExtra, setSelectedExtra] = useState(null);
  const [showBrowser, setShowBrowser] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState([]);

  const { data: allServices = [] } = useQuery({
    queryKey: ["services-upsell"],
    queryFn: () => base44.entities.Service.filter({ active: true }, "name", 100),
  });

  const { data: allCategories = [] } = useQuery({
    queryKey: ["categories-upsell"],
    queryFn: () => base44.entities.ServiceCategory.filter({ active: true }, "order", 50),
  });

  const orderedIds = useMemo(() => (order?.services || []).map(s => s.service_id), [order]);
  const mainCategory = useMemo(() => {
    const main = allServices.find(s => orderedIds.includes(s.id));
    return main?.category_name;
  }, [allServices, orderedIds]);

  // 3 suggestions: up to 2 same category + 1 random different
  const suggestions = useMemo(() => {
    const pool = allServices.filter(s => !orderedIds.includes(s.id));
    const samecat = pool.filter(s => s.category_name === mainCategory).slice(0, 2);
    const different = pool.filter(s => s.category_name !== mainCategory);
    const randomOne = different[Math.floor(Math.random() * different.length)];
    const result = [...samecat];
    if (randomOne && result.length < 3) result.push(randomOne);
    while (result.length < 3 && pool.length > result.length) {
      const extra = pool.find(s => !result.includes(s));
      if (extra) result.push(extra);
      else break;
    }
    return result.slice(0, 3);
  }, [allServices, orderedIds, mainCategory]);

  // Services shown in browser filtered by selected categories
  const browserServices = useMemo(() => {
    if (selectedCategories.length === 0) return [];
    return allServices.filter(
      s => !orderedIds.includes(s.id) && selectedCategories.includes(s.category_name)
    );
  }, [allServices, orderedIds, selectedCategories]);

  if (dismissed || !order || order.status === "cancelado") return null;
  if (allServices.length === 0) return null;

  const currentTotal = order.total_price || 0;
  const extraPrice = selectedExtra?.client_price || 0;
  const newTotal = currentTotal + extraPrice;
  const discount = newTotal * 0.1;
  const discountedTotal = newTotal - discount;
  const hasDiscount = selectedExtra !== null;

  const toggleCategory = (name) =>
    setSelectedCategories(prev =>
      prev.includes(name) ? prev.filter(c => c !== name) : [...prev, name]
    );

  const ServiceRow = ({ svc }) => {
    const isSelected = selectedExtra?.id === svc.id;
    return (
      <button
        onClick={() => setSelectedExtra(isSelected ? null : svc)}
        className={`w-full flex items-center justify-between rounded-xl border-2 p-4 text-left transition-all ${
          isSelected ? "bg-blue-50 border-[#2563EB]" : "bg-gray-50 border-gray-100 hover:border-blue-200"
        }`}
      >
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-bold truncate ${isSelected ? "text-[#1E3A8A]" : "text-[#0A1628]"}`}>{svc.name}</p>
          <p className="text-xs text-gray-400 mt-0.5">{svc.estimated_duration_minutes} min · {svc.category_name}</p>
        </div>
        <div className="flex items-center gap-3 ml-3 shrink-0">
          <span className="font-bold text-[#0A1628]">${svc.client_price?.toLocaleString()}</span>
          <div className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all ${
            isSelected ? "bg-[#2563EB] border-[#2563EB]" : "border-gray-300"
          }`}>
            {isSelected ? <Check className="w-3.5 h-3.5 text-white" /> : <Plus className="w-3.5 h-3.5 text-gray-400" />}
          </div>
        </div>
      </button>
    );
  };

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl border border-blue-100 overflow-hidden shadow-sm">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] px-5 py-4 flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-white/15 rounded-xl flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <p className="text-white font-bold text-sm">¡Aprovecha la visita! 🔥</p>
            <p className="text-blue-200 text-xs mt-0.5">Agrega otro servicio y ahorra 10%</p>
          </div>
        </div>
        <button onClick={() => setDismissed(true)} className="text-white/50 hover:text-white p-1 transition-all">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5">
        {/* Suggestions */}
        {!showBrowser && (
          <>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Sugeridos para ti</p>
            <div className="space-y-3 mb-4">
              {suggestions.map(svc => <ServiceRow key={svc.id} svc={svc} />)}
            </div>

            {/* Browse all */}
            <button
              onClick={() => setShowBrowser(true)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border-2 border-dashed border-gray-200 text-sm font-semibold text-gray-500 hover:border-blue-300 hover:text-[#2563EB] transition-all mb-4"
            >
              <LayoutGrid className="w-4 h-4" />
              Ver todas las categorías
            </button>
          </>
        )}

        {/* Category Browser */}
        {showBrowser && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-bold text-[#0A1628]">Explorar categorías</p>
              <button onClick={() => setShowBrowser(false)} className="text-xs text-blue-500 font-semibold">
                ← Sugeridos
              </button>
            </div>

            {/* Category chips */}
            <div className="flex flex-wrap gap-2 mb-4">
              {allCategories.map(cat => {
                const isActive = selectedCategories.includes(cat.name);
                return (
                  <button
                    key={cat.id}
                    onClick={() => toggleCategory(cat.name)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-all ${
                      isActive
                        ? "bg-[#2563EB] border-[#2563EB] text-white"
                        : "bg-gray-50 border-gray-200 text-gray-600 hover:border-blue-200"
                    }`}
                  >
                    {isActive && <Check className="w-3 h-3" />}
                    {cat.name}
                  </button>
                );
              })}
            </div>

            {selectedCategories.length === 0 && (
              <p className="text-center text-xs text-gray-400 py-4">Selecciona una o más categorías para ver servicios</p>
            )}

            {browserServices.length > 0 && (
              <div className="space-y-3 mb-4 max-h-72 overflow-y-auto">
                {browserServices.map(svc => <ServiceRow key={svc.id} svc={svc} />)}
              </div>
            )}
          </motion.div>
        )}

        {/* Discount Preview */}
        <AnimatePresence>
          {hasDiscount && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4">
                <div className="flex items-center gap-2 mb-2">
                  <Tag className="w-4 h-4 text-green-600" />
                  <p className="text-sm font-bold text-green-800">¡10% de descuento aplicado! 🎉</p>
                </div>
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between text-gray-500">
                    <span>Subtotal</span>
                    <span className="line-through">${newTotal.toLocaleString()} MXN</span>
                  </div>
                  <div className="flex justify-between text-green-700 font-semibold">
                    <span>Descuento (10%)</span>
                    <span>-${discount.toLocaleString(undefined, { maximumFractionDigits: 0 })} MXN</span>
                  </div>
                  <div className="flex justify-between font-extrabold text-green-900 pt-1 border-t border-green-200">
                    <span>Nuevo total</span>
                    <span>${discountedTotal.toLocaleString(undefined, { maximumFractionDigits: 0 })} MXN</span>
                  </div>
                </div>
                <p className="text-[10px] text-gray-400 mt-2">*El descuento se aplica al confirmar el nuevo servicio</p>
              </div>

              <button
                onClick={() => navigate(`/BookService?serviceId=${selectedExtra.id}`)}
                className="w-full h-12 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-200"
              >
                Agendar {selectedExtra.name}
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {!hasDiscount && (
          <p className="text-center text-xs text-gray-400 mt-1">Selecciona un servicio para ver tu ahorro</p>
        )}
      </div>
    </motion.div>
  );
}
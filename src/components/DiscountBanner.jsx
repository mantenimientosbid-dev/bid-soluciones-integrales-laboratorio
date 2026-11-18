import React, { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Tag, Sparkles, Plus, Check, X, LayoutGrid, ChevronDown, ChevronUp } from "lucide-react";

export default function DiscountBanner({ count, total, allServices = [], allCategories = [], selectedServiceIds = [], onAddService }) {
  const [open, setOpen] = useState(false);
  const [activeCategories, setActiveCategories] = useState([]);
  const [expandedCats, setExpandedCats] = useState({});

  const availableByCategory = useMemo(() => {
    const grouped = {};
    allServices.forEach(s => {
      if (selectedServiceIds.includes(s.id)) return;
      if (!grouped[s.category_name]) grouped[s.category_name] = [];
      grouped[s.category_name].push(s);
    });
    return grouped;
  }, [allServices, selectedServiceIds]);

  const filteredCategories = useMemo(() => (
    activeCategories.length > 0
      ? activeCategories.filter(c => availableByCategory[c]?.length > 0)
      : Object.keys(availableByCategory)
  ), [activeCategories, availableByCategory]);

  if (count === 0) return null;

  const discountPct = count >= 3 ? 0.15 : count >= 2 ? 0.10 : 0;
  const discount = total * discountPct;
  const discounted = total - discount;

  const toggleCategory = (name) =>
    setActiveCategories(prev => prev.includes(name) ? prev.filter(c => c !== name) : [...prev, name]);

  const toggleExpand = (name) =>
    setExpandedCats(prev => ({ ...prev, [name]: !prev[name] }));

  return (
    <>
      <AnimatePresence mode="wait">
        {count === 1 ? (
          <motion.div
            key="nudge"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="bg-[#FEF9EC] border border-[#F59E0B]/40 rounded-2xl p-4 mb-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="w-8 h-8 bg-[#F59E0B]/20 rounded-xl flex items-center justify-center shrink-0">
                <Tag className="w-4 h-4 text-[#F59E0B]" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-[#1E3A8A]">Ahorra más 💰</p>
                <p className="text-xs text-[#1E3A8A]/70 mt-0.5">
                  Agrega 1 servicio más → <strong>10% off</strong> · Agrega 2 → <strong>15% off</strong>
                </p>
              </div>
              <button
                onClick={() => setOpen(true)}
                className="w-full sm:w-auto shrink-0 text-xs font-bold text-[#1E3A8A] bg-[#F59E0B] hover:bg-[#fbbf24] px-4 py-2.5 rounded-xl transition-all text-center flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar servicio
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="discount"
            initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            className="bg-[#EFF4FF] border border-[#1E3A8A]/20 rounded-2xl p-4 mb-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start gap-3">
              <div className="flex items-center gap-2 flex-1">
                <div className="w-7 h-7 bg-[#F59E0B]/20 rounded-lg flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1E3A8A]">
                    ¡{discountPct * 100}% de descuento aplicado! 🔥
                    {count < 3 && <span className="ml-1 text-xs font-normal text-[#1E3A8A]/60">(agrega 1 más → 15%)</span>}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setOpen(true)}
                className="w-full sm:w-auto shrink-0 text-xs font-bold text-[#1E3A8A] bg-[#F59E0B] hover:bg-[#fbbf24] px-4 py-2 rounded-xl transition-all flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Más servicios
              </button>
            </div>
            <div className="space-y-1 text-sm mt-3 pl-0 sm:pl-9 border-t border-[#1E3A8A]/10 pt-3">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span className="line-through">${total.toLocaleString()} MXN</span>
              </div>
              <div className="flex justify-between text-[#F59E0B] font-semibold">
                <span>Descuento ({discountPct * 100}%)</span>
                <span>-${Math.round(discount).toLocaleString()} MXN</span>
              </div>
              <div className="flex justify-between text-[#1E3A8A] font-extrabold text-base pt-1 border-t border-[#1E3A8A]/10">
                <span>Total con descuento</span>
                <span>${Math.round(discounted).toLocaleString()} MXN</span>
              </div>
            </div>
            <div className="mt-3 pl-0 sm:pl-9">
              <div className="inline-flex items-center gap-1.5 bg-[#1E3A8A] text-white text-xs font-bold px-3 py-1.5 rounded-full">
                <Sparkles className="w-3 h-3" />
                ¡Estás ahorrando ${Math.round(discount).toLocaleString()} MXN con este pedido! 🎉
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Service Browser Modal */}
      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-black/40 z-50"
            />
            {/* Sheet */}
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl max-h-[85vh] flex flex-col"
            >
              {/* Handle */}
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 bg-gray-200 rounded-full" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
                <div>
                  <h2 className="font-bold text-[#0A1628]">Agregar servicios</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {count + (selectedServiceIds.length - count) < 2 ? "Selecciona 1 más → 10% off" : count < 3 ? "Selecciona 1 más → 15% off" : "¡Ya tienes 15% de descuento!"}
                  </p>
                </div>
                <button onClick={() => setOpen(false)} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center">
                  <X className="w-4 h-4 text-gray-500" />
                </button>
              </div>

              {/* Category Filter Chips */}
              <div className="px-4 py-3 border-b border-gray-50">
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    onClick={() => setActiveCategories([])}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-all ${
                      activeCategories.length === 0
                        ? "bg-[#1E3A8A] border-[#1E3A8A] text-white"
                        : "bg-gray-50 border-gray-200 text-gray-600"
                    }`}
                  >
                    Todas
                  </button>
                  {allCategories.map(cat => {
                    const isActive = activeCategories.includes(cat.name);
                    const count = availableByCategory[cat.name]?.length || 0;
                    if (count === 0) return null;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => toggleCategory(cat.name)}
                        className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-all ${
                          isActive
                            ? "bg-[#2563EB] border-[#2563EB] text-white"
                            : "bg-gray-50 border-gray-200 text-gray-600 hover:border-blue-200"
                        }`}
                      >
                        {isActive && <Check className="w-2.5 h-2.5" />}
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Max discount banner */}
              {count >= 3 && (
                <div className="mx-4 mt-3 mb-1 bg-[#EFF4FF] border border-[#1E3A8A]/20 rounded-xl px-4 py-3 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <p className="text-xs text-[#1E3A8A] font-semibold">¡Ya cuentas con el mínimo para el 15% de descuento! Puedes seguir agregando para ahorrar más en total.</p>
                </div>
              )}
              {/* Service List grouped by category */}
              <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {filteredCategories.map(catName => {
                  const svcs = availableByCategory[catName] || [];
                  if (svcs.length === 0) return null;
                  const isExpanded = expandedCats[catName] !== false; // default expanded
                  return (
                    <div key={catName}>
                      <button
                        onClick={() => toggleExpand(catName)}
                        className="flex items-center justify-between w-full mb-2"
                      >
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{catName}</p>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-gray-400" /> : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />}
                      </button>
                      {isExpanded && (
                        <div className="space-y-2">
                          {svcs.map(svc => (
                            <button
                              key={svc.id}
                              onClick={() => { onAddService && onAddService(svc); setOpen(false); }}
                              className="w-full flex items-center justify-between bg-gray-50 hover:bg-blue-50 border border-gray-100 hover:border-blue-200 rounded-xl p-3.5 text-left transition-all active:scale-[0.98]"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-[#0A1628] truncate">{svc.name}</p>
                                <p className="text-xs text-gray-400 mt-0.5">{svc.estimated_duration_minutes} min</p>
                              </div>
                              <div className="flex items-center gap-2 ml-3 shrink-0">
                                <span className="text-sm font-bold text-[#0A1628]">${svc.client_price?.toLocaleString()}</span>
                                <div className="w-7 h-7 bg-[#2563EB] rounded-full flex items-center justify-center">
                                  <Plus className="w-3.5 h-3.5 text-white" />
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
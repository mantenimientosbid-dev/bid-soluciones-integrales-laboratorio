import React, { useState, useEffect, useRef, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import DiscountBanner from "../components/DiscountBanner";
import PaquetesSection from "../components/paquetes/PaquetesSection";
import AddressAutocomplete from "../components/AddressAutocomplete";
import StripePaymentForm from "../components/StripePaymentForm";
import SavePropertyPrompt from "../components/SavePropertyPrompt";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft, Calendar, Clock, MapPin, Loader2,
  Plus, X, Check, ChevronRight, Package, PackagePlus, ChevronDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL_TIME_SLOTS = [
  "08:00", "09:00", "10:00", "11:00", "12:00",
  "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00"
];

function getAvailableSlots(selectedDate) {
  if (!selectedDate) return ALL_TIME_SLOTS;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  if (selectedDate !== todayStr) return ALL_TIME_SLOTS;
  const minHour = now.getHours() + 2 + (now.getMinutes() > 0 ? 1 : 0);
  return ALL_TIME_SLOTS.filter(slot => parseInt(slot, 10) >= minHour);
}

export default function BookService() {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const mainServiceId = urlParams.get("serviceId");

  const [step, setStep] = useState(1);
  const [selectedServices, setSelectedServices] = useState([]);
  const hasServices = selectedServices.length > 0;
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("tarjeta");
  const [user, setUser] = useState(null);
  const [clientPhone, setClientPhone] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [lastTypedAddress, setLastTypedAddress] = useState("");
  const [orderState, setOrderState] = useState(null);
  const [orderAttempt, setOrderAttempt] = useState(0);
  const orderRequests = useRef(new Map());
  const queryClient = useQueryClient();

  const availableSlots = useMemo(() => getAvailableSlots(date), [date]);

  useEffect(() => {
    if (time && !availableSlots.includes(time)) setTime("");
  }, [availableSlots]);

  useEffect(() => {
    base44.auth.me().then(u => { setUser(u); setClientPhone(u?.phone || ""); setClientWhatsapp(u?.whatsapp || u?.phone || ""); }).catch(() => {});
  }, []);

  const { data: services = [] } = useQuery({
    queryKey: ["all-services"],
    queryFn: () => base44.entities.Service.filter({ active: true }, "name", 100),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["all-categories"],
    queryFn: () => base44.entities.ServiceCategory.filter({ active: true }, "order", 50),
  });

  const { data: properties = [] } = useQuery({
    queryKey: ["my-properties"],
    queryFn: async () => {
      const u = await base44.auth.me();
      return base44.entities.Property.filter({ owner_email: u.email });
    },
  });

  const isFromHomeScan = urlParams.get("homescan") === "1";

  // Set main service or load HomeScan cart or restore saved cart after login
  useEffect(() => {
    if (isFromHomeScan) {
      const stored = sessionStorage.getItem("homescan_cart");
      if (stored && selectedServices.length === 0) {
        setSelectedServices(JSON.parse(stored));
      }
      return;
    }
    // Restore cart saved before login redirect
    const savedCart = sessionStorage.getItem("booking_cart");
    if (savedCart && selectedServices.length === 0) {
      const parsed = JSON.parse(savedCart);
      if (parsed.length > 0) {
        setSelectedServices(parsed);
        sessionStorage.removeItem("booking_cart");
        return;
      }
    }
    if (mainServiceId && services.length > 0 && selectedServices.length === 0) {
      const main = services.find(s => s.id === mainServiceId);
      if (main) setSelectedServices([main]);
    }
  }, [mainServiceId, services, isFromHomeScan]);

  const related = services.filter(
    s => s.id !== mainServiceId &&
    s.category_name === selectedServices[0]?.category_name &&
    !selectedServices.find(sel => sel.id === s.id)
  ).slice(0, 4);

  const baseTotal = selectedServices.reduce((sum, s) => sum + (s.client_price || 0), 0);
  const totalTokens = selectedServices.reduce((sum, s) => sum + (s.internal_tokens || 0), 0);
  const totalMinutes = selectedServices.reduce((sum, s) => sum + (s.estimated_duration_minutes || 0), 0);
  const discountPct = selectedServices.length >= 3 ? 0.15 : selectedServices.length >= 2 ? 0.10 : 0;
  const totalPrice = selectedPackage ? selectedPackage.valor_separado : baseTotal;
  const discountAmount = selectedPackage ? selectedPackage.ahorro : Math.round(baseTotal * discountPct);
  const finalPrice = selectedPackage ? selectedPackage.precio_paquete : baseTotal - discountAmount;

  const [expandedId, setExpandedId] = useState(null);
  const [extraMaterials, setExtraMaterials] = useState({}); // { serviceId: ["material1"] }

  const addService = (svc) => setSelectedServices(prev => [...prev, svc]);
  const removeService = (id) => setSelectedServices(prev => prev.filter(s => s.id !== id));

  // Seleccionar un paquete: carga los servicios del catálogo y fija el precio del paquete
  const handleSelectPackage = (pkg) => {
    if (selectedPackage?.id === pkg.id) { setSelectedPackage(null); setSelectedServices([]); return; }
    const svcIds = (pkg.items || []).map(it => it.service_id).filter(Boolean);
    const svcObjects = svcIds.length > 0 ? services.filter(s => svcIds.includes(s.id)) : [];
    setSelectedPackage(pkg);
    setSelectedServices(svcObjects);
  };

  const getMaterials = (svc) => {
    const parts = (svc.common_materials || "").split("|");
    return {
      included: parts[0]?.trim() || null,
      extra: parts[1]?.trim() || null,
    };
  };

  const addExtraMaterial = (svcId, material) => {
    setExtraMaterials(prev => ({
      ...prev,
      [svcId]: [...(prev[svcId] || []), material],
    }));
  };

  const removeExtraMaterial = (svcId, material) => {
    setExtraMaterials(prev => ({
      ...prev,
      [svcId]: (prev[svcId] || []).filter(m => m !== material),
    }));
  };

  const savePropertyMutation = useMutation({
    mutationFn: ({ name, type, addr }) =>
      base44.entities.Property.create({ name, property_type: type, address: addr, owner_email: user?.email }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-properties"] }),
  });

  const handleAddressChange = (val) => {
    setAddress(val);
    // Only show save prompt for manually typed addresses not already saved
    const alreadySaved = properties.some(p => p.address === val);
    if (val && !alreadySaved) {
      setLastTypedAddress(val);
      setShowSavePrompt(true);
    } else {
      setShowSavePrompt(false);
    }
  };

  const handleSaveProperty = (name, type) => {
    savePropertyMutation.mutate({ name, type, addr: lastTypedAddress });
    setShowSavePrompt(false);
  };

  // Bind each order to the complete booking, including edits that do not change its price.
  const bookingKey = JSON.stringify({
    client_email: user?.email,
    client_phone: clientPhone,
    client_whatsapp: clientWhatsapp,
    service_address: address,
    service_date: date,
    service_time: time,
    services: selectedServices.map(s => ({
      service_id: s.id, service_name: s.name, price: s.client_price, tokens: s.internal_tokens,
    })),
    extra_materials_selected: Object.entries(extraMaterials)
      .filter(([, mats]) => mats.length > 0)
      .map(([serviceId, materials]) => ({ service_id: serviceId, materials })),
    total_tokens: totalTokens,
    total_price: finalPrice,
    notes: notes || undefined,
    package_info: selectedPackage
      ? `${selectedPackage.name} — valor separado $${selectedPackage.valor_separado?.toLocaleString()}, ahorro $${selectedPackage.ahorro?.toLocaleString()}, precio paquete $${selectedPackage.precio_paquete?.toLocaleString()} MXN. Incluye: ${(selectedPackage.items || []).map(it => it.service_name).join(", ")}`
      : undefined,
  });
  const pendingOrderId = orderState?.key === bookingKey ? orderState.orderId : null;
  const orderError = orderState?.key === bookingKey ? orderState.error : null;

  useEffect(() => {
    if (step !== 3 || !user || !hasServices) return;
    let active = true;
    setOrderState({ key: bookingKey });

    // Reuse resolved AND in-flight requests when revisiting the same booking.
    // The cache lasts only for this mounted booking page; failed requests may be retried.
    let request = orderRequests.current.get(bookingKey);
    if (!request) {
      const payload = JSON.parse(bookingKey);
      request = (async () => {
        if (payload.client_phone && payload.client_phone !== user.phone) {
          await base44.auth.updateMe({ phone: payload.client_phone, whatsapp: payload.client_whatsapp });
        }
        const res = await base44.functions.invoke("crearOrdenPendientePago", payload);
        const data = res?.data || res;
        if (data?.error || typeof data?.order_id !== "string" || !data.order_id.trim()) {
          throw new Error("Invalid pending order response");
        }
        return data.order_id;
      })();
      orderRequests.current.set(bookingKey, request);
      request.catch(() => orderRequests.current.delete(bookingKey));
    }

    request.then(orderId => {
      if (active) setOrderState({ key: bookingKey, orderId });
    }, () => {
      if (active) setOrderState({ key: bookingKey, error: "No pudimos preparar tu solicitud. Revisa tu conexión y vuelve a intentarlo. Tus datos siguen aquí." });
    });
    // An old response must never enable payment for an edited booking or an unmounted page.
    return () => { active = false; };
  }, [step, user, bookingKey, orderAttempt, hasServices]);

  const handlePaymentSuccess = async (paymentIntentId, discountInfo) => {
    // La orden ya fue creada (VÍA A). El webhook confirma el Pago y deriva el estado.
    // Cupón al 100%: no hay PaymentIntent real → el webhook nunca dispara.
    // Cerramos el ciclo manualmente (marca pagado + onOrderPaid + correos).
    // Pasamos el código del cupón para que el backend distinga prueba (TEST/PRUEBA).
    const esGratis = paymentIntentId && String(paymentIntentId).startsWith("free_");
    if (esGratis && pendingOrderId) {
      try {
        await base44.functions.invoke("confirmarPagoGratis", {
          order_id: pendingOrderId,
          referencia: paymentIntentId,
          cupon_codigo: discountInfo?.code || "",
        });
      } catch (e) {
        console.error("confirmarPagoGratis:", e?.message || e);
      }
    }
    // HomeScan termina en pantalla de confirmación (igual que aceptar cotización);
    // los demás flujos van a Mis servicios como antes.
    if (isFromHomeScan && pendingOrderId) {
      navigate(`/HomeScanConfirm?id=${pendingOrderId}`);
    } else {
      navigate(createPageUrl("MyOrders"));
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => window.history.back()} className="p-1">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <h1 className="font-bold text-[#0A1628]">Agendar servicio</h1>
        </div>
        {/* Progress */}
        <div className="max-w-2xl mx-auto px-4 pb-3">
          <div className="flex gap-2">
            {[1, 2, 3].map(s => (
              <div key={s} className={`h-1 flex-1 rounded-full transition-all ${s <= step ? "bg-[#2563EB]" : "bg-gray-200"}`} />
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Step 1: Services */}
        {step === 1 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <PaquetesSection
              onSelectPackage={handleSelectPackage}
              selectedPackageId={selectedPackage?.id}
            />

            <h2 className="text-xl font-bold text-[#0A1628] mb-1">Tus servicios</h2>
            <p className="text-sm text-gray-500 mb-6">Revisa y agrega servicios adicionales</p>

            {!hasServices && (
              <div role="status" className="rounded-2xl border border-gray-200 bg-white p-6 mb-6">
                <h3 className="font-semibold text-[#013144] mb-2">Primero, elige qué necesitas resolver</h3>
                <p className="text-sm text-gray-600 mb-4">Selecciona al menos un servicio para ver el precio y después elegir fecha y dirección.</p>
                <Link to={createPageUrl("ServiceCatalog")} className="inline-flex items-center justify-center rounded-xl bg-[#013144] px-5 py-3 font-semibold text-white hover:bg-[#02465e]">
                  Elegir un servicio
                </Link>
              </div>
            )}

            <div className="space-y-3 mb-8">
              {selectedServices.map(svc => {
                const { included, extra } = getMaterials(svc);
                const isExpanded = expandedId === svc.id;
                const addedExtras = extraMaterials[svc.id] || [];
                return (
                  <div key={svc.id} className="bg-white rounded-xl border border-gray-100 overflow-hidden transition-all">
                    <div
                      className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition-colors"
                      onClick={() => setExpandedId(isExpanded ? null : svc.id)}
                    >
                      <div>
                        <h3 className="font-semibold text-[#0A1628] text-sm">{svc.name}</h3>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-gray-500">{svc.estimated_duration_minutes} min</span>
                          {included && <span className="text-xs text-[#1E3A8A]/60 flex items-center gap-1"><Package className="w-3 h-3" /> Ver materiales</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0A1628]">${svc.client_price?.toLocaleString()}</span>
                        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                        {selectedServices.length > 1 && (
                          <button onClick={(e) => { e.stopPropagation(); removeService(svc.id); }} className="p-1 hover:bg-red-50 rounded-lg">
                            <X className="w-4 h-4 text-red-400" />
                          </button>
                        )}
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="border-t border-gray-100 px-4 pb-4 pt-3 space-y-3">
                        {included && (
                          <div>
                            <p className="text-xs font-semibold text-[#1E3A8A] flex items-center gap-1.5 mb-2"><Package className="w-3.5 h-3.5" /> Materiales incluidos</p>
                            <div className="flex flex-wrap gap-1.5">
                              {included.split(",").map((m, i) => (
                                <span key={i} className="bg-[#1E3A8A]/5 border border-[#1E3A8A]/15 text-[#1E3A8A] text-xs px-2 py-0.5 rounded-full">✅ {m.trim()}</span>
                              ))}
                            </div>
                          </div>
                        )}
                        {extra && (
                          <div>
                            <p className="text-xs font-semibold text-[#F59E0B] flex items-center gap-1.5 mb-2"><PackagePlus className="w-3.5 h-3.5" /> Materiales extra (puedes adquirirlos con nosotros)</p>
                            <div className="flex flex-wrap gap-1.5">
                              {extra.split(",").map((m, i) => {
                                const trimmed = m.trim();
                                const added = addedExtras.includes(trimmed);
                                return (
                                  <button
                                    key={i}
                                    onClick={(e) => { e.stopPropagation(); added ? removeExtraMaterial(svc.id, trimmed) : addExtraMaterial(svc.id, trimmed); }}
                                    className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-all ${
                                      added
                                        ? "bg-[#1E3A8A] text-white border-[#1E3A8A]"
                                        : "bg-white text-[#92600A] border-[#F59E0B]/40 hover:bg-[#FFF9EC]"
                                    }`}
                                  >
                                    {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                    {trimmed}
                                  </button>
                                );
                              })}
                            </div>
                            {addedExtras.length > 0 && (
                              <p className="text-xs text-[#1E3A8A] mt-2 font-medium">✅ El técnico llevará estos materiales extra.</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {related.length > 0 && (
              <div id="upsell-section" className="mb-8">
                <h3 className="font-bold text-[#0A1628] mb-1">Aprovecha la visita</h3>
                <p className="text-xs text-gray-500 mb-3">Agrega más servicios sin costo de visita adicional</p>
                <div className="space-y-2">
                  {related.map(svc => {
                    const { included, extra } = getMaterials(svc);
                    const isExpanded = expandedId === svc.id;
                    return (
                      <div key={svc.id} className="bg-blue-50/50 rounded-xl border border-blue-100 overflow-hidden">
                        <div
                          className="flex items-center justify-between p-4 cursor-pointer hover:bg-blue-50 transition-colors"
                          onClick={() => setExpandedId(isExpanded ? null : svc.id)}
                        >
                          <div>
                            <h3 className="font-semibold text-[#0A1628] text-sm">{svc.name}</h3>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs text-gray-500">{svc.estimated_duration_minutes} min</span>
                              {included && <span className="text-xs text-[#1E3A8A]/60 flex items-center gap-1"><Package className="w-3 h-3" /> Ver materiales</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#0A1628]">${svc.client_price?.toLocaleString()}</span>
                            <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                            <button onClick={(e) => { e.stopPropagation(); addService(svc); }} className="p-1.5 bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8]">
                              <Plus className="w-4 h-4 text-white" />
                            </button>
                          </div>
                        </div>
                        {isExpanded && included && (
                          <div className="border-t border-blue-100 px-4 pb-3 pt-3">
                            <p className="text-xs font-semibold text-[#1E3A8A] flex items-center gap-1.5 mb-2"><Package className="w-3.5 h-3.5" /> Materiales incluidos</p>
                            <div className="flex flex-wrap gap-1.5">
                              {included.split(",").map((m, i) => (
                                <span key={i} className="bg-white border border-[#1E3A8A]/15 text-[#1E3A8A] text-xs px-2 py-0.5 rounded-full">✅ {m.trim()}</span>
                              ))}
                            </div>
                            {extra && (
                              <p className="text-xs text-[#F59E0B] mt-2 font-medium">⚠️ Requiere: {extra}</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Discount Banner */}
            <DiscountBanner
              count={selectedServices.length}
              total={totalPrice}
              allServices={services}
              allCategories={categories}
              selectedServiceIds={selectedServices.map(s => s.id)}
              onAddService={(svc) => setSelectedServices(prev => [...prev, svc])}
            />

            {/* Total */}
            {hasServices && <div className="bg-gradient-to-r from-[#0A1628] to-[#162544] rounded-2xl p-5 mb-6">
              <div className="flex items-center justify-between text-white">
                <div>
                  <p className="text-white/60 text-sm">Total a pagar</p>
                  {discountAmount > 0 && (
                    <p className="text-white/40 text-sm line-through">${totalPrice.toLocaleString()} MXN</p>
                  )}
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold">${finalPrice.toLocaleString()}</span>
                    <span className="text-white/50">MXN</span>
                  </div>
                  {discountAmount > 0 && (
                    <p className="text-green-400 text-xs font-semibold mt-0.5">¡Ahorras ${discountAmount.toLocaleString()} MXN ({discountPct * 100}% off)! 🎉</p>
                  )}
                </div>
                <div className="text-right text-white/60 text-sm">
                  <p>{selectedServices.length} servicio{selectedServices.length > 1 ? "s" : ""}</p>
                  <p>~{totalMinutes} min</p>
                </div>
              </div>
            </div>}

            {hasServices && !user && (
              <div className="mb-4 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 flex items-center gap-2">
                <span>🔒</span>
                <span>Necesitas iniciar sesión para agendar tu servicio.</span>
              </div>
            )}
            <Button disabled={!hasServices} onClick={() => {
              if (!hasServices) return;
              if (!user) {
                sessionStorage.setItem("booking_cart", JSON.stringify(selectedServices));
                const returnUrl = window.location.pathname + window.location.search;
                navigate(`/auth?from=booking&next=${encodeURIComponent(returnUrl)}`);
                return;
              }
              setStep(2);
            }} className="w-full h-13 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-semibold">
              Continuar <ChevronRight className="w-5 h-5 ml-1" />
            </Button>
          </motion.div>
        )}

        {/* Step 2: Schedule & Address */}
        {step === 2 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <h2 className="text-xl font-bold text-[#0A1628] mb-1">Fecha y dirección</h2>
            <p className="text-sm text-gray-500 mb-6">¿Cuándo y dónde necesitas el servicio?</p>

            <div className="space-y-5">
              <div>
                <Label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" /> Fecha
                </Label>
                <Input type="date" value={date} onChange={e => setDate(e.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                  className="h-12 rounded-xl" />
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-400" /> Horario
                </Label>
                {availableSlots.length === 0 ? (
                  <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                    No hay horarios disponibles para hoy. Por favor selecciona otro día.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2">
                    {availableSlots.map(slot => (
                      <button
                        key={slot}
                        onClick={() => setTime(slot)}
                        className={`py-2.5 rounded-xl text-sm font-medium border transition-all ${
                          time === slot
                            ? "bg-[#2563EB] text-white border-[#2563EB]"
                            : "bg-white text-gray-600 border-gray-200 hover:border-blue-200"
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-gray-400" /> Dirección
                </Label>
                {properties.length > 0 && (
                  <div className="mb-3">
                    <Select onValueChange={(val) => setAddress(val)}>
                      <SelectTrigger className="h-12 rounded-xl">
                        <SelectValue placeholder="Seleccionar propiedad guardada" />
                      </SelectTrigger>
                      <SelectContent>
                        {properties.map(p => (
                          <SelectItem key={p.id} value={p.address}>{p.name} - {p.address}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <AddressAutocomplete
                  value={address}
                  onChange={handleAddressChange}
                  placeholder="Escribe tu dirección completa"
                />
                {showSavePrompt && user && (
                  <SavePropertyPrompt
                    address={lastTypedAddress}
                    onSave={handleSaveProperty}
                    onDismiss={() => setShowSavePrompt(false)}
                  />
                )}
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  📞 Teléfono de contacto <span className="text-red-500">*</span>
                </Label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={e => setClientPhone(e.target.value)}
                  placeholder="+52 446 106 7045"
                  className="h-12 w-full rounded-xl border border-gray-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">Teléfono fijo o celular principal</p>
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  💬 Número de WhatsApp <span className="text-red-500">*</span>
                </Label>
                <input
                  type="tel"
                  value={clientWhatsapp}
                  onChange={e => setClientWhatsapp(e.target.value)}
                  placeholder="+52 446 106 7045"
                  className="h-12 w-full rounded-xl border border-gray-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-400 mt-1">Para que el técnico pueda contactarte por WhatsApp</p>
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700 mb-2">Notas (opcional)</Label>
                <Textarea
                  placeholder="Indicaciones adicionales para el técnico..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="rounded-xl"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-8">
              <Button variant="outline" onClick={() => setStep(1)} className="h-13 rounded-2xl flex-1">
                Atrás
              </Button>
              <Button
                onClick={() => setStep(3)}
                disabled={!hasServices || !date || !time || !address || !clientPhone || !clientWhatsapp}
                className="h-13 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-2xl font-semibold flex-[2]"
              >
                Continuar <ChevronRight className="w-5 h-5 ml-1" />
              </Button>
            </div>
          </motion.div>
        )}

        {/* Step 3: Confirm + Payment */}
        {step === 3 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <h2 className="text-xl font-bold text-[#0A1628] mb-1">Confirmar y pagar</h2>
            <p className="text-sm text-gray-500 mb-6">Revisa los detalles y completa el pago</p>

            <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-4">
              <h3 className="font-semibold text-[#0A1628] mb-3">Resumen</h3>
              <div className="space-y-2">
                {selectedServices.map(svc => (
                  <div key={svc.id} className="flex justify-between text-sm">
                    <span className="text-gray-600">{svc.name}</span>
                    <span className="font-semibold">${svc.client_price?.toLocaleString()}</span>
                  </div>
                ))}
                {discountAmount > 0 && (
                  <div className="flex justify-between text-sm text-green-700 font-semibold">
                    <span>Descuento ({discountPct * 100}%)</span>
                    <span>-${discountAmount.toLocaleString()} MXN</span>
                  </div>
                )}
                <div className="border-t border-gray-100 pt-2 mt-2 flex justify-between font-bold text-[#0A1628]">
                  <span>Total</span>
                  <span>${finalPrice.toLocaleString()} MXN</span>
                </div>
                {discountAmount > 0 && (
                  <div className="text-xs text-green-600 font-semibold text-right">¡Ahorras ${discountAmount.toLocaleString()} MXN! 🎉</div>
                )}
              </div>
              <div className="mt-3 pt-3 border-t border-gray-100 space-y-1.5 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  <span>{date} a las {time}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-gray-400" />
                  <span>{address}</span>
                </div>
              </div>
            </div>

            {pendingOrderId ? (
              <StripePaymentForm
                key={pendingOrderId}
                totalPrice={finalPrice}
                selectedServices={selectedServices}
                onSuccess={handlePaymentSuccess}
                onBack={() => setStep(2)}
                concepto="pago_total"
                order_id={pendingOrderId}
                clientEmail={user?.email}
              />
            ) : (
              <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-4">
                {orderError ? (
                  <div role="alert" className="text-sm text-red-700">
                    <p className="font-semibold mb-1">Tu solicitud aún no está lista para pagar</p>
                    <p>{orderError}</p>
                  </div>
                ) : (
                  <div role="status" className="flex items-center gap-3 text-sm text-gray-600">
                    <Loader2 aria-hidden="true" className="w-5 h-5 animate-spin shrink-0 text-[#013144]" />
                    <p>Preparando tu solicitud. El pago se habilitará cuando esté lista.</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-3 mt-4">
                  <Button variant="outline" onClick={() => setStep(2)}>Editar datos</Button>
                  {orderError && (
                    <Button onClick={() => setOrderAttempt(attempt => attempt + 1)} className="bg-[#013144] hover:bg-[#02445C] text-white">
                      Reintentar
                    </Button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}

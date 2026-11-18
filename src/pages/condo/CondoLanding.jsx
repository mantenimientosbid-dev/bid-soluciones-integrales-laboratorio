import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useMutation } from "@tanstack/react-query";
import {
  Building2, User, Wrench, ArrowLeft, ChevronRight,
  Home, Waves, Dumbbell, Trees, Shield, Calendar,
  Hash, MapPin, Phone, Mail, CheckCircle, Loader2, Copy, Users
} from "lucide-react";
import HomeButton from "../../components/HomeButton";
import AddressAutocomplete from "../../components/AddressAutocomplete";
import { motion, AnimatePresence } from "framer-motion";

const AMENIDADES = [
  { id: "has_casa_club",  label: "Casa Club",        icon: Home },
  { id: "has_alberca",    label: "Alberca",           icon: Waves },
  { id: "has_juegos",     label: "Área de Juegos",    icon: Trees },
  { id: "has_gimnasio",   label: "Gimnasio",          icon: Dumbbell },
  { id: "has_salon",      label: "Salón de Eventos",  icon: Calendar },
  { id: "has_vigilancia", label: "Vigilancia 24h",    icon: Shield },
];

function generateCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export default function CondoLanding() {
  const navigate = useNavigate();
  const [role, setRole] = useState(null); // null | "admin" | "residente"
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Admin flow
  const [adminStep, setAdminStep] = useState("lookup"); // lookup | register | done
  const [searchCode, setSearchCode] = useState("");
  const [foundCondo, setFoundCondo] = useState(null);
  const [searching, setSearching] = useState(false);
  const [condoForm, setCondoForm] = useState({
    name: "", address: "", city: "", total_units: "",
    admin_phone: "", amenidades: [],
  });
  const [createdCondo, setCreatedCondo] = useState(null);
  const [copied, setCopied] = useState(false);

  // Resident flow
  const [residentStep, setResidentStep] = useState("enter_code"); // enter_code | confirm | done
  const [residentCode, setResidentCode] = useState("");
  const [foundCondoResident, setFoundCondoResident] = useState(null);
  const [searchingResident, setSearchingResident] = useState(false);

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      setAuthLoading(false);
    }).catch(() => setAuthLoading(false));
  }, []);

  // --- ADMIN: search existing condo ---
  const handleSearchCondo = async () => {
    if (!searchCode.trim()) return;
    setSearching(true);
    const results = await base44.entities.Condo.filter({ condo_code: searchCode.trim().toUpperCase() });
    if (results.length > 0) {
      setFoundCondo(results[0]);
    } else {
      setFoundCondo(null);
      alert("No se encontró ningún condominio con ese código.");
    }
    setSearching(false);
  };

  const createCondoMutation = useMutation({
    mutationFn: async (data) => {
      const code = generateCode();
      const amenObj = {};
      data.amenidades.forEach(a => { amenObj[a] = true; });
      const condo = await base44.entities.Condo.create({
        name: data.name,
        location: data.address,
        city: data.city,
        total_units: parseInt(data.total_units) || 0,
        admin_email: user?.email,
        admin_name: user?.full_name,
        admin_phone: data.admin_phone,
        condo_code: code,
        active: true,
        ...amenObj,
      });
      // Link admin user to condo
      if (user) {
        await base44.auth.updateMe({ condo_id: condo.id, condo_role: "admin", condo_code: code });
      }
      return condo;
    },
    onSuccess: (condo) => {
      setCreatedCondo(condo);
      setAdminStep("done");
    },
  });

  const handleAccessExistingCondo = async () => {
    if (user && foundCondo) {
      await base44.auth.updateMe({ condo_id: foundCondo.id, condo_role: "admin", condo_code: foundCondo.condo_code });
    }
    navigate("/condo/dashboard/admin");
  };

  // --- RESIDENT: find condo by code ---
  const handleSearchCondoResident = async () => {
    if (!residentCode.trim()) return;
    setSearchingResident(true);
    const results = await base44.entities.Condo.filter({ condo_code: residentCode.trim().toUpperCase() });
    if (results.length > 0) {
      setFoundCondoResident(results[0]);
      setResidentStep("confirm");
    } else {
      alert("Código de condominio no encontrado. Verifica con tu administrador.");
    }
    setSearchingResident(false);
  };

  const joinCondoMutation = useMutation({
    mutationFn: async () => {
      if (user && foundCondoResident) {
        await base44.auth.updateMe({
          condo_id: foundCondoResident.id,
          condo_role: "residente",
          condo_code: foundCondoResident.condo_code,
        });
      }
    },
    onSuccess: () => {
      setResidentStep("done");
    },
  });

  const copyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0F2554]">
        <Loader2 className="w-8 h-8 text-white animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F2554] to-[#1E3A8A] flex flex-col">
      <div className="px-5 pt-6 flex items-center justify-between">
        <HomeButton variant="dark" />
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-white/60" />
          <span className="text-white/70 text-sm font-semibold">BID Condominios</span>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {/* ROLE SELECTION */}
        {!role && (
          <motion.div key="role" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
            className="flex-1 flex flex-col justify-end">
            <div className="px-6 pb-6 pt-10 text-center">
              <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto mb-5">
                <Building2 className="w-8 h-8 text-white" />
              </div>
              <h1 className="text-2xl font-black text-white mb-2">BID Condominios</h1>
              <p className="text-white/60 text-sm">Gestión inteligente de áreas comunes</p>
            </div>

            <div className="bg-white rounded-t-3xl px-5 pt-8 pb-10">
              <p className="text-center text-sm font-semibold text-gray-500 mb-6">¿Cómo ingresas?</p>
              <div className="space-y-3">
                <button
                  onClick={() => {
                    if (!user) { navigate("/auth?next=/condo/landing"); return; }
                    setRole("admin");
                  }}
                  className="w-full bg-[#0F2554] text-white rounded-2xl p-5 flex items-center gap-4 transition-all active:scale-95 hover:bg-[#1E3A8A]"
                >
                  <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center shrink-0">
                    <Wrench className="w-6 h-6 text-amber-400" />
                  </div>
                  <div className="text-left flex-1">
                    <p className="font-bold text-base">Soy Administrador</p>
                    <p className="text-white/60 text-sm">Registra o gestiona tu condominio</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-white/40" />
                </button>

                <button
                  onClick={() => {
                    if (!user) { navigate("/auth?next=/condo/landing"); return; }
                    setRole("residente");
                  }}
                  className="w-full bg-[#F59E0B] text-[#1E2A5A] rounded-2xl p-5 flex items-center gap-4 transition-all active:scale-95 hover:bg-[#D97706]"
                >
                  <div className="w-12 h-12 bg-black/10 rounded-xl flex items-center justify-center shrink-0">
                    <User className="w-6 h-6 text-[#1E2A5A]" />
                  </div>
                  <div className="text-left flex-1">
                    <p className="font-bold text-base">Soy Residente</p>
                    <p className="text-[#1E2A5A]/60 text-sm">Reporta y da seguimiento a problemas</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#1E2A5A]/40" />
                </button>
              </div>

              {!user && (
                <p className="text-center text-xs text-gray-400 mt-5">
                  Necesitas{" "}
                  <button onClick={() => navigate("/auth?next=/condo/landing")} className="text-[#1E3A8A] font-bold hover:underline">
                    iniciar sesión
                  </button>{" "}para continuar
                </p>
              )}
              <p className="text-center text-xs text-gray-400 mt-4">
                Powered by <span className="font-bold text-[#1E3A8A]">BID Soluciones Integrales</span>
              </p>
            </div>
          </motion.div>
        )}

        {/* ADMIN FLOW */}
        {role === "admin" && (
          <motion.div key="admin" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
            className="flex-1 flex flex-col justify-end">
            <div className="px-5 py-6 text-center">
              <p className="text-white font-bold text-lg">Panel de Administrador</p>
              <p className="text-white/60 text-sm mt-1">Hola, {user?.full_name}</p>
            </div>

            <div className="bg-white rounded-t-3xl px-5 pt-7 pb-10">
              <button onClick={() => setRole(null)} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 mb-5">
                <ArrowLeft className="w-4 h-4" /> Volver
              </button>

              {adminStep === "lookup" && (
                <div>
                  <h2 className="text-xl font-black text-[#0F2554] mb-1">Tu Condominio</h2>
                  <p className="text-sm text-gray-500 mb-6">¿Ya tienes un código de condominio registrado?</p>

                  {/* Search by code */}
                  <div className="mb-4">
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Buscar por código</label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          value={searchCode}
                          onChange={e => setSearchCode(e.target.value.toUpperCase())}
                          placeholder="Ej: A4B2XY"
                          maxLength={6}
                          className="w-full h-12 border border-gray-200 rounded-xl pl-9 pr-3 text-sm font-mono font-bold tracking-widest focus:outline-none focus:border-blue-400 uppercase"
                        />
                      </div>
                      <button
                        onClick={handleSearchCondo}
                        disabled={searching || !searchCode.trim()}
                        className="h-12 px-4 bg-[#0F2554] text-white rounded-xl font-bold text-sm disabled:opacity-50 flex items-center gap-1"
                      >
                        {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Buscar"}
                      </button>
                    </div>
                  </div>

                  {foundCondo && (
                    <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mb-4">
                      <div className="flex items-center gap-3 mb-2">
                        <CheckCircle className="w-5 h-5 text-blue-600" />
                        <p className="font-bold text-[#0F2554]">{foundCondo.name}</p>
                      </div>
                      <p className="text-xs text-gray-500 flex items-center gap-1"><MapPin className="w-3 h-3" />{foundCondo.location}</p>
                      {foundCondo.total_units && <p className="text-xs text-gray-500 mt-1">{foundCondo.total_units} propiedades · Código: <strong>{foundCondo.condo_code}</strong></p>}
                      <button
                        onClick={handleAccessExistingCondo}
                        className="mt-3 w-full h-11 bg-[#0F2554] text-white rounded-xl font-bold text-sm"
                      >
                        Ingresar a este condominio
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-3 my-5">
                    <div className="flex-1 h-px bg-gray-200" />
                    <span className="text-xs text-gray-400 font-medium">o</span>
                    <div className="flex-1 h-px bg-gray-200" />
                  </div>

                  <button
                    onClick={() => setAdminStep("register")}
                    className="w-full h-13 border-2 border-[#0F2554] text-[#0F2554] rounded-2xl font-bold py-3.5 text-sm hover:bg-[#0F2554]/5 transition-all"
                  >
                    + Registrar nuevo condominio
                  </button>
                </div>
              )}

              {adminStep === "register" && (
                <div>
                  <button onClick={() => setAdminStep("lookup")} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 mb-4">
                    <ArrowLeft className="w-4 h-4" /> Volver
                  </button>
                  <h2 className="text-xl font-black text-[#0F2554] mb-1">Registrar Condominio</h2>
                  <p className="text-sm text-gray-500 mb-5">Se generará un código único para tus residentes</p>

                  <div className="space-y-3 mb-5">
                    <input
                      value={condoForm.name}
                      onChange={e => setCondoForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Nombre del condominio *"
                      className="w-full h-11 border border-gray-200 rounded-xl px-3 text-sm focus:outline-none focus:border-blue-400"
                    />
                    <AddressAutocomplete
                      value={condoForm.address}
                      onChange={val => setCondoForm(p => ({ ...p, address: val }))}
                      placeholder="Dirección completa *"
                      onPlaceSelected={(place) => {
                        const comps = place.address_components || [];
                        const get = (type) => comps.find(c => c.types.includes(type))?.long_name || "";
                        const city = get("locality") || get("sublocality_level_1") || get("administrative_area_level_2");
                        if (city) setCondoForm(p => ({ ...p, city }));
                      }}
                      className="h-11"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={condoForm.city}
                        onChange={e => setCondoForm(p => ({ ...p, city: e.target.value }))}
                        placeholder="Ciudad *"
                        className="h-11 border border-gray-200 rounded-xl px-3 text-sm focus:outline-none focus:border-blue-400"
                      />
                      <div className="relative">
                        <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="number"
                          value={condoForm.total_units}
                          onChange={e => setCondoForm(p => ({ ...p, total_units: e.target.value }))}
                          placeholder="Nº casas *"
                          className="w-full h-11 border border-gray-200 rounded-xl pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400"
                        />
                      </div>
                    </div>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="tel"
                        value={condoForm.admin_phone}
                        onChange={e => setCondoForm(p => ({ ...p, admin_phone: e.target.value }))}
                        placeholder="Teléfono del administrador"
                        className="w-full h-11 border border-gray-200 rounded-xl pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400"
                      />
                    </div>
                  </div>

                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Áreas comunes</p>
                  <div className="grid grid-cols-2 gap-2 mb-5">
                    {AMENIDADES.map(am => {
                      const Icon = am.icon;
                      const active = condoForm.amenidades.includes(am.id);
                      return (
                        <button
                          key={am.id}
                          onClick={() => setCondoForm(p => ({
                            ...p,
                            amenidades: active ? p.amenidades.filter(x => x !== am.id) : [...p.amenidades, am.id]
                          }))}
                          className={`flex items-center gap-2 p-3 rounded-xl border-2 text-sm font-semibold transition-all ${
                            active ? "border-[#0F2554] bg-[#0F2554]/5 text-[#0F2554]" : "border-gray-200 text-gray-500"
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${active ? "text-[#0F2554]" : "text-gray-400"}`} />
                          {am.label}
                          {active && <CheckCircle className="w-3.5 h-3.5 ml-auto" />}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    onClick={() => createCondoMutation.mutate(condoForm)}
                    disabled={!condoForm.name || !condoForm.address || !condoForm.city || !condoForm.total_units || createCondoMutation.isPending}
                    className="w-full h-13 bg-[#0F2554] text-white rounded-2xl font-bold py-3.5 disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    {createCondoMutation.isPending
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> Registrando...</>
                      : <>Registrar y obtener código <ChevronRight className="w-5 h-5" /></>
                    }
                  </button>
                </div>
              )}

              {adminStep === "done" && createdCondo && (
                <div className="text-center">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-green-500" />
                  </div>
                  <h2 className="text-xl font-black text-[#0F2554] mb-1">¡Condominio registrado!</h2>
                  <p className="text-sm text-gray-500 mb-6">Comparte este código con tus residentes</p>

                  <div className="bg-[#0F2554] rounded-2xl p-5 mb-5">
                    <p className="text-white/60 text-xs mb-2">Código del condominio</p>
                    <div className="flex items-center justify-center gap-3">
                      <span className="text-4xl font-black text-white tracking-widest font-mono">{createdCondo.condo_code}</span>
                      <button onClick={() => copyCode(createdCondo.condo_code)} className="w-9 h-9 bg-white/10 rounded-xl flex items-center justify-center hover:bg-white/20">
                        {copied ? <CheckCircle className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-white" />}
                      </button>
                    </div>
                    <p className="text-white/40 text-xs mt-3">Los residentes ingresan este código para unirse a {createdCondo.name}</p>
                  </div>

                  <div className="bg-gray-50 rounded-xl p-4 text-left mb-5 space-y-1.5">
                    <p className="text-xs font-bold text-gray-500 uppercase mb-2">Resumen</p>
                    <p className="text-sm text-gray-700"><span className="font-semibold">Condominio:</span> {createdCondo.name}</p>
                    <p className="text-sm text-gray-700"><span className="font-semibold">Dirección:</span> {createdCondo.location}</p>
                    {createdCondo.total_units && <p className="text-sm text-gray-700"><span className="font-semibold">Casas:</span> {createdCondo.total_units}</p>}
                  </div>

                  <button
                    onClick={() => navigate("/condo/walkthrough")}
                    className="w-full h-13 bg-[#F59E0B] text-[#1E2A5A] rounded-2xl font-bold py-3.5 flex items-center justify-center gap-2 mb-3"
                  >
                    🔍 Iniciar Diagnóstico del Condominio
                  </button>
                  <button
                    onClick={() => navigate("/condo/dashboard/admin")}
                    className="w-full h-11 border-2 border-gray-200 text-gray-500 rounded-2xl font-semibold text-sm"
                  >
                    Ir al panel después
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* RESIDENT FLOW */}
        {role === "residente" && (
          <motion.div key="residente" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}
            className="flex-1 flex flex-col justify-end">
            <div className="px-5 py-6 text-center">
              <p className="text-white font-bold text-lg">Acceso de Residente</p>
              <p className="text-white/60 text-sm mt-1">Hola, {user?.full_name}</p>
            </div>

            <div className="bg-white rounded-t-3xl px-5 pt-7 pb-10">
              <button onClick={() => { setRole(null); setResidentStep("enter_code"); setFoundCondoResident(null); setResidentCode(""); }}
                className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 mb-5">
                <ArrowLeft className="w-4 h-4" /> Volver
              </button>

              {residentStep === "enter_code" && (
                <div>
                  <h2 className="text-xl font-black text-[#0F2554] mb-1">Unirse al Condominio</h2>
                  <p className="text-sm text-gray-500 mb-6">Ingresa el código que te dio tu administrador</p>

                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-5 flex items-start gap-3">
                    <Hash className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-amber-800">¿No tienes un código?</p>
                      <p className="text-xs text-amber-700 mt-0.5">Solicita el código de tu condominio al administrador del edificio.</p>
                    </div>
                  </div>

                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 block">Código del condominio</label>
                  <input
                    value={residentCode}
                    onChange={e => setResidentCode(e.target.value.toUpperCase())}
                    placeholder="Ej: A4B2XY"
                    maxLength={6}
                    className="w-full h-14 border-2 border-gray-200 rounded-2xl px-4 text-2xl font-mono font-black tracking-widest text-center focus:outline-none focus:border-[#0F2554] uppercase mb-5"
                  />

                  <button
                    onClick={handleSearchCondoResident}
                    disabled={searchingResident || residentCode.length < 4}
                    className="w-full h-13 bg-[#F59E0B] text-[#1E2A5A] rounded-2xl font-bold py-3.5 disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    {searchingResident
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> Buscando...</>
                      : <>Buscar mi condominio <ChevronRight className="w-5 h-5" /></>
                    }
                  </button>
                </div>
              )}

              {residentStep === "confirm" && foundCondoResident && (
                <div>
                  <h2 className="text-xl font-black text-[#0F2554] mb-1">Confirmar</h2>
                  <p className="text-sm text-gray-500 mb-5">¿Eres residente de este condominio?</p>

                  <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 mb-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-11 h-11 bg-[#0F2554] rounded-xl flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <p className="font-black text-[#0F2554] text-base">{foundCondoResident.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">Código: <strong className="font-mono">{foundCondoResident.condo_code}</strong></p>
                      </div>
                    </div>
                    {foundCondoResident.location && (
                      <p className="text-xs text-gray-600 flex items-center gap-1.5 mb-1.5">
                        <MapPin className="w-3.5 h-3.5 text-gray-400" /> {foundCondoResident.location}
                      </p>
                    )}
                    {foundCondoResident.total_units && (
                      <p className="text-xs text-gray-600 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-gray-400" /> {foundCondoResident.total_units} propiedades
                      </p>
                    )}
                    {/* Amenidades */}
                    {Object.entries({
                      has_casa_club: "Casa Club", has_alberca: "Alberca", has_juegos: "Juegos",
                      has_gimnasio: "Gimnasio", has_salon: "Salón", has_vigilancia: "Vigilancia"
                    }).filter(([k]) => foundCondoResident[k]).length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {Object.entries({
                          has_casa_club: "🏠 Casa Club", has_alberca: "🏊 Alberca", has_juegos: "🌳 Juegos",
                          has_gimnasio: "💪 Gimnasio", has_salon: "🎉 Salón", has_vigilancia: "🔒 Vigilancia"
                        }).filter(([k]) => foundCondoResident[k]).map(([k, v]) => (
                          <span key={k} className="text-[11px] bg-white border border-blue-200 text-blue-700 px-2 py-0.5 rounded-full font-medium">{v}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={() => { setResidentStep("enter_code"); setFoundCondoResident(null); }}
                      className="flex-1 h-12 border-2 border-gray-200 text-gray-600 rounded-xl font-semibold text-sm"
                    >
                      No es este
                    </button>
                    <button
                      onClick={() => joinCondoMutation.mutate()}
                      disabled={joinCondoMutation.isPending}
                      className="flex-[2] h-12 bg-[#0F2554] text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                    >
                      {joinCondoMutation.isPending
                        ? <><Loader2 className="w-4 h-4 animate-spin" /> Uniendo...</>
                        : <>Sí, soy residente <CheckCircle className="w-4 h-4" /></>
                      }
                    </button>
                  </div>
                </div>
              )}

              {residentStep === "done" && (
                <div className="text-center py-4">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-green-500" />
                  </div>
                  <h2 className="text-xl font-black text-[#0F2554] mb-1">¡Bienvenido!</h2>
                  <p className="text-sm text-gray-500 mb-1">Tu cuenta está vinculada a</p>
                  <p className="text-base font-black text-[#0F2554] mb-6">{foundCondoResident?.name}</p>
                  <button
                    onClick={() => navigate("/condo/dashboard/user")}
                    className="w-full h-13 bg-[#F59E0B] text-[#1E2A5A] rounded-2xl font-bold py-3.5"
                  >
                    Ir a mi panel de residente
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
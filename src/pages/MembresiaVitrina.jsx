import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Loader2, Check, Crown, Sparkles, Home, Users, Building } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 0 })}`;

const LINEAS = {
  Hogar: {
    titulo: "Membresías BID Hogar",
    bajada: "El plan ideal para tu hogar — Tu casa siempre atendida, con un solo equipo de confianza y precios sin sorpresas.",
    icon: Home,
  },
  Airbnb: {
    titulo: "Planes BID para Airbnb",
    bajada: "Mantenimiento profesional y sin sorpresas para tu propiedad. Cada plan especifica exactamente qué servicios incluye, cuáles tienen descuento y cuáles se cotizan aparte — sin ambigüedad.",
    icon: Building,
  },
};

// Perfiles que ayudan al cliente a elegir plan (solo línea Hogar)
const PERFILES_HOGAR = [
  { icon: Building, titulo: "Anfitrión Airbnb", recomienda: "Línea Airbnb", descripcion: "Rentas tu propiedad y cada reseña cuenta.", linea: "Airbnb" },
  { icon: Home, titulo: "Renuevas poco a poco", recomienda: "BID HOGAR", descripcion: "Vives en una casa con historia y quieres irla mejorando a tu ritmo.", linea: "Hogar" },
  { icon: Users, titulo: "Casa nueva, por instalar", recomienda: "BID BÁSICO", descripcion: "Acabas de mudarte y tienes la lista pendiente.", linea: "Hogar" },
];

const QUE_INCLUYE = [
  "Mano de obra completa",
  "Materiales básicos estándar",
  "Evidencia con fotos antes y después",
  "Garantía de 7 días",
];

const FOOTER_AIRBNB = "Materiales premium o trabajos fuera de alcance (bombas, calentadores, cerraduras de alta seguridad, pintura especial) se cotizan por separado — siempre antes de iniciar. Los servicios adicionales fuera del plan aplican el descuento de tu membresía (20% / 25% / 30%).";

export default function MembresiaVitrina() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState(null);

  // Determinar línea inicial desde URL (?linea=airbnb)
  const urlParams = new URLSearchParams(window.location.search);
  const paramLinea = urlParams.get("linea");
  const initialLinea = paramLinea === "airbnb" ? "Airbnb" : "Hogar";
  const [linea, setLinea] = useState(initialLinea);

  const { data: planes = [], isLoading } = useQuery({
    queryKey: ["membresia-planes-activos"],
    queryFn: () => base44.entities.MembresiaPlan.filter({ active: true }, "order_index", 50),
  });

  const planesLinea = planes.filter(p => (p.linea || "Hogar") === linea);
  const config = LINEAS[linea];
  const LineIcon = config.icon;

  async function adquirir(plan) {
    setBusyId(plan.id);
    try {
      const r = await base44.functions.invoke("solicitarMembresia", { plan_id: plan.id });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      toast({ title: "Solicitud enviada", description: "Quedó pendiente; el equipo te dará seguimiento." });
      qc.invalidateQueries({ queryKey: ["mi-membresia"] });
      navigate("/mi-membresia");
    } catch (e) {
      toast({ title: "No se pudo solicitar", description: e?.message || String(e), variant: "destructive" });
    } finally { setBusyId(null); }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Selector de línea */}
      <div className="flex justify-center gap-2 mb-6">
        {Object.keys(LINEAS).map(key => {
          const Icon = LINEAS[key].icon;
          return (
            <button
              key={key}
              onClick={() => setLinea(key)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all"
              style={{
                backgroundColor: linea === key ? BID_NAVY : "#fff",
                color: linea === key ? BID_GOLD : BID_NAVY,
                border: `2px solid ${linea === key ? BID_NAVY : "#E5E7EB"}`,
              }}
            >
              <Icon className="w-4 h-4" />
              {key}
            </button>
          );
        })}
      </div>

      {/* Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-3" style={{ backgroundColor: BID_NAVY }}>
          <LineIcon className="w-7 h-7" style={{ color: BID_GOLD }} />
        </div>
        <h1 className="text-3xl font-extrabold" style={{ color: BID_NAVY }}>{config.titulo}</h1>
        <p className="text-base text-gray-600 mt-3 max-w-2xl mx-auto font-medium">{config.bajada}</p>
        <p className="text-sm text-gray-400 mt-2">Mensual, sin contrato. Cancela cuando quieras.</p>
      </div>

      {/* Perfiles — solo línea Hogar */}
      {linea === "Hogar" && (
        <div className="mb-8">
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide text-center mb-4">¿Cuál es tu perfil?</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PERFILES_HOGAR.map((p, i) => {
              const PIcon = p.icon;
              const clickable = !!p.linea && p.linea !== linea;
              return (
                <button
                  key={i}
                  onClick={() => clickable && setLinea(p.linea)}
                  className="bg-white rounded-xl p-4 border text-center transition-all hover:shadow-md"
                  style={{ borderColor: "#E5E7EB", cursor: clickable ? "pointer" : "default" }}
                >
                  <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl mb-2" style={{ backgroundColor: "#F0F9FF" }}>
                    <PIcon className="w-5 h-5" style={{ color: BID_NAVY }} />
                  </div>
                  <p className="font-bold text-sm" style={{ color: BID_NAVY }}>{p.titulo}</p>
                  <p className="text-xs text-gray-500 mt-1 mb-2">{p.descripcion}</p>
                  <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}>
                    {clickable ? `Ver línea ${p.linea}` : `Te recomienda: ${p.recomienda}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Planes de la línea activa */}
      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} /></div>
      ) : planesLinea.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center text-gray-400 border" style={{ borderColor: "#E5E7EB" }}>
          Aún no hay planes disponibles en esta línea. Vuelve pronto.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {planesLinea.map((p) => {
            const destacado = p.popular === true;
            return (
              <div key={p.id} className="bg-white rounded-2xl p-5 flex flex-col relative shadow-sm"
                style={{ border: `2px solid ${destacado ? BID_GOLD : "#E5E7EB"}` }}>
                {destacado && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
                    <Sparkles className="w-3 h-3 inline mr-1" /> POPULAR
                  </span>
                )}
                <h3 className="text-lg font-extrabold" style={{ color: BID_NAVY }}>{p.name}</h3>
                {p.ideal_for && (
                  <p className="text-xs text-gray-400 mt-0.5">Para: {p.ideal_for}</p>
                )}
                <div className="flex items-end gap-1 mt-2">
                  <span className="text-3xl font-extrabold" style={{ color: BID_NAVY }}>{money(p.price)}</span>
                  <span className="text-sm text-gray-400 mb-1">/ {p.periodicity === "anual" ? "año" : "mes"}</span>
                </div>
                {p.description && <p className="text-sm text-gray-500 mt-2">{p.description}</p>}
                <ul className="mt-4 space-y-2 flex-1">
                  {(p.benefits || []).map((b, j) => (
                    <li key={j} className="flex items-start gap-2 text-sm text-gray-700">
                      <span className="rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ width: 18, height: 18, backgroundColor: "#DCFCE7" }}>
                        <Check className="w-3 h-3" style={{ color: "#15803D" }} />
                      </span>
                      {b}
                    </li>
                  ))}
                  {(!p.benefits || p.benefits.length === 0) && <li className="text-sm text-gray-400">Sin beneficios definidos.</li>}
                </ul>
                <button
                  onClick={() => adquirir(p)}
                  disabled={busyId === p.id}
                  className="mt-5 w-full py-3 rounded-xl font-bold disabled:opacity-50"
                  style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 48 }}>
                  {busyId === p.id ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : "Adquirir"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Qué incluye cada servicio */}
      <div className="mt-8 bg-white rounded-2xl p-5 border" style={{ borderColor: "#E5E7EB" }}>
        <h3 className="text-sm font-bold mb-3" style={{ color: BID_NAVY }}>Qué incluye cada servicio</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {QUE_INCLUYE.map((q, i) => (
            <div key={i} className="flex items-center gap-2 text-sm text-gray-600">
              <span className="rounded-full flex items-center justify-center shrink-0" style={{ width: 18, height: 18, backgroundColor: "#DCFCE7" }}>
                <Check className="w-3 h-3" style={{ color: "#15803D" }} />
              </span>
              {q}
            </div>
          ))}
        </div>
      </div>

      {/* Footer — diferente por línea */}
      {linea === "Airbnb" ? (
        <p className="text-center text-xs text-gray-500 mt-6 max-w-2xl mx-auto leading-relaxed">
          {FOOTER_AIRBNB}
        </p>
      ) : (
        <p className="text-center text-sm text-gray-500 mt-6 font-medium">
          Cada servicio incluido = mano de obra + materiales básicos. Sin letra chica.
        </p>
      )}
      <p className="text-center text-xs text-gray-400 mt-2">
        El cobro se gestiona manualmente por ahora; no se realiza ningún cargo en línea al solicitar.
      </p>
    </div>
  );
}
import React, { useState, useEffect } from "react";
import AdminSidebar from "../components/AdminSidebar";
import EmailAutomationPanel from "../components/admin/EmailAutomationPanel";
import MotoresIAVisual from "../components/admin/MotoresIAVisual";
import { base44 } from "@/api/base44Client";
import { Cog } from "lucide-react";

// ─── Toggle row ───────────────────────────────────────────────────────────────
function ToggleRow({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-0">
      <div>
        <p className="text-sm font-semibold text-gray-800">{label}</p>
        {description && <p className="text-xs text-gray-400 mt-0.5">{description}</p>}
      </div>
      <button
        onClick={() => onChange(!checked)}
        className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors shrink-0"
        style={{ backgroundColor: checked ? "#013144" : "#D1D5DB" }}
      >
        <span
          className="inline-block h-4 w-4 rounded-full bg-white shadow transition-transform"
          style={{ transform: checked ? "translateX(22px)" : "translateX(2px)" }}
        />
      </button>
    </div>
  );
}

// ─── Section card ─────────────────────────────────────────────────────────────
function Section({ title, children }) {
  return (
    <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
      <h2 className="font-bold text-gray-900 mb-3 text-sm uppercase tracking-wider">{title}</h2>
      {children}
    </div>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────
const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const CIUDADES_DEFAULT = [
  { name: "CDMX", active: true },
  { name: "Guadalajara", active: true },
  { name: "Monterrey", active: true },
  { name: "Puebla", active: false },
  { name: "Querétaro", active: false },
  { name: "Tijuana", active: false },
  { name: "León", active: false },
  { name: "Cancún", active: false },
];

const LS_KEYS = {
  features:  "bid_config_features",
  ciudades:  "bid_config_ciudades",
  horarios:  "bid_config_horarios",
};

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function AdminConfiguracion() {
  const [features, setFeatures] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEYS.features)) || {
      homescan: true, whatsapp: true, chatbot: true, condos: true, referidos: true, biders: true, requireWorkProof: false,
    }; } catch { return { homescan: true, whatsapp: true, chatbot: true, condos: true, referidos: true, biders: true, requireWorkProof: false }; }
  });

  const [ciudades, setCiudades] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEYS.ciudades)) || CIUDADES_DEFAULT; }
    catch { return CIUDADES_DEFAULT; }
  });

  const [horarios, setHorarios] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(LS_KEYS.horarios)) || DIAS.map(d => ({
        day: d, active: d !== "Domingo", start: "08:00", end: "18:00",
      }));
    } catch {
      return DIAS.map(d => ({ day: d, active: d !== "Domingo", start: "08:00", end: "18:00" }));
    }
  });

  // Persist to localStorage
  useEffect(() => { localStorage.setItem(LS_KEYS.features, JSON.stringify(features)); }, [features]);
  useEffect(() => { localStorage.setItem(LS_KEYS.ciudades, JSON.stringify(ciudades)); }, [ciudades]);
  useEffect(() => { localStorage.setItem(LS_KEYS.horarios, JSON.stringify(horarios)); }, [horarios]);

  const toggleFeature = (key) => setFeatures(f => ({ ...f, [key]: !f[key] }));
  const toggleCiudad  = (i)   => setCiudades(c => c.map((item, idx) => idx === i ? { ...item, active: !item.active } : item));
  const toggleDia     = (i)   => setHorarios(h => h.map((item, idx) => idx === i ? { ...item, active: !item.active } : item));
  const setHour       = (i, field, val) => setHorarios(h => h.map((item, idx) => idx === i ? { ...item, [field]: val } : item));

  // Cotización con proveedores (OpSettings)
  const [montoMin, setMontoMin] = useState(2000);
  const [modoPrueba, setModoPrueba] = useState(true);
  const [correoPrueba, setCorreoPrueba] = useState("mantenimientosbid@gmail.com");
  const [settingsId, setSettingsId] = useState(null);
  const [savingMin, setSavingMin] = useState(false);
  useEffect(() => {
    base44.entities.OpSettings.list().then(r => {
      const s = r?.[0];
      if (s) {
        setSettingsId(s.id);
        setMontoMin(Number(s.solicitar_materiales_monto_min) || 2000);
        setModoPrueba(s.solicitar_materiales_modo_prueba !== false);
        setCorreoPrueba(s.solicitar_materiales_correo_prueba || "mantenimientosbid@gmail.com");
      }
    }).catch(() => {});
  }, []);
  const saveProvSettings = async () => {
    setSavingMin(true);
    try {
      const payload = {
        solicitar_materiales_monto_min: Number(montoMin) || 2000,
        solicitar_materiales_modo_prueba: !!modoPrueba,
        solicitar_materiales_correo_prueba: correoPrueba || "mantenimientosbid@gmail.com",
      };
      if (settingsId) await base44.entities.OpSettings.update(settingsId, payload);
      else { const s = await base44.entities.OpSettings.create({ role: "admin", ...payload }); setSettingsId(s.id); }
    } finally { setSavingMin(false); }
  };

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-6 pt-6 pb-5 flex items-center gap-3">
          <Cog className="w-6 h-6 text-gray-400" />
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">Configuración</h1>
            <p className="text-sm text-gray-400 mt-0.5">Ajustes generales de la plataforma</p>
          </div>
        </div>

        <div className="px-6 pb-8 space-y-5 max-w-3xl">

          {/* General */}
          <Section title="General — Funciones activas">
            <ToggleRow label="BID HomeScan"         description="Escaneo inteligente del hogar con IA"        checked={features.homescan}  onChange={() => toggleFeature("homescan")} />
            <ToggleRow label="Botón WhatsApp"        description="Flotante de WhatsApp en toda la app"        checked={features.whatsapp}  onChange={() => toggleFeature("whatsapp")} />
            <ToggleRow label="ChatBot BID"           description="Asistente virtual flotante"                 checked={features.chatbot}   onChange={() => toggleFeature("chatbot")} />
            <ToggleRow label="Módulo Condominios"    description="Landing y dashboards de condominios"        checked={features.condos}    onChange={() => toggleFeature("condos")} />
            <ToggleRow label="Programa de Referidos" description="Código de referido y créditos"              checked={features.referidos} onChange={() => toggleFeature("referidos")} />
            <ToggleRow label="Quiero ser Bider"      description="Registro y dashboard de técnicos"           checked={features.biders}    onChange={() => toggleFeature("biders")} />
          </Section>

          {/* Zonas de cobertura */}
          {/* Evidencia de Servicio */}
          <Section title="Evidencia de Servicio">
            <ToggleRow
              label="Exigir evidencia para completar orden"
              description="Al activarse, las órdenes no podrán pasar a Completado sin evidencia (fotos + firma) registrada."
              checked={features.requireWorkProof}
              onChange={() => toggleFeature("requireWorkProof")}
            />
            <p className="text-xs text-gray-400 mt-3">
              {features.requireWorkProof
                ? "🔴 Candado ACTIVADO — se requiere WorkProof completado para cerrar órdenes."
                : "🟢 Candado apagado — las órdenes se completan como siempre."}
            </p>
          </Section>

          {/* Zonas de cobertura */}
          <Section title="Zonas de cobertura">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ciudades.map((c, i) => (
                <button
                  key={c.name}
                  onClick={() => toggleCiudad(i)}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-all"
                  style={{
                    borderColor: c.active ? "#013144" : "#E5E7EB",
                    backgroundColor: c.active ? "#013144" : "#F9FAFB",
                    color: c.active ? "white" : "#6B7280",
                  }}
                >
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.active ? "#FFCC16" : "#D1D5DB" }} />
                  {c.name}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-3">
              {ciudades.filter(c => c.active).length} ciudades activas
            </p>
          </Section>

          {/* Horarios */}
          <Section title="Horarios de servicio">
            <div className="space-y-2">
              {horarios.map((h, i) => (
                <div key={h.day} className="flex flex-wrap items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                  <div className="w-24 shrink-0 flex items-center gap-2">
                    <button
                      onClick={() => toggleDia(i)}
                      className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0"
                      style={{ backgroundColor: h.active ? "#013144" : "#D1D5DB" }}
                    >
                      <span
                        className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform"
                        style={{ transform: h.active ? "translateX(18px)" : "translateX(2px)" }}
                      />
                    </button>
                    <span className={`text-sm font-medium ${h.active ? "text-gray-800" : "text-gray-400"}`}>
                      {h.day.slice(0, 3)}
                    </span>
                  </div>
                  {h.active ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={h.start}
                        onChange={e => setHour(i, "start", e.target.value)}
                        className="text-sm border border-gray-200 rounded-lg px-2 py-1 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
                      />
                      <span className="text-gray-400 text-sm">a</span>
                      <input
                        type="time"
                        value={h.end}
                        onChange={e => setHour(i, "end", e.target.value)}
                        className="text-sm border border-gray-200 rounded-lg px-2 py-1 text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-200"
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-gray-400 italic">No disponible</span>
                  )}
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-3">Los cambios se guardan automáticamente.</p>
          </Section>

          {/* Cotización con proveedores */}
          <Section title="Cotización con proveedores">
            <div className="flex items-end gap-3 flex-wrap">
              <div>
                <label className="text-xs text-gray-500 block mb-1">Monto mínimo de materiales (MXN) para cotizar automático</label>
                <input type="number" value={montoMin} onChange={e => setMontoMin(e.target.value)} className="text-sm border border-gray-200 rounded-lg px-3 py-2 w-40 focus:outline-none focus:ring-2 focus:ring-blue-200" />
              </div>
              <button onClick={saveProvSettings} disabled={savingMin} className="px-4 py-2 rounded-lg text-sm font-bold" style={{ backgroundColor: "#013144", color: "white" }}>{savingMin ? "Guardando..." : "Guardar"}</button>
            </div>
            <p className="text-xs text-gray-400 mt-2">Debajo de este monto, la cotización a proveedores solo se dispara manualmente. Por encima, se dispara solo al confirmar un trabajo (cliente firma y agenda).</p>
            <div className="mt-4 pt-3 border-t border-gray-100">
              <ToggleRow label="Modo prueba (redirige correos a ti)" description="ENCENDIDO por defecto. Los correos de solicitud llegan a tu correo, no a los proveedores, con asunto [PRUEBA]. Apágalo cuando estés listo para escribirles de verdad." checked={modoPrueba} onChange={() => setModoPrueba(v => !v)} />
              <div className="mt-3">
                <label className="text-xs text-gray-500 block mb-1">Correo de prueba (a dónde redirigir)</label>
                <input type="email" value={correoPrueba} onChange={e => setCorreoPrueba(e.target.value)} className="text-sm border border-gray-200 rounded-lg px-3 py-2 w-full max-w-xs focus:outline-none focus:ring-2 focus:ring-blue-200" />
              </div>
              <p className="text-xs mt-2" style={{ color: modoPrueba ? "#991B1B" : "#6B7280" }}>
                {modoPrueba ? "🔴 MODO PRUEBA ACTIVO — los proveedores NO reciben correos." : "🟢 Modo producción — los proveedores SÍ reciben los correos."}
              </p>
              <p className="text-[11px] text-gray-400 mt-1">Recuerda guardar los cambios con el botón de arriba.</p>
            </div>
          </Section>

          {/* Motores de IA visual */}
          <MotoresIAVisual />

          {/* Correos automáticos */}
          <EmailAutomationPanel />

        </div>
      </div>
    </div>
  );
}
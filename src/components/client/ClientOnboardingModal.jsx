import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, User, Mail, Phone, MessageCircle, MapPin, Sparkles, Loader2 } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

export default function ClientOnboardingModal({ user, onClose }) {
  const firstName = (user?.full_name || "").split(" ")[0] || "";
  const [phone, setPhone] = useState(user?.phone || "");
  const [whatsapp, setWhatsapp] = useState(user?.whatsapp || user?.phone || "");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);

  const finish = async (extra = {}) => {
    setSaving(true);
    try {
      await base44.auth.updateMe({ phone, whatsapp, onboarding_completed: true, ...extra });
      if (address.trim() && user?.email) {
        try {
          await base44.entities.Property.create({
            name: "Casa",
            property_type: "residencial",
            address: address.trim(),
            owner_email: user.email,
          });
        } catch (e) { /* no bloquear */ }
      }
    } catch (e) { /* no bloquear el onboarding */ }
    setSaving(false);
    onClose();
  };

  const handleSkip = async () => {
    setSaving(true);
    try { await base44.auth.updateMe({ onboarding_completed: true }); } catch (e) {}
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="px-5 pt-5 pb-4 relative" style={{ background: BID_NAVY }}>
          <button
            onClick={handleSkip}
            className="absolute top-3 right-3 text-white/70 hover:text-white p-1"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-5 h-5" style={{ color: BID_GOLD }} />
            <span className="text-xs font-bold uppercase tracking-wider text-white/70">Bienvenida a BID</span>
          </div>
          <h2 className="text-xl font-extrabold text-white leading-tight">
            ¡Hola{firstName ? `, ${firstName}` : ""}! 👋
          </h2>
          <p className="text-sm text-white/80 mt-1 leading-snug">
            Ya tenemos tu información en BID. Confirmemos tus datos para agilizar tus servicios.
          </p>
        </div>

        {/* Body */}
        <div className="px-5 py-5 space-y-4">
          {/* Solo lectura: nombre + email */}
          <div className="grid grid-cols-1 gap-3">
            <div className="flex items-center gap-3 bg-[#F4F6F8] rounded-xl px-3 py-3">
              <User className="w-4 h-4 text-gray-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-gray-400">Nombre</p>
                <p className="text-sm font-semibold text-gray-800 truncate">{user?.full_name || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-[#F4F6F8] rounded-xl px-3 py-3">
              <Mail className="w-4 h-4 text-gray-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase text-gray-400">Correo</p>
                <p className="text-sm font-semibold text-gray-800 truncate">{user?.email || "—"}</p>
              </div>
            </div>
          </div>

          {/* Editables */}
          <div>
            <label className="text-xs font-bold text-gray-600 mb-1 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-gray-400" /> Teléfono
            </label>
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              placeholder="+52 55 1234 5678"
              className="w-full h-12 rounded-xl border border-gray-200 px-3 text-sm focus:outline-none focus:border-[#013144] focus:ring-1 focus:ring-[#013144]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-gray-600 mb-1 flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-gray-400" /> WhatsApp
            </label>
            <input
              type="tel"
              value={whatsapp}
              onChange={e => setWhatsapp(e.target.value)}
              placeholder="+52 55 1234 5678"
              className="w-full h-12 rounded-xl border border-gray-200 px-3 text-sm focus:outline-none focus:border-[#013144] focus:ring-1 focus:ring-[#013144]"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-gray-600 mb-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400" /> Dirección principal <span className="text-gray-400 font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              placeholder="Calle, número, colonia, ciudad"
              className="w-full h-12 rounded-xl border border-gray-200 px-3 text-sm focus:outline-none focus:border-[#013144] focus:ring-1 focus:ring-[#013144]"
            />
            <p className="text-[11px] text-gray-400 mt-1">La guardaremos como tu primera propiedad.</p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 pt-1 flex flex-col gap-2">
          <button
            onClick={() => finish()}
            disabled={saving}
            className="w-full h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ background: BID_NAVY, color: "#fff", minHeight: 52 }}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar y continuar"}
          </button>
          <button
            onClick={handleSkip}
            disabled={saving}
            className="w-full h-11 rounded-xl text-sm font-semibold text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-60"
          >
            Lo haré después
          </button>
        </div>
      </div>
    </div>
  );
}
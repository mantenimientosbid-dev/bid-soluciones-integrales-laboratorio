import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Mail, MessageCircle, Loader2, CheckCircle, AlertCircle } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const SEGMENTOS = [
  { value: "condominio", label: "Condominio" },
  { value: "poliza_mantenimiento", label: "Póliza de mantenimiento" },
  { value: "negocio", label: "Negocio" },
  { value: "individual", label: "Individual (hogar)" },
  { value: "airbnb_anfitrion", label: "Airbnb / Anfitrión" },
];

export default function FichaEnviarModal({ open, lead, onClose, onSent }) {
  const [segmento, setSegmento] = useState(lead?.segmento || "");
  const [lineaMembresia, setLineaMembresia] = useState("auto");
  const [viaEmail, setViaEmail] = useState(true);
  const [viaWhats, setViaWhats] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  React.useEffect(() => {
    if (lead) {
      setSegmento(lead.segmento || "");
      setLineaMembresia("auto");
      setViaEmail(!!lead.client_email);
      setViaWhats(false);
      setResult(null);
    }
  }, [lead]);

  if (!lead) return null;

  const hasEmail = !!lead.client_email;
  const hasPhone = !!lead.client_phone;
  const valid = segmento && (viaEmail || viaWhats);

  async function handleSend() {
    setSending(true);
    setResult(null);
    try {
      const sendVia = viaEmail && viaWhats ? "ambos" : viaEmail ? "email" : "whatsapp";
      // Resolver línea de membresía: "auto" según segmento, o la que el admin eligió
      const resolvedLinea = lineaMembresia === "auto"
        ? (["individual", "poliza_mantenimiento"].includes(segmento) ? "Hogar" : "Airbnb")
        : lineaMembresia;
      const res = await base44.functions.invoke("generarFichaInformativa", {
        lead_id: lead.id,
        segmento,
        send_via: sendVia,
        linea_membresia: resolvedLinea,
      });
      const data = res.data || res;
      if (data.ok) {
        setResult({ ok: true, whatsapp_url: data.whatsapp_url, email_sent: data.email_sent, email_error: data.email_error, folio: data.folio });
        if (data.whatsapp_url) {
          window.open(data.whatsapp_url, "_blank");
        }
        if (onSent) onSent(data);
      } else {
        setResult({ ok: false, error: data.error || "Error desconocido" });
      }
    } catch (e) {
      setResult({ ok: false, error: e?.message || String(e) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-extrabold">📄 Enviar ficha informativa</DialogTitle>
        </DialogHeader>

        {result?.ok ? (
          <div className="space-y-4 py-2">
            <div className="flex flex-col items-center text-center gap-2 py-4">
              <CheckCircle className="w-12 h-12" style={{ color: "#10B981" }} />
              <p className="font-bold text-gray-900">¡Ficha enviada!</p>
              <p className="text-xs text-gray-400">Folio: {result.folio}</p>
              {result.email_sent && <p className="text-xs text-green-600 flex items-center gap-1"><Mail className="w-3 h-3" /> Correo enviado a {lead.client_email}</p>}
              {result.email_error && <p className="text-xs text-red-500 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Error correo: {result.email_error}</p>}
              {result.whatsapp_url && <p className="text-xs text-green-600 flex items-center gap-1"><MessageCircle className="w-3 h-3" /> WhatsApp abierto en otra pestaña</p>}
            </div>
            <Button onClick={onClose} className="w-full font-bold" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
              Listo
            </Button>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Cliente */}
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="font-bold text-gray-900 text-sm">{lead.client_name}</p>
              {lead.client_email && <p className="text-xs text-gray-500">✉ {lead.client_email}</p>}
              {lead.client_phone && <p className="text-xs text-gray-500">📞 {lead.client_phone}</p>}
            </div>

            {/* Segmento */}
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-1.5">Segmento</p>
              <Select value={segmento} onValueChange={setSegmento}>
                <SelectTrigger className="w-full rounded-xl"><SelectValue placeholder="Seleccionar segmento" /></SelectTrigger>
                <SelectContent>
                  {SEGMENTOS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Línea de membresía */}
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-1.5">Línea de membresía</p>
              <Select value={lineaMembresia} onValueChange={setLineaMembresia}>
                <SelectTrigger className="w-full rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (según segmento)</SelectItem>
                  <SelectItem value="Hogar">Hogar</SelectItem>
                  <SelectItem value="Airbnb">Airbnb</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-gray-400 mt-1">
                {lineaMembresia === "auto"
                  ? `Se mostrará: ${["individual", "poliza_mantenimiento"].includes(segmento) ? "Hogar" : "Airbnb"}`
                  : `Se mostrará la línea ${lineaMembresia}`}
              </p>
            </div>

            {/* Canales */}
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-1.5">Enviar por</p>
              <div className="space-y-2">
                <ChannelRow icon={Mail} label="Correo electrónico" disabled={!hasEmail} hint={!hasEmail ? "El lead no tiene email" : lead.client_email}
                  checked={viaEmail} onChange={setViaEmail} />
                <ChannelRow icon={MessageCircle} label="WhatsApp" disabled={!hasPhone} hint={!hasPhone ? "El lead no tiene teléfono" : "Se abre en otra pestaña"}
                  checked={viaWhats} onChange={setViaWhats} />
              </div>
            </div>

            {result?.error && (
              <div className="rounded-xl p-2.5 text-xs text-red-600 bg-red-50 border border-red-100 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {result.error}
              </div>
            )}

            <Button onClick={handleSend} disabled={!valid || sending} className="w-full font-bold" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
              {sending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {sending ? "Enviando..." : "Enviar ficha"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChannelRow({ icon: Icon, label, checked, onChange, disabled, hint }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className="w-full flex items-center gap-3 p-3 rounded-xl border transition-all disabled:opacity-40"
      style={{
        borderColor: checked ? BID_NAVY : "#E5E7EB",
        backgroundColor: checked ? "#FFF6D6" : "white",
      }}
    >
      <Icon className="w-4 h-4 shrink-0" style={{ color: checked ? BID_NAVY : "#9CA3AF" }} />
      <div className="flex-1 text-left">
        <p className="text-sm font-semibold text-gray-800">{label}</p>
        {hint && <p className="text-xs text-gray-400">{hint}</p>}
      </div>
      <span className="w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0"
        style={{ borderColor: checked ? BID_NAVY : "#D1D5DB", backgroundColor: checked ? BID_NAVY : "white" }}>
        {checked && <CheckCircle className="w-4 h-4" style={{ color: BID_GOLD }} />}
      </span>
    </button>
  );
}
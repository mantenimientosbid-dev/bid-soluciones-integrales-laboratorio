import React, { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Share2, MessageCircle, Mail, Copy, Loader2, CheckCircle, UserPlus, Home, Building, Store, KeyRound, BedDouble } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const CATALOGOS = [
  { value: "individual", label: "Casa (Individual)", icon: Home },
  { value: "poliza_mantenimiento", label: "Póliza de mantenimiento", icon: KeyRound },
  { value: "airbnb_anfitrion", label: "Airbnb / Anfitrión", icon: BedDouble },
  { value: "negocio", label: "Negocio", icon: Store },
  { value: "condominio", label: "Condominio", icon: Building },
];

export default function CompartirCatalogoModal({ open, onClose, onLeadCreated }) {
  const [step, setStep] = useState(1);
  const [segmento, setSegmento] = useState("");
  const [nombre, setNombre] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [channel, setChannel] = useState("whatsapp");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [savingLead, setSavingLead] = useState(false);

  // Fetch available fichas to know which segmentos are ready
  const { data: fichasDisponibles } = useQuery({
    queryKey: ["fichas-informativas"],
    queryFn: () => base44.entities.FichaInformativa.list(),
    enabled: open,
    staleTime: 60000,
  });
  const segmentosListos = new Set((fichasDisponibles || []).map(f => f.segmento));

  useEffect(() => {
    if (open) {
      setStep(1); setSegmento(""); setNombre(""); setPhone(""); setEmail("");
      setChannel("whatsapp"); setResult(null); setSending(false); setSavingLead(false);
    }
  }, [open]);

  async function handleShare() {
    setSending(true);
    setResult(null);
    try {
      const res = await base44.functions.invoke("compartirCatalogo", {
        segmento, nombre: nombre || undefined, phone: phone || undefined,
        email: email || undefined, send_via: channel,
      });
      const data = res.data || res;
      if (data.ok) {
        setResult(data);
        if (channel === "whatsapp" && data.whatsapp_url) {
          window.open(data.whatsapp_url, "_blank");
        }
        setStep(3);
      } else {
        setResult({ error: data.error || "Error" });
        setStep(3);
      }
    } catch (e) {
      setResult({ error: e?.message || String(e) });
      setStep(3);
    } finally { setSending(false); }
  }

  async function handleSaveLead() {
    setSavingLead(true);
    try {
      const lead = await base44.entities.PipelineLead.create({
        client_name: nombre || "Prospecto",
        client_phone: phone || undefined,
        client_email: email || undefined,
        segmento,
        source: "otro",
        service_type: "mantenimiento_general",
        stage: "leads",
        ficha_enviada_at: new Date().toISOString(),
        ficha_enviada_segmento: segmento,
        ficha_enviada_folio: result?.folio,
      });
      if (onLeadCreated) onLeadCreated(lead);
      onClose();
    } catch (e) {
      alert("No se pudo guardar el lead: " + (e?.message || e));
    } finally { setSavingLead(false); }
  }

  function copyLink() {
    if (result?.public_url) {
      navigator.clipboard.writeText(result.public_url).then(() => {});
    }
  }

  const canShare = channel === "copy" || (channel === "whatsapp" && phone) || (channel === "email" && email);

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-extrabold flex items-center gap-2">
            <Share2 className="w-5 h-5" style={{ color: BID_NAVY }} /> Compartir catálogo
          </DialogTitle>
        </DialogHeader>

        {/* Step 1: Select catalog */}
        {step === 1 && (
          <div className="space-y-2 py-1">
            <p className="text-sm text-gray-500 mb-3">Elige qué catálogo enviar:</p>
            {CATALOGOS.map(cat => {
              const Icon = cat.icon;
              const selected = segmento === cat.value;
              const listo = segmentosListos.has(cat.value);
              return (
                <button key={cat.value} onClick={() => listo && setSegmento(cat.value)} disabled={!listo}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all"
                  style={{ borderColor: selected ? BID_NAVY : "#E5E7EB", backgroundColor: selected ? "#F0F9FF" : "#fff", opacity: listo ? 1 : 0.45 }}>
                  <Icon className="w-5 h-5 shrink-0" style={{ color: selected ? BID_NAVY : "#9CA3AF" }} />
                  <span className="text-sm font-semibold flex-1 text-left" style={{ color: selected ? BID_NAVY : "#374151" }}>{cat.label}</span>
                  {listo ? (selected && <CheckCircle className="w-5 h-5" style={{ color: BID_NAVY }} />)
                    : <span className="text-[10px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">Próximamente</span>}
                </button>
              );
            })}
            <Button onClick={() => segmento && setStep(2)} disabled={!segmento}
              className="w-full font-bold mt-3 rounded-xl" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
              Continuar
            </Button>
          </div>
        )}

        {/* Step 2: Send details */}
        {step === 2 && (
          <div className="space-y-3 py-1">
            <div>
              <Label className="text-sm font-semibold text-gray-700">Nombre (opcional)</Label>
              <Input className="mt-1 rounded-xl" value={nombre} onChange={e => setNombre(e.target.value)}
                placeholder="Para personalizar el catálogo" />
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-700 mb-1.5">Cómo enviar</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { val: "whatsapp", icon: MessageCircle, label: "WhatsApp" },
                  { val: "email", icon: Mail, label: "Correo" },
                  { val: "copy", icon: Copy, label: "Copiar link" },
                ].map(ch => {
                  const Icon = ch.icon;
                  const active = channel === ch.val;
                  return (
                    <button key={ch.val} onClick={() => setChannel(ch.val)}
                      className="flex flex-col items-center gap-1 p-2.5 rounded-xl border-2 transition-all"
                      style={{ borderColor: active ? BID_NAVY : "#E5E7EB", backgroundColor: active ? "#F0F9FF" : "#fff" }}>
                      <Icon className="w-4 h-4" style={{ color: active ? BID_NAVY : "#9CA3AF" }} />
                      <span className="text-[11px] font-bold" style={{ color: active ? BID_NAVY : "#6B7280" }}>{ch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {channel === "whatsapp" && (
              <div>
                <Label className="text-sm font-semibold text-gray-700">Teléfono / WhatsApp</Label>
                <Input className="mt-1 rounded-xl" value={phone} onChange={e => setPhone(e.target.value)}
                  placeholder="Ej: 446 106 7045" />
              </div>
            )}

            {channel === "email" && (
              <div>
                <Label className="text-sm font-semibold text-gray-700">Correo</Label>
                <Input className="mt-1 rounded-xl" type="email" value={email} onChange={e => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com" />
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button onClick={() => setStep(1)} variant="outline" className="flex-1 rounded-xl">Atrás</Button>
              <Button onClick={handleShare} disabled={sending || !canShare}
                className="flex-1 font-bold rounded-xl" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                {sending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
                {sending ? "Enviando..." : "Compartir"}
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Result + lead capture */}
        {step === 3 && (
          <div className="space-y-4 py-1">
            {result?.error ? (
              <div className="text-center py-4">
                <p className="text-sm font-bold text-red-600">{result.error}</p>
                <Button onClick={() => setStep(2)} variant="outline" className="mt-3 rounded-xl">Reintentar</Button>
              </div>
            ) : (
              <>
                <div className="text-center py-2">
                  <CheckCircle className="w-12 h-12 mx-auto" style={{ color: "#10B981" }} />
                  <p className="font-bold text-sm mt-2" style={{ color: BID_NAVY }}>¡Catálogo compartido!</p>
                  <p className="text-xs text-gray-400">Folio: {result?.folio}</p>
                </div>

                {result?.public_url && (
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-gray-50 border" style={{ borderColor: "#E5E7EB" }}>
                    <span className="text-xs text-gray-400 flex-1 truncate">{result.public_url}</span>
                    <Button size="sm" variant="ghost" onClick={copyLink} className="shrink-0">
                      <Copy className="w-3.5 h-3.5" /> Copiar
                    </Button>
                  </div>
                )}

                {/* Lead capture — sin estorbar */}
                <div className="rounded-xl p-3 border-2" style={{ borderColor: BID_GOLD, backgroundColor: "#FFF6D6" }}>
                  <p className="text-sm font-bold mb-2" style={{ color: BID_NAVY }}>¿Guardar como lead?</p>
                  <p className="text-xs text-gray-500 mb-3">
                    {nombre || phone || email
                      ? `Datos: ${[nombre, phone, email].filter(Boolean).join(" · ")}`
                      : "No capturaste datos."}
                    {" · "}
                    Segmento: {CATALOGOS.find(c => c.value === segmento)?.label}
                  </p>
                  <div className="flex gap-2">
                    <Button onClick={onClose} variant="outline" size="sm" className="flex-1 rounded-xl">No, gracias</Button>
                    <Button onClick={handleSaveLead} disabled={savingLead || (!nombre && !phone && !email)}
                      size="sm" className="flex-1 font-bold rounded-xl" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                      {savingLead ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5 mr-1" />}
                      {savingLead ? "Guardando..." : "Guardar lead"}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
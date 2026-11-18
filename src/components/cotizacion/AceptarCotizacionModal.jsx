import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import SignaturePad from "../workproof/SignaturePad";
import PagoTarjetaModal from "./PagoTarjetaModal";
import AgendarCotizacionModal from "./AgendarCotizacionModal";
import { X, Loader2, CheckCircle2, MessageCircle, ShieldCheck, LayoutDashboard, CreditCard as CardIcon, CalendarCheck } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_PHONE = "524461067045";

function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}

// Modal reutilizable para aceptar y firmar una cotización (por token).
// Sube la firma (UploadFile) y llama a `aceptarCotizacion`. No cobra en línea.
export default function AceptarCotizacionModal({ token, folio, total, clientName, authed = false, onGoPanel, onClose, onAccepted }) {
  const [signature, setSignature] = useState(null);
  const [name, setName] = useState(clientName || "");
  const [acepto, setAcepto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [showCardPay, setShowCardPay] = useState(false);
  const [showAgendar, setShowAgendar] = useState(false);
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    if (showCardPay && !userEmail) {
      base44.auth.me().then((u) => setUserEmail(u?.email || "")).catch(() => {});
    }
  }, [showCardPay]);

  const anticipo = Math.round((Number(total) || 0) * 0.5 * 100) / 100;

  async function handleSubmit() {
    setError(null);
    if (!signature) { setError("Captura tu firma primero."); return; }
    if (!name.trim()) { setError("Escribe tu nombre completo."); return; }
    if (!acepto) { setError("Debes aceptar la casilla de condiciones."); return; }
    setSubmitting(true);
    try {
      const blob = await (await fetch(signature)).blob();
      const file = new File([blob], `firma-${folio || "cotizacion"}.png`, { type: "image/png" });
      const up = await base44.integrations.Core.UploadFile({ file });
      const signature_url = up?.file_url;
      if (!signature_url) throw new Error("No se pudo guardar la firma.");

      const r = await base44.functions.invoke("aceptarCotizacion", {
        token,
        accepted_by: name.trim(),
        signature_url,
      });
      const d = r?.data || r;
      if (d?.error) throw new Error(d.error);
      setResult({
        folio: d.folio || folio,
        anticipo_amount: d.anticipo_amount ?? anticipo,
        accepted_at: d.accepted_at,
        cotizacion_id: d.cotizacion_id || "",
      });
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Error al aceptar la cotización.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleWhatsApp() {
    const msg = encodeURIComponent(
      `Hola BID 👋, acepté y firmé la cotización ${result?.folio || folio}. ` +
      `Anticipo 50%: ${formatMXN(result?.anticipo_amount || anticipo)} MXN. ` +
      `¿Me indican cómo realizar el pago y coordinamos la fecha?`
    );
    window.open(`https://wa.me/${BID_PHONE}?text=${msg}`, "_blank");
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center overflow-auto p-3">
      <div className="bg-white w-full max-w-md rounded-2xl mt-4 mb-4 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 rounded-t-2xl" style={{ background: BID_NAVY }}>
          <h3 className="text-white font-bold text-sm flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" style={{ color: BID_GOLD }} /> Aceptar y firmar cotización
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {result ? (
          <div className="p-5 space-y-4">
            <div className="text-center py-2">
              <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center" style={{ background: "#DCFCE7" }}>
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
              <h4 className="font-extrabold mt-3" style={{ color: BID_NAVY }}>
                ¡Gracias! Aceptaste tu cotización {result.folio}
              </h4>
              <p className="text-sm text-gray-500 mt-1">Te contactaremos para coordinar fecha y hora.</p>
            </div>

            <div className="rounded-xl p-4" style={{ background: "#FFF8E6", border: "1px solid #FFCC16" }}>
              <p className="text-[10px] font-bold uppercase mb-1" style={{ color: BID_NAVY }}>Anticipo 50% (pendiente)</p>
              <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{formatMXN(result.anticipo_amount)} MXN</p>
              <p className="text-xs text-gray-600 mt-2 leading-relaxed">
                Para confirmar tu fecha, realiza el pago del anticipo: puedes pagar con tarjeta desde esta app,
                o por transferencia SPEI / depósito. Tu asesor de BID te enviará los datos exactos por WhatsApp.
              </p>
            </div>

            <button
              onClick={() => setShowAgendar(true)}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl text-base font-extrabold"
              style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 56 }}
            >
              <CalendarCheck className="w-5 h-5" /> Agendar mi servicio
            </button>
            {onGoPanel && (
              <button
                onClick={() => { if (onAccepted) onAccepted(result); if (onClose) onClose(); onGoPanel(); }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border-2"
                style={{ borderColor: BID_NAVY, color: BID_NAVY, minHeight: 48 }}
              >
                <LayoutDashboard className="w-4 h-4" /> Ir a mi panel
              </button>
            )}
            <details className="pt-1">
              <summary className="text-xs text-gray-500 cursor-pointer text-center py-2 select-none">Opciones de pago del anticipo</summary>
              <div className="space-y-2 pt-1">
                {authed && result.cotizacion_id && (
                  <button
                    onClick={() => setShowCardPay(true)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-white"
                    style={{ background: BID_NAVY, minHeight: 44 }}
                  >
                    <CardIcon className="w-4 h-4" style={{ color: BID_GOLD }} /> Pagar con tarjeta · {formatMXN(result.anticipo_amount)} MXN
                  </button>
                )}
                <button
                  onClick={handleWhatsApp}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-white bg-green-600"
                  style={{ minHeight: 44 }}
                >
                  <MessageCircle className="w-4 h-4" /> Pagar por WhatsApp
                </button>
              </div>
            </details>
            <button
              onClick={() => { if (onAccepted) onAccepted(result); if (onClose) onClose(); }}
              className="w-full py-2.5 rounded-xl text-sm font-bold"
              style={{ color: BID_NAVY, minHeight: 44 }}
            >
              Listo
            </button>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div className="rounded-xl p-3 bg-gray-50 text-xs text-gray-600 leading-relaxed">
              Al aceptar generamos tu orden de servicio y registramos un <strong>anticipo del 50%</strong>
              ({formatMXN(anticipo)} MXN) como pendiente. Puedes pagarlo con tarjeta desde esta app o por transferencia.
            </div>

            <div>
              <label className="text-xs font-bold mb-1 block" style={{ color: BID_NAVY }}>Nombre completo del cliente</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre"
                className="w-full px-3 py-3 rounded-xl border border-gray-200 text-sm"
              />
            </div>

            <div>
              <p className="text-xs font-bold mb-1.5" style={{ color: BID_NAVY }}>Firma del cliente</p>
              <div style={{ minHeight: 300 }}>
                <SignaturePad onConfirm={setSignature} hideConfirm />
              </div>
            </div>

            <label className="flex items-start gap-3 text-xs text-gray-600 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={acepto}
                onChange={(e) => setAcepto(e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0"
                style={{ accentColor: BID_NAVY }}
              />
              <span>Acepto esta cotización y sus condiciones, y autorizo a BID Soluciones Integrales a coordinar mi servicio.</span>
            </label>

            {error && <p className="text-xs text-red-500 text-center">{error}</p>}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold disabled:opacity-50"
              style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52 }}
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {submitting ? "Procesando…" : "Aceptar y firmar"}
            </button>
          </div>
        )}
      </div>

      {showCardPay && result?.cotizacion_id && (
        <PagoTarjetaModal
          cotizacion_id={result.cotizacion_id}
          concepto="anticipo"
          amountDisplay={result.anticipo_amount || anticipo}
          clientEmail={userEmail}
          folio={result.folio || folio}
          onClose={() => setShowCardPay(false)}
          onSuccess={() => setShowCardPay(false)}
        />
      )}
      {showAgendar && (
        <AgendarCotizacionModal
          cotizacion={{ token, folio: result?.folio || folio, linked_order_id: "", service_label: "" }}
          onClose={() => setShowAgendar(false)}
        />
      )}
    </div>
  );
}
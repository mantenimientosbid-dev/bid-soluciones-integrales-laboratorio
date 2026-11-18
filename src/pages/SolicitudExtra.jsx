import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import SignaturePad from "@/components/workproof/SignaturePad";
import { Download, MessageCircle, Loader2, AlertCircle, CheckCircle2, XCircle, ShieldCheck } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_PHONE = "524461067045";
const LOGO = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/a464fda30_LOGOAZUL.png";

function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}

function formatDateMX(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${parseInt(d)} de ${months[parseInt(m) - 1]} de ${y}`;
}

// Página PÚBLICA: el cliente ve la solicitud de trabajo extra y puede
// AUTORIZAR (con firma) o RECHAZAR (con motivo opcional).
// Acceso por token (link de correo/WhatsApp). No requiere login.
export default function SolicitudExtra() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState(null); // null | "authorize" | "reject"
  const [signature, setSignature] = useState(null);
  const [name, setName] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    (async () => {
      if (!token) { setError("Enlace inválido."); setLoading(false); return; }
      try {
        const res = await base44.functions.invoke("getSolicitudExtraPublic", { token });
        const d = res?.data ?? res;
        if (!d || d.error) { setError(d?.error || "Solicitud no encontrada."); setLoading(false); return; }
        setData(d);
        setName(d.client_name || "");
      } catch (e) {
        setError(e?.message || "Error al cargar la solicitud.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSubmit() {
    if (mode === "authorize") {
      if (!signature) { setError("Captura tu firma primero."); return; }
      if (!name.trim()) { setError("Escribe tu nombre completo."); return; }
    }
    setSubmitting(true);
    setError(null);
    try {
      let payload = { token: new URLSearchParams(window.location.search).get("token"), action: mode };
      if (mode === "authorize") {
        const blob = await (await fetch(signature)).blob();
        const file = new File([blob], `firma-${data.folio}.png`, { type: "image/png" });
        const up = await base44.integrations.Core.UploadFile({ file });
        payload.signature_url = up?.file_url;
        payload.accepted_by = name.trim();
        if (!payload.signature_url) throw new Error("No se pudo guardar la firma.");
      } else {
        payload.rejected_reason = rejectReason.trim();
      }

      const r = await base44.functions.invoke("responderSolicitudExtra", payload);
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setResult({ mode, status: d.status, folio: d.folio });
    } catch (e) {
      setError(e?.message || "Error al procesar tu respuesta.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleDownload() {
    if (!data?.html) return;
    const blob = new Blob([data.html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement("a");
    a.href = url;
    a.download = data.file_name || `${data.folio}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleWhatsApp() {
    const msg = encodeURIComponent(
      `Hola BID, ${result?.mode === "authorize" ? "autorizo" : "rechacé"} la solicitud de trabajo extra ${data?.folio || ""}.`
    );
    window.open(`https://wa.me/${BID_PHONE}?text=${msg}`, "_blank");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin" style={{ color: BID_NAVY }} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "#EAF1F6" }}>
        <div className="max-w-sm w-full bg-white rounded-2xl p-6 text-center">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 text-red-500" />
          <p className="font-bold text-gray-800 mb-1">{error}</p>
          <p className="text-xs text-gray-500 mb-4">Solicita a tu asesor de BID un nuevo enlace.</p>
          <a
            href={`https://wa.me/${BID_PHONE}?text=${encodeURIComponent("Hola BID 👋, tuve un problema abriendo el enlace de mi solicitud de trabajo extra. ¿Me pueden apoyar?")}`}
            target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold"
            style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 48 }}
          >
            <MessageCircle className="w-4 h-4" /> Contactar a BID por WhatsApp
          </a>
        </div>
      </div>
    );
  }

  const isPendiente = data?.status === "pendiente";
  const isAutorizada = data?.status === "autorizada";
  const isRechazada = data?.status === "rechazada";
  const isVencida = data?.status === "vencida";

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50" style={{ background: BID_NAVY }}>
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <img src={LOGO} alt="BID" className="h-10" />
          <span className="text-white text-sm font-bold">Solicitud de aprobación</span>
        </div>
      </header>

      <main className="pt-16 pb-8 max-w-3xl mx-auto px-4">
        {/* Status banner */}
        <div className="mt-4 rounded-xl p-4 flex items-center gap-3"
          style={{
            background: isPendiente ? "#FFF6D6" : isAutorizada ? "#E4F5EE" : isRechazada ? "#F9E4E1" : "#EEF2F4",
            border: `1px solid ${isPendiente ? "#FFCC16" : isAutorizada ? "#1F9D6B" : isRechazada ? "#C0392B" : "#C9D3D8"}`,
          }}>
          {isAutorizada && <CheckCircle2 className="w-6 h-6 text-green-600" />}
          {isRechazada && <XCircle className="w-6 h-6 text-red-500" />}
          {isPendiente && <ShieldCheck className="w-6 h-6" style={{ color: "#C98A00" }} />}
          <div>
            <p className="font-bold text-sm" style={{ color: BID_NAVY }}>
              {isPendiente && "Tu autorización es requerida"}
              {isAutorizada && "Trabajo extra autorizado"}
              {isRechazada && "Trabajo extra rechazado"}
              {isVencida && "Solicitud vencida"}
            </p>
            <p className="text-xs text-gray-500">
              {isPendiente && `Responde antes del ${formatDateMX(data.fecha_limite)}`}
              {isAutorizada && `Autorizado por ${data.authorized_by || "el cliente"}`}
              {isRechazada && (data.rejected_reason ? `Motivo: ${data.rejected_reason}` : "Sin motivo especificado")}
              {isVencida && `Venció el ${formatDateMX(data.fecha_limite)}`}
            </p>
          </div>
        </div>

        {/* Document preview */}
        <div className="mt-4 bg-white rounded-xl shadow-sm overflow-hidden">
          <iframe srcDoc={data.html} className="w-full" style={{ minHeight: "60vh", border: "none" }} />
        </div>

        {/* Actions */}
        {isPendiente && !result && (
          <div className="mt-4 space-y-3">
            {!mode && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setMode("authorize")}
                  className="py-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                  style={{ background: "#1F9D6B", color: "#fff", minHeight: 56 }}
                >
                  <CheckCircle2 className="w-5 h-5" /> Autorizo
                </button>
                <button
                  onClick={() => setMode("reject")}
                  className="py-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                  style={{ background: "#C0392B", color: "#fff", minHeight: 56 }}
                >
                  <XCircle className="w-5 h-5" /> No autorizo
                </button>
              </div>
            )}

            {mode === "authorize" && (
              <div className="bg-white rounded-xl p-4 space-y-4">
                <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: BID_NAVY }}>
                  <ShieldCheck className="w-4 h-4" style={{ color: BID_GOLD }} /> Autorizar con firma
                </h3>
                <div>
                  <label className="text-xs font-bold mb-1 block" style={{ color: BID_NAVY }}>Nombre completo</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full px-3 py-3 rounded-xl border border-gray-200 text-sm"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: BID_NAVY }}>Firma</p>
                  <div style={{ minHeight: 280 }}><SignaturePad onConfirm={setSignature} hideConfirm /></div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setMode(null)} className="flex-1 py-3 rounded-xl text-sm font-bold border border-gray-200">Volver</button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
                    style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52 }}
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {submitting ? "Procesando…" : "Firmar y autorizar"}
                  </button>
                </div>
              </div>
            )}

            {mode === "reject" && (
              <div className="bg-white rounded-xl p-4 space-y-4">
                <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: BID_NAVY }}>
                  <XCircle className="w-4 h-4 text-red-500" /> Rechazar solicitud
                </h3>
                <div>
                  <label className="text-xs font-bold mb-1 block" style={{ color: BID_NAVY }}>Motivo (opcional)</label>
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="¿Por qué no autorizas este trabajo extra?"
                    rows={3}
                    className="w-full px-3 py-3 rounded-xl border border-gray-200 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setMode(null)} className="flex-1 py-3 rounded-xl text-sm font-bold border border-gray-200">Volver</button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 text-white"
                    style={{ background: "#C0392B", minHeight: 52 }}
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
                    {submitting ? "Procesando…" : "Confirmar rechazo"}
                  </button>
                </div>
              </div>
            )}

            {error && <p className="text-xs text-red-500 text-center">{error}</p>}
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="mt-4 bg-white rounded-xl p-6 text-center">
            {result.mode === "authorize" ? (
              <>
                <CheckCircle2 className="w-14 h-14 mx-auto text-green-600" />
                <h3 className="font-extrabold mt-3" style={{ color: BID_NAVY }}>¡Gracias! Autorizaste el trabajo extra {result.folio}</h3>
                <p className="text-sm text-gray-500 mt-1">Las etapas y materiales se sumaron a tu proyecto. Tu asesor de BID te contactará.</p>
              </>
            ) : (
              <>
                <XCircle className="w-14 h-14 mx-auto text-red-400" />
                <h3 className="font-extrabold mt-3" style={{ color: BID_NAVY }}>Rechazo registrado</h3>
                <p className="text-sm text-gray-500 mt-1">Se notificó a BID. No se realizaron cambios en tu proyecto.</p>
              </>
            )}
            <div className="flex gap-2 mt-4">
              <button onClick={handleDownload} className="flex-1 py-3 rounded-xl text-sm font-bold border border-gray-200 flex items-center justify-center gap-2">
                <Download className="w-4 h-4" /> Descargar
              </button>
              <button onClick={handleWhatsApp} className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-green-600 flex items-center justify-center gap-2">
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </button>
            </div>
          </div>
        )}

        {/* Download (always available) */}
        {!result && (
          <div className="mt-3">
            <button onClick={handleDownload} className="w-full py-3 rounded-xl text-sm font-bold border border-gray-200 flex items-center justify-center gap-2">
              <Download className="w-4 h-4" /> Descargar documento
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
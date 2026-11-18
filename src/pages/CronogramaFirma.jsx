import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import SignaturePad from "@/components/workproof/SignaturePad";
import { Download, MessageCircle, Loader2, AlertCircle, CheckCircle2, ShieldCheck, Calendar, PenLine } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_PHONE = "524461067045";
const LOGO = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/a464fda30_LOGOAZUL.png";

function formatDateMX(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${parseInt(d)} de ${months[parseInt(m) - 1]} de ${y}`;
}

// Página PÚBLICA: el cliente ve su cronograma y lo firma de conformidad.
// Acceso por token (link de correo/WhatsApp). No requiere login.
// Solo se puede firmar si el responsable de obra ya lo firmó (estado "firmado_bid").
// Al firmar, pasa a "vigente" con ambas firmas visibles.
export default function CronogramaFirma() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [signature, setSignature] = useState(null);
  const [name, setName] = useState("");
  const [showSign, setShowSign] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    (async () => {
      if (!token) { setError("Enlace inválido."); setLoading(false); return; }
      try {
        const res = await base44.functions.invoke("getCronogramaPublic", { token });
        const d = res?.data ?? res;
        if (!d || d.error) { setError(d?.error || "Cronograma no encontrado."); setLoading(false); return; }
        setData(d);
        setName(d.client_name || "");
      } catch (e) {
        setError(e?.message || "Error al cargar el cronograma.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSubmit() {
    if (!signature) { setError("Captura tu firma primero."); return; }
    if (!name.trim()) { setError("Escribe tu nombre completo."); return; }
    setSubmitting(true);
    setError(null);
    try {
      const blob = await (await fetch(signature)).blob();
      const file = new File([blob], `firma-cronograma-${data.folio}.png`, { type: "image/png" });
      const up = await base44.integrations.Core.UploadFile({ file });
      if (!up?.file_url) throw new Error("No se pudo guardar la firma.");
      const r = await base44.functions.invoke("firmarCronogramaCliente", {
        token: new URLSearchParams(window.location.search).get("token"),
        signature_url: up.file_url,
        signed_by: name.trim(),
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setResult({ status: d.cronograma_status, folio: d.folio });
    } catch (e) {
      setError(e?.message || "Error al procesar tu firma.");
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
    const msg = encodeURIComponent(`Hola BID, firmé mi cronograma ${data?.folio || ""}.`);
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
            href={`https://wa.me/${BID_PHONE}?text=${encodeURIComponent("Hola BID 👋, tuve un problema abriendo el enlace de mi cronograma. ¿Me pueden apoyar?")}`}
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

  const isBorrador = data?.cronograma_status === "borrador";
  const isFirmadoBid = data?.cronograma_status === "firmado_bid";
  const isVigente = data?.cronograma_status === "vigente";
  const isReemplazado = data?.cronograma_status === "reemplazado";

  const statusInfo = {
    borrador: { bg: "#FFF6D6", border: "#FFCC16", icon: ShieldCheck, iconColor: "#C98A00", label: "En preparación", desc: "Tu responsable de obra está ajustando el cronograma. Te avisaremos cuando esté listo para tu firma." },
    firmado_bid: { bg: "#E3F0F7", border: "#0EA5E9", icon: Calendar, iconColor: "#0284C7", label: "Listo para tu firma", desc: data?.client_sign_due_date ? `Firma antes del ${formatDateMX(data.client_sign_due_date)}` : "Firma de conformidad" },
    vigente: { bg: "#E4F5EE", border: "#1F9D6B", icon: CheckCircle2, iconColor: "#1F9D6B", label: "Cronograma vigente", desc: `Firmado por ${data?.client_signed_by || "el cliente"}` },
    reemplazado: { bg: "#EEF2F4", border: "#C9D3D8", icon: AlertCircle, iconColor: "#6A7B83", label: "Cronograma reemplazado", desc: "Este cronograma fue reemplazado por una versión más reciente." },
  };
  const si = statusInfo[data?.cronograma_status] || statusInfo.borrador;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="fixed top-0 left-0 right-0 z-50" style={{ background: BID_NAVY }}>
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <img src={LOGO} alt="BID" className="h-10" />
          <span className="text-white text-sm font-bold flex items-center gap-1.5">
            <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} /> Cronograma
          </span>
        </div>
      </header>

      <main className="pt-16 pb-8 max-w-3xl mx-auto px-4">
        {/* Status banner */}
        <div className="mt-4 rounded-xl p-4 flex items-center gap-3" style={{ background: si.bg, border: `1px solid ${si.border}` }}>
          <si.icon className="w-6 h-6" style={{ color: si.iconColor }} />
          <div>
            <p className="font-bold text-sm" style={{ color: BID_NAVY }}>{si.label}</p>
            <p className="text-xs text-gray-500">{si.desc}</p>
          </div>
          {data?.cronograma_version > 1 && (
            <span className="ml-auto px-2 py-1 rounded text-[10px] font-bold" style={{ background: "#FFF6D6", color: "#946800" }}>v{data.cronograma_version}</span>
          )}
        </div>

        {/* Document preview */}
        <div className="mt-4 bg-white rounded-xl shadow-sm overflow-hidden">
          <iframe srcDoc={data.html} className="w-full" style={{ minHeight: "60vh", border: "none" }} />
        </div>

        {/* Sign action */}
        {isFirmadoBid && !result && (
          <div className="mt-4 space-y-3">
            {!showSign ? (
              <button
                onClick={() => setShowSign(true)}
                className="w-full py-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2"
                style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 56 }}
              >
                <PenLine className="w-5 h-5" /> Firmar cronograma
              </button>
            ) : (
              <div className="bg-white rounded-xl p-4 space-y-4">
                <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: BID_NAVY }}>
                  <ShieldCheck className="w-4 h-4" style={{ color: BID_GOLD }} /> Firmar de conformidad
                </h3>
                <div>
                  <label className="text-xs font-bold mb-1 block" style={{ color: BID_NAVY }}>Nombre completo</label>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Tu nombre"
                    className="w-full px-3 py-3 rounded-xl border border-gray-200 text-sm"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold mb-1.5" style={{ color: BID_NAVY }}>Firma</p>
                  <div style={{ minHeight: 280 }}><SignaturePad onConfirm={setSignature} hideConfirm /></div>
                </div>
                {error && <p className="text-xs text-red-500 text-center">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={() => { setShowSign(false); setSignature(null); setError(null); }} className="flex-1 py-3 rounded-xl text-sm font-bold border border-gray-200">Volver</button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
                    style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52 }}
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    {submitting ? "Procesando…" : "Firmar"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="mt-4 bg-white rounded-xl p-6 text-center">
            <CheckCircle2 className="w-14 h-14 mx-auto text-green-600" />
            <h3 className="font-extrabold mt-3" style={{ color: BID_NAVY }}>¡Gracias! Firmaste tu cronograma {result.folio}</h3>
            <p className="text-sm text-gray-500 mt-1">Tu cronograma quedó vigente con ambas firmas. Las fechas se aplicaron a tu proyecto.</p>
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

        {/* Borrador notice */}
        {isBorrador && (
          <div className="mt-4 bg-blue-50 rounded-xl p-4 text-center">
            <p className="text-sm text-gray-600">Tu responsable de obra está preparando el cronograma. Te notificaremos por correo cuando esté listo para tu firma.</p>
          </div>
        )}
      </main>
    </div>
  );
}
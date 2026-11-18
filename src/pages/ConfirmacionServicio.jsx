import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Download, MessageCircle } from "lucide-react";
import { abrirWhatsApp, appUrl } from "@/lib/compartirWhatsApp";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Visor público de la Confirmación de Servicio por token.
// El cliente accede vía link (correo/WhatsApp). Puede ver, descargar PDF y compartir.
export default function ConfirmacionServicio() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!token) { setErr("Enlace inválido"); setLoading(false); return; }
    base44.functions.invoke("getConfirmacionPublic", { token })
      .then((r) => {
        const d = r?.data ?? r;
        if (d?.error) { setErr(d.error); setDoc(null); }
        else setDoc(d);
      })
      .catch((e) => setErr(e?.message || "Error"))
      .finally(() => setLoading(false));
  }, [token]);

  function descargar() {
    if (!doc?.html) return;
    const fname = (doc.file_name || "confirmacion").replace(/\.pdf$/i, "");
    const w = window.open("", "_blank");
    if (!w) { alert("Permite pop-ups para descargar"); return; }
    w.document.open();
    w.document.write(doc.html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},400)}<\/script>`);
    w.document.close();
  }

  function whatsapp() {
    if (!doc?.token) return;
    const link = appUrl(`/confirmacion-servicio?token=${doc.token}`);
    const msg = `Hola 👋, aquí está la confirmación de tu servicio ${doc.folio || ""} de BID. ${link}`;
    abrirWhatsApp("", msg);
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} /></div>;
  if (err) return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "#EAF1F6" }}>
      <div className="max-w-sm w-full bg-white rounded-2xl p-6 text-center">
        <p className="font-bold text-gray-800 mb-1">{err}</p>
        <p className="text-xs text-gray-500 mb-4">Solicita a tu asesor de BID un nuevo enlace.</p>
        <a
          href={`https://wa.me/524461067045?text=${encodeURIComponent("Hola BID 👋, tuve un problema abriendo el enlace de mi confirmación de servicio. ¿Me pueden apoyar?")}`}
          target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold"
          style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 48 }}
        >
          <MessageCircle className="w-4 h-4" /> Contactar a BID por WhatsApp
        </a>
      </div>
    </div>
  );
  if (!doc) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Barra de acciones */}
      <div className="sticky top-0 z-10 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: BID_NAVY }}>Confirmación de servicio</p>
          <p className="text-sm font-bold truncate" style={{ color: BID_NAVY }}>{doc.folio}</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={descargar}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: BID_NAVY }}>
            <Download className="w-4 h-4" /> PDF
          </button>
          <button onClick={whatsapp}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold text-white bg-green-600">
            <MessageCircle className="w-4 h-4" /> WhatsApp
          </button>
        </div>
      </div>

      {/* Documento */}
      <div className="max-w-3xl mx-auto px-3 py-4">
        <iframe srcDoc={doc.html} className="w-full bg-white rounded-xl shadow-sm" style={{ minHeight: "70vh", border: "none" }} />
      </div>
    </div>
  );
}
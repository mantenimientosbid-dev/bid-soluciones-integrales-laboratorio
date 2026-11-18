import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, MessageCircle } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

export default function Ficha() {
  const [loading, setLoading] = useState(true);
  const [html, setHtml] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get("token");
    if (!token) {
      setError("Token no proporcionado");
      setLoading(false);
      return;
    }
    base44.functions.invoke("getFichaPublic", { token })
      .then(res => {
        setHtml(res.data?.html || res.html);
        setLoading(false);
      })
      .catch(e => {
        setError(e?.message || "No se pudo cargar la ficha");
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-100">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "#EAF1F6" }}>
        <div className="max-w-sm w-full bg-white rounded-2xl p-6 text-center">
          <p className="font-bold text-gray-800 mb-1">{error}</p>
          <p className="text-xs text-gray-500 mb-4">Solicita a tu asesor de BID un nuevo enlace.</p>
          <a
            href={`https://wa.me/524461067045?text=${encodeURIComponent("Hola BID 👋, tuve un problema abriendo el enlace de la ficha informativa. ¿Me pueden apoyar?")}`}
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

  return (
    <iframe
      srcDoc={html}
      title="Ficha informativa BID"
      className="w-full"
      style={{ border: "none", minHeight: "100vh", background: "white" }}
    />
  );
}
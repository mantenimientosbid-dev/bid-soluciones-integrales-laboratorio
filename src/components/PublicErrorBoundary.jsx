import React from "react";

// Error boundary para páginas públicas: si algo truena, se ve un mensaje claro
// con opción de contactar a BID por WhatsApp, nunca una pantalla en blanco.
const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_PHONE = "524461067045";

export default class PublicErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Error desconocido" };
  }

  componentDidCatch(error, info) {
    console.error("PublicErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "#EAF1F6" }}>
          <div className="max-w-sm w-full bg-white rounded-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-3" style={{ background: "#FEF2F2" }}>
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="font-bold text-gray-800 mb-1">Algo salió mal</p>
            <p className="text-xs text-gray-500 mb-4">No pudimos cargar esta página. Intenta de nuevo o contáctanos.</p>
            <a
              href={`https://wa.me/${BID_PHONE}?text=${encodeURIComponent("Hola BID 👋, tuve un problema abriendo un enlace de ustedes.")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl text-sm font-bold mb-2"
              style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 48 }}
            >
              Contactar a BID por WhatsApp
            </a>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2 rounded-xl text-sm font-semibold text-gray-500"
            >
              Reintentar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
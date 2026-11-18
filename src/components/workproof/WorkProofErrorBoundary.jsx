import React from "react";

export default class WorkProofErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("WorkProof Error Boundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8] p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full text-center">
            <p className="text-4xl mb-3">⚠️</p>
            <p className="font-bold text-[#013144] mb-2">Ocurrió un error en la pantalla</p>
            <p className="text-xs text-[#6C7576] mb-4 break-words">
              {this.state.error?.message || "Error desconocido"}
            </p>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="px-4 py-3 rounded-xl font-bold text-sm bg-[#013144] text-white mb-2 w-full"
            >
              Reintentar
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-3 rounded-xl font-bold text-sm bg-[#FFCC16] text-[#013144] w-full"
            >
              Recargar página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
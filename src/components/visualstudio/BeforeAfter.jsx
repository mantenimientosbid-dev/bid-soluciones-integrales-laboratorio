import React, { useState } from "react";
import { Download, Share2, Columns2, SlidersHorizontal } from "lucide-react";

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

// Comparador antes / después con deslizador horizontal (táctil y escritorio),
// vista lado a lado y descarga de la composición.
export default function BeforeAfter({ beforeUrl, afterUrl, beforeLabel = "Original", afterLabel = "Propuesta", initialMode = "slider" }) {
  const [pos, setPos] = useState(50);
  const [mode, setMode] = useState(initialMode);
  const [busy, setBusy] = useState(false);

  const compose = async () => {
    const [a, b] = await Promise.all([loadImage(beforeUrl), loadImage(afterUrl)]);
    const targetW = 900;
    const scale = targetW / Math.max(a.width, b.width);
    const w = Math.round(Math.max(a.width, b.width) * scale);
    const h = Math.round(Math.max(a.height, b.height) * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w * 2 + 24;
    canvas.height = h + 56;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0A1628";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(a, 0, 56, w, h);
    ctx.drawImage(b, w + 24, 56, w, h);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 22px Montserrat, Arial, sans-serif";
    ctx.fillText(beforeLabel, 12, 34);
    ctx.fillText(afterLabel, w + 36, 34);
    return canvas;
  };

  const handleDownload = async () => {
    setBusy(true);
    try {
      const canvas = await compose();
      const url = canvas.toDataURL("image/jpeg", 0.9);
      const link = document.createElement("a");
      link.href = url;
      link.download = "comparacion-bid-visual.jpg";
      link.click();
    } catch (e) {
      window.open(afterUrl, "_blank");
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    setBusy(true);
    try {
      if (navigator.share) {
        await navigator.share({ title: "Comparación BID Visual Studio AI", url: afterUrl });
      } else {
        await navigator.clipboard.writeText(afterUrl);
      }
    } catch (e) {
      // el usuario canceló o el navegador no lo permite
    } finally {
      setBusy(false);
    }
  };

  if (!beforeUrl || !afterUrl) {
    return <p className="text-sm text-gray-500 p-4">Faltan imágenes para comparar.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setMode("slider")}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold border ${mode === "slider" ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" /> Deslizador
        </button>
        <button
          type="button"
          onClick={() => setMode("side")}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold border ${mode === "side" ? "bg-[#013144] text-white border-[#013144]" : "bg-white text-gray-600 border-gray-200"}`}
        >
          <Columns2 className="w-3.5 h-3.5" /> Lado a lado
        </button>
      </div>

      {mode === "slider" ? (
        <div className="relative rounded-2xl overflow-hidden bg-black select-none" style={{ touchAction: "pan-y" }}>
          <img src={afterUrl} alt={afterLabel} className="block w-full h-auto" draggable={false} />
          <div className="absolute inset-0 overflow-hidden" style={{ width: `${pos}%` }}>
            <img
              src={beforeUrl}
              alt={beforeLabel}
              className="block h-full object-contain max-w-none"
              style={{ width: `${10000 / Math.max(pos, 1)}%` }}
              draggable={false}
            />
          </div>
          <div className="absolute top-0 bottom-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }}>
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-9 h-9 rounded-full bg-white shadow flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4 text-[#013144]" />
            </div>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={pos}
            onChange={(e) => setPos(Number(e.target.value))}
            aria-label="Comparar antes y después"
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
          />
          <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-bold">{beforeLabel}</span>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/60 text-white text-[10px] font-bold">{afterLabel}</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <img src={beforeUrl} alt={beforeLabel} className="w-full rounded-xl object-contain" />
            <p className="text-[10px] font-bold text-gray-500 mt-1 text-center">{beforeLabel}</p>
          </div>
          <div>
            <img src={afterUrl} alt={afterLabel} className="w-full rounded-xl object-contain" />
            <p className="text-[10px] font-bold text-gray-500 mt-1 text-center">{afterLabel}</p>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleDownload}
          disabled={busy}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-gray-200 text-xs font-bold text-[#013144] disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" /> Descargar comparación
        </button>
        <button
          type="button"
          onClick={handleShare}
          disabled={busy}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-gray-200 text-xs font-bold text-[#013144] disabled:opacity-50"
        >
          <Share2 className="w-3.5 h-3.5" /> Compartir
        </button>
      </div>
    </div>
  );
}

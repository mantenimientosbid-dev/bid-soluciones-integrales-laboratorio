import React, { useRef, useState, useEffect } from "react";
import { Eraser, Check } from "lucide-react";

export default function SignaturePad({ onConfirm, title = "Firma del cliente", hideConfirm = false }) {
  const canvasRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [hasSig, setHasSig] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#013144";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Set actual pixel size
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    ctx.scale(ratio, ratio);
    ctx.strokeStyle = "#013144";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const getPos = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const start = (e) => {
    e.preventDefault();
    setDrawing(true);
    const ctx = canvasRef.current.getContext("2d");
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext("2d");
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setHasSig(true);
  };

  const end = () => {
    if (drawing) setDrawing(false);
    // Modo sin "Confirmar": la firma se captura al terminar de dibujar.
    if (hideConfirm && canvasRef.current && hasSig) {
      onConfirm(canvasRef.current.toDataURL("image/png"));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSig(false);
    if (hideConfirm) onConfirm(null);
  };

  const confirm = () => {
    if (!hasSig) return;
    onConfirm(canvasRef.current.toDataURL("image/png"));
  };

  return (
    <div className="flex flex-col h-full">
      <p className="text-center text-[#013144] font-bold text-lg mb-3">{title}</p>
      <div
        className="flex-1 bg-white rounded-2xl border-2 border-[#FFCC16] flex items-center justify-center relative overflow-hidden"
        style={{ minHeight: 240 }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full touch-none"
          style={{ width: "100%", height: "100%", minHeight: 240 }}
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={end}
          onPointerLeave={end}
          onPointerCancel={end}
        />
        {!hasSig && (
          <p className="absolute inset-0 flex items-center justify-center text-[#ADB5BD] text-sm pointer-events-none">
            Firma aquí con el dedo
          </p>
        )}
      </div>
      <div className="flex gap-3 mt-4">
        <button
          onClick={clear}
          className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-[#013144] text-[#013144] font-bold"
          style={{ minHeight: 56 }}
        >
          <Eraser className="w-5 h-5" /> Limpiar
        </button>
        {!hideConfirm && (
          <button
            onClick={confirm}
            disabled={!hasSig}
            className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl font-bold disabled:opacity-40"
            style={{ minHeight: 56, backgroundColor: "#013144", color: "#FFCC16" }}
          >
            <Check className="w-5 h-5" /> Confirmar
          </button>
        )}
      </div>
    </div>
  );
}
import React from "react";
import { Clock, Wallet, ClipboardList, PartyPopper, ArrowRight, CheckCircle2 } from "lucide-react";
import { formatDuration } from "@/lib/biderEarnings";

const fmt = (n) => `$${Number(n || 0).toLocaleString("es-MX")}`;

export default function DaySummary({ justCompleted, earnedToday, remaining, onNext, allDone }) {
  const hasJustCompleted = !!justCompleted;
  const showEmpty = !hasJustCompleted && earnedToday === 0 && remaining === 0;

  if (showEmpty && !allDone) return null;

  return (
    <div className="rounded-2xl p-4" style={{ background: "linear-gradient(135deg,#013144,#0e4d63)", color: "#fff" }}>
      {/* Trabajo recién completado */}
      {hasJustCompleted && (
        <div className="mb-3 pb-3 border-b border-white/15">
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "#FFCC16" }} />
            <p className="text-xs font-bold uppercase" style={{ color: "#FFCC16" }}>Acabas de completar</p>
          </div>
          {justCompleted.name && (
            <p className="font-bold text-sm truncate">{justCompleted.name}</p>
          )}
          <div className="flex items-center gap-1.5 mt-1.5 text-sm">
            <Clock className="w-4 h-4 shrink-0" style={{ color: "#FFCC16" }} />
            <span className="text-white/90">
              Te tomó: <b style={{ color: "#fff" }}>{justCompleted.durationLabel || "—"}</b>
            </span>
          </div>
        </div>
      )}

      {/* Ganado hoy */}
      <div className="flex items-center gap-2 mb-2">
        <Wallet className="w-4 h-4 shrink-0" style={{ color: "#FFCC16" }} />
        <span className="text-sm text-white/90">Ganado hoy</span>
        <span className="ml-auto text-xl font-extrabold" style={{ color: "#FFCC16" }}>{fmt(earnedToday)}</span>
      </div>

      {/* Restantes / mensaje motivador */}
      {remaining > 0 ? (
        <div className="flex items-center gap-2 mt-1">
          <ClipboardList className="w-4 h-4 shrink-0" style={{ color: "#FFCC16" }} />
          <span className="text-sm text-white/90">
            Te quedan <b style={{ color: "#fff" }}>{remaining}</b> trabajo{remaining > 1 ? "s" : ""} hoy
          </span>
          {onNext && (
            <button onClick={onNext}
              className="ml-auto flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold text-sm active:scale-95 transition-transform"
              style={{ minHeight: 40, backgroundColor: "#FFCC16", color: "#013144" }}>
              Siguiente <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-1">
          <PartyPopper className="w-4 h-4 shrink-0" style={{ color: "#FFCC16" }} />
          <span className="text-sm font-bold" style={{ color: "#FFCC16" }}>¡Terminaste tus trabajos de hoy! 🎉</span>
        </div>
      )}
    </div>
  );
}
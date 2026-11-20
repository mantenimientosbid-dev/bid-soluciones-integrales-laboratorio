import React, { useEffect, useState } from "react";
import { Loader2, ImageOff } from "lucide-react";
import { measureGeneration, verdictFor } from "@/lib/maskDiagnostico";

const TONES = {
  red: { bg: "#FEF2F2", border: "#FECACA", text: "#991B1B" },
  amber: { bg: "#FFFBEB", border: "#FDE68A", text: "#92400E" },
  blue: { bg: "#EFF6FF", border: "#BFDBFE", text: "#1E3A8A" },
  gray: { bg: "#F8FAFC", border: "#E2E8F0", text: "#475569" },
};

function Panel({ title, url, note }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
      <div className="px-2.5 py-1.5 border-b border-gray-100">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">{title}</p>
      </div>
      {url ? (
        <img src={url} alt={title} className="w-full aspect-[4/3] object-contain bg-[#0F172A]" />
      ) : (
        <div className="w-full aspect-[4/3] flex flex-col items-center justify-center gap-1 text-gray-400 bg-[#F8FAFC]">
          <ImageOff className="w-5 h-5" />
          <span className="text-[10px]">Sin archivo</span>
        </div>
      )}
      {note && <p className="px-2.5 py-1.5 text-[10px] text-gray-500">{note}</p>}
    </div>
  );
}

function Metric({ label, value, hint }) {
  return (
    <div className="rounded-lg px-2.5 py-2" style={{ backgroundColor: "#F8FAFC" }}>
      <p className="text-[10px] text-gray-400">{label}</p>
      <p className="text-sm font-extrabold" style={{ color: "#013144" }}>{value}</p>
      {hint && <p className="text-[9px] text-gray-400 leading-tight">{hint}</p>}
    </div>
  );
}

export default function DiagnosticoComparador({ urls }) {
  const [metrics, setMetrics] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setMetrics(null);
    measureGeneration(urls).then((m) => { if (!cancelled) setMetrics(m); });
    return () => { cancelled = true; };
  }, [urls.sourceUrl, urls.renderUrl, urls.maskUrl]);

  const verdict = verdictFor(metrics);
  const tone = TONES[verdict.tone] || TONES.gray;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <Panel title="Fotografía original" url={urls.sourceUrl} />
        <Panel title="Máscara enviada" url={urls.maskUrl} note="Blanco = zona a reconstruir" />
        <Panel title="Resultado" url={urls.renderUrl} />
      </div>

      {!metrics ? (
        <div className="flex items-center gap-2 text-xs text-gray-400 py-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Midiendo máscara y diferencia de píxeles…
        </div>
      ) : (
        <>
          <div
            className="rounded-xl border px-3 py-2"
            style={{ backgroundColor: tone.bg, borderColor: tone.border, color: tone.text }}
          >
            <p className="text-xs font-extrabold">{verdict.title}</p>
            <p className="text-[11px] leading-snug">{verdict.detail}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Metric label="Máscara blanca" value={metrics.mask_pct === null ? "—" : `${metrics.mask_pct}%`} />
            <Metric label="Píxeles cambiados" value={metrics.changed_pct === null ? "—" : `${metrics.changed_pct}%`} />
            <Metric label="Cambio medio" value={metrics.mean_diff === null ? "—" : `${metrics.mean_diff}/255`} />
            <Metric
              label="Cambio dentro de la máscara"
              value={metrics.overlap_pct === null ? "—" : `${metrics.overlap_pct}%`}
              hint="100% = todo el cambio ocurrió donde se marcó"
            />
          </div>

          <p className="text-[10px] text-gray-400">
            Medidas tomadas en el navegador sobre los archivos privados, sin enviar nada al proveedor.
            Dimensiones: foto {metrics.dims?.source || "—"} · máscara {metrics.dims?.mask || "—"} · resultado {metrics.dims?.render || "—"}.
          </p>
        </>
      )}
    </div>
  );
}
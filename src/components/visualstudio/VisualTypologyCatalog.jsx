import React, { useId, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { getObjectGuide } from "@/lib/visualObjectGuides";
import { buildVisualCatalog } from "@/lib/visualTypologyCatalog";

const FACE_COLORS = {
  front: "#D3E7E8",
  side: "#9CBFBE",
  top: "#F1F7F4",
  opening: "#BDCFC4",
};

function TypologyThumbnail({ guide }) {
  const scale = Math.min(116 / guide.width, 65 / guide.height);
  const width = guide.width * scale;
  const height = guide.height * scale;
  const coordinates = (points) => points.map(([x, y]) => `${x * width},${y * height}`).join(" ");

  return (
    <svg viewBox="0 0 160 92" aria-hidden="true" className="h-full w-full" fill="none">
      <path d="M0 79H160M0 84H160M0 89H160M32 79L23 92M68 79L66 92M103 79L108 92M140 79L151 92" stroke="#D7E6E5" />
      <g transform={`translate(${(160 - width) / 2} ${(92 - height) / 2})`} stroke="#28565E" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round">
        {guide.faces.map(({ tone, points }, index) => (
          <polygon key={index} points={coordinates(points)} fill={FACE_COLORS[tone]} />
        ))}
        {guide.lines.map((points, index) => <polyline key={index} points={coordinates(points)} />)}
      </g>
    </svg>
  );
}

export default function VisualTypologyCatalog({ rows, isLoading, isError, retry, selectedKey, onPlace }) {
  const groups = useMemo(() => buildVisualCatalog(rows), [rows]);
  const [category, setCategory] = useState(null);
  const optionsId = useId();
  const selectedGroup = groups.find(({ items }) => items.some(({ key }) => key === selectedKey));
  const firstAvailable = groups.find(({ items }) => items.length);
  const current = groups.find(({ key }) => key === category) || selectedGroup || firstAvailable || groups[0];

  if (isLoading) {
    return <p role="status" className="flex items-center gap-2 py-2 text-xs text-gray-600"><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Cargando biblioteca…</p>;
  }

  if (isError && !firstAvailable) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
        <p role="status">No se pudo cargar la biblioteca.</p>
        <button type="button" onClick={() => retry()} className="min-h-10 px-2 font-bold underline">Reintentar</button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Categorías de la biblioteca" className="flex flex-wrap gap-1.5">
        {groups.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={current.key === key}
            aria-controls={optionsId}
            onClick={() => setCategory(key)}
            className={`min-h-11 rounded-lg border px-2.5 py-1.5 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126C79] ${
              current.key === key ? "border-[#013144] bg-[#013144] text-white" : "border-[#B6D0D6] bg-white text-[#214854] hover:bg-[#E8F2F4]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div id={optionsId} role="group" aria-label={current.label}>
        {current.items.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
            {current.items.map(({ key, label }) => {
              const guide = getObjectGuide(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={`Colocar ${label} sobre la foto${guide.id === "personalizado" ? ", guía genérica" : ""}`}
                  onClick={() => onPlace(key)}
                  className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-white text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#126C79] ${
                    selectedKey === key ? "border-[#126C79] ring-1 ring-[#126C79]" : "border-[#BDCFD4] hover:border-[#126C79]"
                  }`}
                >
                  <span className="block h-24 w-full bg-[#EFF6F5] group-hover:bg-[#E4F0EF]">
                    <TypologyThumbnail guide={guide} />
                  </span>
                  <span className="flex min-h-12 w-full flex-1 items-center justify-between gap-1.5 p-2.5 text-xs font-bold text-[#013144]">
                    <span className="min-w-0 break-words">
                      {label}
                      {guide.id === "personalizado" && <span className="mt-0.5 block text-[11px] font-normal text-gray-600">Guía genérica</span>}
                    </span>
                    <Plus aria-hidden="true" className="h-4 w-4 shrink-0 text-[#126C79]" />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p role="status" className="rounded-lg bg-[#EFF6F5] px-3 py-2 text-xs text-gray-700">
            {firstAvailable ? "No hay tipologías activas en esta categoría." : "La biblioteca no tiene tipologías activas."}
          </p>
        )}
      </div>
    </div>
  );
}

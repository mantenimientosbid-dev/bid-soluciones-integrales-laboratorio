import React from "react";
import { objectGuideGeometry } from "@/lib/visualObjectPlacement";

const GUIDE_FILL = { top: "#e1f3f5", side: "#75949f", front: "#b4c9cc", opening: "#123d4a", reveal: "#537981" };
const BAR_DIMENSIONS = [["width_m", "Largo"], ["depth_m", "Fondo"], ["height_m", "Alto"]];
const METERS = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const svgPoints = (points) => points.map(({ x, y }) => `${x},${y}`).join(" ");

export default function ProposalScopeReview({ url, regions, getRegionStorage = undefined, details = undefined }) {
  if (!url || !regions.length) return null;
  const targets = regions.filter((region) => region.type !== "conservar");
  return (
    <figure className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <img src={url} alt="Fotografía original con las zonas seleccionadas" className="block h-auto w-full" />
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          {regions.map((region, index) => {
            const points = region.points || [];
            const [a, b] = points;
            if (!a) return null;
            const color = region.type === "conservar" ? "#16a34a" : "#075985";
            const style = { fill: color, fillOpacity: .28, stroke: color, strokeWidth: 2, vectorEffect: "non-scaling-stroke" };
            const path = svgPoints(points);
            const guide = objectGuideGeometry(region, getRegionStorage?.(region));
            return <g key={region.localKey || region.id || index}>
              {region.shape === "rect" && b
                ? <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(a.x - b.x)} height={Math.abs(a.y - b.y)} {...style} />
                : region.shape === "polygon" ? <polygon points={path} {...style} />
                  : <polyline points={path} {...style} strokeWidth={8} fill="none" strokeLinecap="round" />}
              {guide?.faces.map((face, faceIndex) => <polygon key={faceIndex} points={svgPoints(face.points)}
                fill={GUIDE_FILL[face.tone] || GUIDE_FILL.front} fillOpacity=".78" stroke="#013144"
                strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
              {guide?.lines.map((line, lineIndex) => <polyline key={lineIndex} points={svgPoints(line)}
                fill="none" stroke="#013144" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />)}
              {region.type !== "conservar" && <text
                x={Math.min(...points.map(({ x }) => x)) + .016}
                y={Math.min(.97, Math.min(...points.map(({ y }) => y)) + .065)}
                fontSize=".058" fontWeight="bold" fill="#fff" stroke="#013144" strokeWidth=".003"
              >{targets.indexOf(region) + 1}</text>}
            </g>;
          })}
        </svg>
      </div>
      <figcaption className="text-sm text-slate-700">
        {targets.length === 1 ? "1 zona de intervención" : `${targets.length} zonas de intervención`}
        {targets.length !== regions.length && " · las zonas verdes se conservan"}
      </figcaption>
      {details && <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
        <div className="w-full"><dt className="inline font-semibold">Elemento</dt><dd className="ml-2 inline">{details.label}</dd></div>
        {details.storageLabel && <div className="w-full"><dt className="inline font-semibold">Almacenamiento</dt><dd className="ml-2 inline">{details.storageLabel}</dd></div>}
        {BAR_DIMENSIONS.map(([key, label]) => Number(details.measurements?.[key]) > 0 && (
          <div key={key}><dt className="inline font-semibold">{label}</dt>
            <dd className="ml-1 inline">{METERS.format(details.measurements[key])} m</dd></div>
        ))}
        {details.reachesCeiling && <div className="w-full"><dt className="inline font-semibold">Altura visual</dt><dd className="ml-2 inline">Encuentro conceptual con el plafón</dd></div>}
      </dl>}
    </figure>
  );
}

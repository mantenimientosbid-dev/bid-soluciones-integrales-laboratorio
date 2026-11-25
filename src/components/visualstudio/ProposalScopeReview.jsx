import React from "react";

export default function ProposalScopeReview({ url, regions }) {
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
            const path = points.map(({ x, y }) => `${x},${y}`).join(" ");
            return <g key={region.localKey || region.id || index}>
              {region.shape === "rect" && b
                ? <rect x={Math.min(a.x, b.x)} y={Math.min(a.y, b.y)} width={Math.abs(a.x - b.x)} height={Math.abs(a.y - b.y)} {...style} />
                : region.shape === "polygon" ? <polygon points={path} {...style} />
                  : <polyline points={path} {...style} strokeWidth={8} fill="none" strokeLinecap="round" />}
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
    </figure>
  );
}

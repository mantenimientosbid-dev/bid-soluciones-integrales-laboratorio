import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, GitCompare, Loader2, Ruler } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";
import { compareImages } from "@/lib/visualDiff";

// Diagnóstico de un RenderPlan: qué se esperaba, con qué geometría y qué se
// obtuvo. Nunca muestra tokens ni URLs firmadas permanentes: las imágenes se
// resuelven con el hook de archivos privados (URLs de corta vida en memoria).

function RegionOverlay({ imageUrl, intervention = [], protectedRegions = [] }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageUrl) return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const width = 640;
      const height = Math.max(1, Math.round((image.naturalHeight / (image.naturalWidth || 1)) * width));
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);

      const draw = (regions, stroke) => {
        (regions || []).forEach((region) => {
          const points = region.points || [];
          if (!points.length) return;
          ctx.beginPath();
          points.forEach((point, index) => {
            const x = Number(point.x) * width;
            const y = Number(point.y) * height;
            if (index === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.closePath();
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = `${stroke}22`;
          ctx.fill();
        });
      };

      draw(intervention, "#1D4ED8");
      draw(protectedRegions, "#047857");
    };
    image.src = imageUrl;
  }, [imageUrl, intervention, protectedRegions]);

  return <canvas ref={canvasRef} className="w-full rounded-xl border border-gray-200" />;
}

function ElementGroup({ title, items, tone }) {
  return (
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">{title}</p>
      {items?.length ? (
        <div className="flex flex-wrap gap-1 mt-1">
          {items.map((item) => (
            <span
              key={`${title}-${item.id || item.label}`}
              className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${tone}`}
            >
              {item.label || item.key || item.id}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-gray-500 mt-0.5">Ninguno.</p>
      )}
    </div>
  );
}

export default function RenderPlanDiagnostics({ plan, stage }) {
  const [diff, setDiff] = useState(null);
  const [diffError, setDiffError] = useState("");
  const [diffBusy, setDiffBusy] = useState(false);

  const refs = [
    plan?.source_image_id ? { kind: "source", id: plan.source_image_id } : null,
    plan?.stage_id ? { kind: "stage", id: plan.stage_id } : null,
  ].filter(Boolean);
  const { map } = useVisualFiles(refs);
  const sourceUrl = pickFile(map, "source", plan?.source_image_id, "");
  const stageUrl = pickFile(map, "stage", plan?.stage_id, stage?.image_url || "");

  const { data: quality } = useQuery({
    queryKey: ["render-plan-quality", plan?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke("renderPlanEngine", { action: "quality_check", plan_id: plan.id });
      return res?.data ?? res;
    },
    enabled: !!plan?.id,
  });

  if (!plan) return null;

  const handleDiff = async () => {
    setDiffError("");
    setDiffBusy(true);
    try {
      const result = await compareImages(sourceUrl, stageUrl);
      setDiff(result);
    } catch (e) {
      setDiffError(e?.message || "No se pudieron comparar las imágenes.");
    } finally {
      setDiffBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-[#F8FAFC] p-3">
      <div className="grid grid-cols-2 gap-2">
        <ElementGroup title="Visibles" items={plan.visible_elements} tone="bg-blue-100 text-blue-800" />
        <ElementGroup title="Ocultos" items={plan.concealed_elements} tone="bg-amber-100 text-amber-800" />
        <ElementGroup title="Retirados" items={plan.removed_elements} tone="bg-red-100 text-red-800" />
        <ElementGroup title="Instalados" items={plan.physically_installed_elements} tone="bg-emerald-100 text-emerald-800" />
      </div>

      <div className="rounded-lg bg-white border border-gray-200 p-2">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400">
          <Ruler className="w-3 h-3" /> Coordenadas de imagen (0–1)
        </p>
        {plan.geometry?.bounds ? (
          <p className="text-[10px] text-gray-600 mt-1">
            Envolvente: x {plan.geometry.bounds.x}, y {plan.geometry.bounds.y}, {plan.geometry.bounds.w} × {plan.geometry.bounds.h} (normalizado)
          </p>
        ) : (
          <p className="text-[10px] text-gray-500 mt-1">Sin geometría de elementos: solo la zona marcada.</p>
        )}
        {(plan.geometry?.elements || []).map((item) => (
          <p key={item.id} className="text-[9px] text-gray-500 mt-0.5">
            {item.label || item.key}: {item.bounds ? `${item.bounds.w} × ${item.bounds.h}` : "sin geometría declarada"}
          </p>
        ))}
      </div>

      <div>
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
          Regiones ({plan.intervention_regions?.length || 0} intervención · {plan.protected_regions?.length || 0} protegidas)
        </p>
        {sourceUrl ? (
          <RegionOverlay
            imageUrl={sourceUrl}
            intervention={plan.intervention_regions}
            protectedRegions={plan.protected_regions}
          />
        ) : (
          <p className="text-[10px] text-gray-500">La fotografía no está disponible para superponer regiones.</p>
        )}
      </div>

      <div className="rounded-lg bg-white border border-gray-200 p-2 space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Calidad</p>
        {plan.id ? (
          quality?.indicators ? (
            <>
              <p className="text-[10px] font-bold text-gray-700">Estado: {quality.indicators.status}</p>
              {(quality.indicators.checks || []).map((check) => (
                <p key={check.key} className="text-[9px] leading-snug text-gray-600">
                  <strong>{check.label}:</strong> {check.status} · {check.detail}
                </p>
              ))}
              <p className="text-[9px] leading-snug text-gray-400">{quality.indicators.disclaimer}</p>
              {(quality.consistency?.alerts || []).map((alert, index) => (
                <p key={index} className="text-[9px] leading-snug text-amber-700">· {alert}</p>
              ))}
            </>
          ) : (
            <p className="text-[10px] text-gray-500">Sin revisión de calidad todavía.</p>
          )
        ) : (
          <p className="text-[10px] text-gray-500">Guarda el plan para registrar su revisión de calidad.</p>
        )}
      </div>

      <div className="rounded-lg bg-white border border-gray-200 p-2 space-y-1">
        <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Diferencias visuales</p>
        <button
          type="button"
          onClick={handleDiff}
          disabled={!sourceUrl || !stageUrl || diffBusy}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border border-gray-200 text-[#013144] disabled:opacity-50"
        >
          {diffBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <GitCompare className="w-3 h-3" />}
          Comparar fuente con resultado
        </button>
        {diffError && <p className="text-[10px] text-red-600">{diffError}</p>}
        {diff && (
          <div className="space-y-1">
            <p className="text-[10px] text-gray-700">
              {diff.ratio}% de píxeles distintos ({diff.changed_pixels} de {diff.total_pixels}).
            </p>
            <img src={diff.diff_data_url} alt="Diferencia visual" className="w-full rounded-lg border border-gray-200" />
            <p className="text-[9px] leading-snug text-gray-400">{diff.disclaimer}</p>
          </div>
        )}
      </div>

      <details className="rounded-lg bg-white border border-gray-200 p-2">
        <summary className="text-[10px] font-bold uppercase tracking-wider text-gray-400 cursor-pointer">
          RenderPlan estructurado
        </summary>
        <pre className="mt-2 max-h-72 overflow-auto text-[9px] leading-snug text-gray-600 whitespace-pre-wrap">
{JSON.stringify(plan, null, 2)}
        </pre>
      </details>

      {plan.prompt_text && (
        <details className="rounded-lg bg-white border border-gray-200 p-2">
          <summary className="text-[10px] font-bold uppercase tracking-wider text-gray-400 cursor-pointer">
            Prompt derivado
          </summary>
          <pre className="mt-2 max-h-64 overflow-auto text-[9px] leading-snug text-gray-600 whitespace-pre-wrap">
{plan.prompt_text}
          </pre>
        </details>
      )}

      {plan.warnings?.length > 0 && (
        <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 border border-amber-200 p-2">
          <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {plan.warnings.map((warning, index) => (
              <p key={index} className="text-[9px] leading-snug text-amber-800">{warning.message}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import React from "react";
import { ArrowUpRight, Loader2, Ruler, Save, Sparkles } from "lucide-react";
import MaterialPicker from "./MaterialPicker";

const OPERATIONS = [
  ["construct", "Construir"],
  ["remove", "Quitar"],
  ["repair", "Reparar"],
  ["finish", "Cambiar acabado"],
];
const measureFields = [["width_m", "Ancho"], ["height_m", "Altura"], ["depth_m", "Espesor o fondo"]];
const inputClass = "min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900";
const measureformat = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 3 });

export default function InterventionPanel({
  operation, setOperation, instructions, setInstructions, materials, setMaterials,
  measurements, setMeasurements, preserve, setPreserve, configured, modeIsRegistered, onEditWork,
  onBidai, bidaiLoading, bidaiHints = [], bidaiSummary, bidaiSuggestions, onApplySuggestions, onSave, saving,
  error, hasRegions, typologyLabel, showPropertiesAction = true,
  storageLabel,
}) {
  const labels = configured?.typology === "barra"
    ? [["width_m", "Largo"], ["depth_m", "Fondo"], ["height_m", "Alto"]]
    : measureFields;
  const toggleMaterial = (material) => setMaterials((previous) => (
    previous.some((item) => item.name === material.name)
      ? previous.filter((item) => item.name !== material.name)
      : [...previous, material]
  ));
  const registeredMeasures = labels.flatMap(([key, label]) => (
    measurements[key] ? [`${label}: ${measureformat.format(measurements[key])} m`] : []
  ));
  const suggestions = [
    ...measureFields.flatMap(([key, label]) => !measurements[key] && bidaiSuggestions?.measurements[key]
      ? [`${label}: ${measureformat.format(bidaiSuggestions.measurements[key])} m`] : []),
    ...(!materials.length ? (bidaiSuggestions?.materials || []).map(({ name }) => name) : []),
    ...(!preserve.trim() && bidaiSuggestions?.preserve ? [`Conservar ${bidaiSuggestions.preserve}`] : []),
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white" aria-labelledby="bid-work-heading">
      <header className="border-l-4 border-[#E8A72D] bg-[#013144] px-4 py-4 text-white sm:px-5">
        <h2 id="bid-work-heading" className="text-lg font-bold tracking-tight">Trabajo sobre la foto</h2>
      </header>
      <div className="space-y-5 p-4 sm:p-5">
        {!modeIsRegistered && <fieldset>
          <legend className="mb-2 text-sm font-semibold text-[#013144]">Qué quieres hacer</legend>
          <div className="grid grid-cols-2 gap-2">
            {OPERATIONS.map(([value, label]) => (
              <button key={value} type="button" onClick={() => setOperation(value)} aria-pressed={operation === value}
                className={`min-h-11 rounded-lg border px-3 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#013144] ${operation === value ? "border-[#013144] bg-[#E8F1F5] text-[#013144]" : "border-slate-300 text-slate-700"}`}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>}
        {operation === "remove" && (
          <p className="border-l-2 border-[#E8A72D] pl-3 text-sm text-slate-700">
            Si hay dudas sobre la estructura o las instalaciones, solicita una revisión profesional antes de retirar el elemento.
          </p>
        )}

        {configured ? (
          <div className="border-y border-slate-200 py-4">
            <div className="flex flex-wrap items-start justify-between gap-x-4">
              <div>
                {modeIsRegistered && <p className="text-sm font-semibold text-slate-600">{OPERATIONS.find(([key]) => key === operation)?.[1]}</p>}
                <h3 className="text-base font-bold text-[#013144]">{configured.kind === "cerrar_vano" ? "Cierre de vano" : (configured.label || "Trabajo configurado")}</h3>
              </div>
              {showPropertiesAction && <button type="button" onClick={onEditWork} className="min-h-11 text-sm font-semibold text-[#013144] underline underline-offset-4">
                Editar propiedades <ArrowUpRight className="inline h-4 w-4" aria-hidden="true" />
              </button>}
            </div>
            <dl className="grid gap-2 text-sm leading-relaxed">
              {!!registeredMeasures.length && <div><dt className="font-semibold text-slate-800">Medidas declaradas</dt><dd className="text-slate-600">{registeredMeasures.join(" · ")}</dd></div>}
              {configured.material && <div><dt className="font-semibold text-slate-800">Material</dt><dd className="text-slate-600">{configured.material}</dd></div>}
              {configured.finish && <div><dt className="font-semibold text-slate-800">Acabado</dt><dd className="text-slate-600">{configured.finish}</dd></div>}
              {storageLabel && <div><dt className="font-semibold text-slate-800">Almacenamiento</dt><dd className="text-slate-600">{storageLabel}</dd></div>}
              {configured.systemLabel && <div><dt className="font-semibold text-slate-800">Sistema</dt><dd className="text-slate-600">{configured.systemLabel}</dd></div>}
              {configured.frame && <div><dt className="font-semibold text-slate-800">Puerta y marco</dt><dd className="text-slate-600">{configured.frame === "retirar" ? "Retiro previsto" : "Hueco libre"}</dd></div>}
              {configured.jointTreatment && <div><dt className="font-semibold text-slate-800">Juntas</dt><dd className="text-slate-600">{configured.jointTreatment}</dd></div>}
            </dl>
            {!registeredMeasures.length && <p className="text-sm text-slate-600">Medidas pendientes de levantamiento.</p>}
          </div>
        ) : typologyLabel ? (
          <div className="flex items-center justify-between gap-3 border-y border-slate-200">
            <p className="text-sm font-semibold text-[#013144]">{typologyLabel}</p>
            {showPropertiesAction && <button type="button" onClick={onEditWork} className="min-h-11 text-sm font-semibold text-[#013144] underline">Editar propiedades</button>}
          </div>
        ) : (
          <details className="border-y border-slate-200 py-2">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-[#013144]">
              <Ruler className="h-4 w-4" aria-hidden="true" /> Materiales y medidas de la zona
            </summary>
            <div className="space-y-3 pb-3">
              <MaterialPicker selected={materials} onToggle={toggleMaterial}
                onAddCustom={(material) => setMaterials((previous) => [...previous, material])} />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {measureFields.map(([key, label]) => (
                  <label key={key} className="space-y-1 text-sm text-slate-700">
                    <span>{label} (m)</span>
                    <input type="number" inputMode="decimal" min="0" step="0.01" value={measurements[key] || ""}
                      onChange={(event) => {
                        const value = event.target.value;
                        setMeasurements((previous) => ({ ...previous, [key]: value === "" ? undefined : Number(value) }));
                      }} className={inputClass} />
                  </label>
                ))}
              </div>
            </div>
          </details>
        )}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="bid-visual-instructions" className="text-sm font-semibold text-[#013144]">Resultado que buscas</label>
            <button type="button" onClick={onBidai} disabled={bidaiLoading || !instructions.trim()}
              className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#013144] disabled:opacity-50">
              {bidaiLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
              Interpretar con BIDAI
            </button>
          </div>
          <textarea id="bid-visual-instructions" value={instructions} onChange={(event) => setInstructions(event.target.value)}
            rows={3} placeholder="Ej. Cierra el hueco de la puerta y conserva el zoclo existente."
            className={`${inputClass} resize-y py-2`} />
          {!!(bidaiSummary || bidaiHints.length) && (
            <div role="status" className="mt-3 border-l-2 border-[#013144]/40 bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">
              {bidaiSummary && <p>{bidaiSummary}</p>}
              {bidaiHints.map((hint) => <p key={hint}>{hint}</p>)}
            </div>
          )}
          {!configured && suggestions.length > 0 && (
            <div className="mt-3 border-t border-slate-200 pt-2 text-sm text-slate-700">
              <p>{suggestions.join(" · ")}</p>
              <button type="button" onClick={onApplySuggestions} className="min-h-11 font-semibold text-[#013144] underline underline-offset-4">
                Usar sugerencias
              </button>
            </div>
          )}
        </div>

        <label className="block space-y-1 text-sm font-semibold text-[#013144]">
          <span>Qué debe conservarse</span>
          <input value={preserve} onChange={(event) => setPreserve(event.target.value)}
            placeholder="Ej. zoclo y piso existente" className={inputClass} />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button type="button" onClick={onSave} disabled={saving}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#013144] px-4 text-sm font-bold text-white disabled:opacity-50">
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
          {saving ? "Guardando diseño…" : "Guardar diseño"}
        </button>
        {!hasRegions && <p className="text-sm text-slate-600">Marca una zona en Diseñar para generar la propuesta.</p>}
      </div>
    </section>
  );
}

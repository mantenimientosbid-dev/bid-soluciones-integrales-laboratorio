import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Loader2, Search, Filter, X, Library, ChevronRight, Package, Clock, Wrench } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import AnalisisDetailModal from "./AnalisisDetailModal";

const BID_NAVY = "#013144";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX")}`;

const ESPECIALIDADES = ["Plomería", "Electricidad", "Pintura", "Carpintería", "Cerrajería", "Impermeabilización", "Albañilería", "Limpieza", "Jardín", "Mantenimiento general"];
const SEGMENTOS = [
  { value: "individual", label: "Casa" },
  { value: "poliza_mantenimiento", label: "Póliza" },
  { value: "airbnb_anfitrion", label: "Airbnb" },
  { value: "negocio", label: "Negocio" },
  { value: "condominio", label: "Condominio" },
];
const RANGOS = [
  { value: "menos_5k", label: "< $5,000" },
  { value: "5k_15k", label: "$5k–$15k" },
  { value: "15k_50k", label: "$15k–$50k" },
  { value: "50k_mas", label: "> $50,000" },
];
const STATUS_OPTS = [
  { value: "estimado", label: "Solo análisis" },
  { value: "en_ejecucion", label: "En ejecución" },
  { value: "finalizado", label: "Cerrado" },
  { value: "sin_datos", label: "Sin datos" },
];

// Estado display: Cerrado > Aplicado al proyecto > Cotizado > Solo análisis
function displayStatus(k) {
  if (k.status === "finalizado" || k.has_real) return { label: "Cerrado", bg: "#DCFCE7", color: "#15803D" };
  if (k.project_id) return { label: "Aplicado al proyecto", bg: "#FEF3C7", color: "#92400E" };
  if (k.cotizacion_id) return { label: "Cotizado", bg: "#E0E7FF", color: BID_NAVY };
  return { label: "Solo análisis", bg: "#F1F5F9", color: "#64748B" };
}

export default function BibliotecaAnalisis({ fixedFilter, onUsarComoBase }) {
  const [filtros, setFiltros] = useState({
    especialidad: "", segmento: "", rango_costo: "", status: "",
    fecha_desde: "", fecha_hasta: "", texto: "",
  });
  const [selectedId, setSelectedId] = useState(null);
  const [showFilters, setShowFilters] = useState(false);

  // fixedFilter viene del detalle de un trabajo (lead_id / project_id / order_id)
  const queryBody = useMemo(() => {
    const body = { ...filtros };
    if (fixedFilter?.lead_id) body.lead_id = fixedFilter.lead_id;
    if (fixedFilter?.project_id) body.project_id = fixedFilter.project_id;
    if (fixedFilter?.order_id) body.order_id = fixedFilter.order_id;
    // Si hay texto vacío no lo mandes
    Object.keys(body).forEach((k) => { if (body[k] === "") delete body[k]; });
    return body;
  }, [filtros, fixedFilter]);

  const { data, isLoading } = useQuery({
    queryKey: ["biblioteca-analisis", queryBody],
    queryFn: async () => { const r = await base44.functions.invoke("getBibliotecaAnalisis", queryBody); return r?.data ?? r; },
  });

  const lista = data?.lista || [];
  const activeFilterCount = Object.values(filtros).filter((v) => v).length;

  function update(key, val) { setFiltros((f) => ({ ...f, [key]: val })); }
  function clearAll() { setFiltros({ especialidad: "", segmento: "", rango_costo: "", status: "", fecha_desde: "", fecha_hasta: "", texto: "" }); }

  return (
    <div>
      {/* Barra de búsqueda + filtros */}
      <div className="bg-white rounded-xl border border-gray-100 p-3 mb-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={filtros.texto}
              onChange={(e) => update("texto", e.target.value)}
              placeholder="Buscar en descripción o transcripción..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-blue-400"
            />
          </div>
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold ${showFilters ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-600"}`}
          >
            <Filter className="w-4 h-4" /> Filtros
            {activeFilterCount > 0 && <span className="text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: BID_NAVY }}>{activeFilterCount}</span>}
          </button>
        </div>

        {showFilters && (
          <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <SelectFilter label="Especialidad" value={filtros.especialidad} onChange={(v) => update("especialidad", v)} options={ESPECIALIDADES.map((e) => ({ value: e, label: e }))} />
            <SelectFilter label="Segmento" value={filtros.segmento} onChange={(v) => update("segmento", v)} options={SEGMENTOS} />
            <SelectFilter label="Rango costo" value={filtros.rango_costo} onChange={(v) => update("rango_costo", v)} options={RANGOS} />
            <SelectFilter label="Estado" value={filtros.status} onChange={(v) => update("status", v)} options={STATUS_OPTS} />
            <input type="date" value={filtros.fecha_desde} onChange={(e) => update("fecha_desde", e.target.value)} className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs" />
            <input type="date" value={filtros.fecha_hasta} onChange={(e) => update("fecha_hasta", e.target.value)} className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs" />
            {activeFilterCount > 0 && (
              <button onClick={clearAll} className="flex items-center gap-1 text-xs text-red-500 font-semibold col-span-2 sm:col-span-2 justify-self-start">
                <X className="w-3.5 h-3.5" /> Limpiar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {/* Conteo */}
      <div className="flex items-center justify-between mb-2 px-1">
        <p className="text-xs text-gray-400 font-medium">{lista.length} análisis</p>
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" style={{ color: BID_NAVY }} /></div>
      ) : lista.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-gray-100">
          <Library className="w-10 h-10 mx-auto text-gray-300 mb-2" />
          <p className="text-sm text-gray-400">No hay análisis que coincidan con los filtros.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {lista.map((k) => {
            const ds = displayStatus(k);
            return (
              <button
                key={k.id}
                onClick={() => setSelectedId(k.id)}
                className="w-full text-left bg-white rounded-xl border border-gray-100 px-4 py-3 hover:border-blue-200 hover:shadow-sm transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm truncate" style={{ color: BID_NAVY }}>{k.work_label || "Trabajo"}</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: ds.bg, color: ds.color }}>{ds.label}</span>
                    </div>
                    {k.service_description && (
                      <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{k.service_description}</p>
                    )}
                    <div className="flex gap-3 text-[11px] text-gray-400 mt-1 flex-wrap">
                      {k.especialidad && <span>{k.especialidad}</span>}
                      {k.architect_name && <span>· {k.architect_name}</span>}
                      {k.analysis_date && <span>· {formatearFecha(k.analysis_date)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-[11px] text-gray-400">Estimado</p>
                      <p className="font-bold text-sm" style={{ color: BID_NAVY }}>{money(k.estimated_total_cost)}</p>
                      <p className="text-[11px] text-gray-400">{k.estimated_hours_total}h</p>
                    </div>
                    <div className="flex flex-col gap-1 text-[10px] text-gray-400">
                      <span className="flex items-center gap-0.5"><Clock className="w-3 h-3" /> {k.stages_count}</span>
                      <span className="flex items-center gap-0.5"><Package className="w-3 h-3" /> {k.materials_count}</span>
                      <span className="flex items-center gap-0.5"><Wrench className="w-3 h-3" /> {k.crew_count}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300" />
                  </div>
                </div>
                {k.has_real && (
                  <div className="mt-2 pt-2 border-t border-gray-50 flex gap-3 text-[11px]">
                    <span className="text-green-600 font-semibold">Real: {money(k.real_total_cost)} · {k.real_hours_total}h</span>
                    {k.accuracy_cost_pct != null && (
                      <span style={{ color: k.accuracy_cost_pct >= 85 ? "#2E9E5B" : k.accuracy_cost_pct >= 65 ? "#FFCC16" : "#E03131" }} className="font-semibold">
                        Precisión {k.accuracy_cost_pct}%
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <AnalisisDetailModal
        analysisId={selectedId}
        onClose={() => setSelectedId(null)}
        onUsarComoBase={onUsarComoBase}
      />
    </div>
  );
}

function SelectFilter({ label, value, onChange, options }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-gray-200 px-2 py-1.5 text-xs focus:outline-none focus:border-blue-400"
    >
      <option value="">{label}: Todos</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}
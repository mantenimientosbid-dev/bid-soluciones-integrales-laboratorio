import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

const RELATION_LABEL = {
  tipologia: "Declarado por la tipología",
  familia_sugerida: "Familia sugerida por la tipología",
};

const STATUS_LABEL = {
  publicado: "Publicado",
  borrador: "Borrador",
};

// Selección de sistema y componentes para una tipología.
//
// La compatibilidad la declara la biblioteca (typology_key del sistema o la
// familia sugerida de la tipología). Nada se elige solo: sin relación declarada
// el sistema se muestra aparte como «Compatibilidad no determinada» y nunca se
// recomienda como compatible.
export default function SystemPicker({
  typologyKey, useScope, system, onSystemChange, components = [], onComponentsChange,
}) {
  const [showUndetermined, setShowUndetermined] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["configurator-catalog", typologyKey, useScope],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", {
        action: "configurator_catalog",
        typology_key: typologyKey,
        use_scope: useScope || "",
      });
      const payload = res?.data ?? res;
      if (payload?.error) throw new Error(payload.detail || payload.error);
      return payload;
    },
    enabled: !!typologyKey,
    staleTime: 30000,
  });

  if (!typologyKey) return null;

  if (isLoading) {
    return (
      <p className="flex items-center gap-1.5 text-[10px] text-gray-400">
        <Loader2 className="w-3 h-3 animate-spin" /> Buscando sistemas compatibles…
      </p>
    );
  }

  if (error) {
    return (
      <p className="text-[10px] leading-snug text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
        {error.message || "No se pudo consultar la biblioteca."}
      </p>
    );
  }

  const published = data?.compatible?.published || [];
  const drafts = data?.compatible?.draft || [];
  const undetermined = data?.undetermined || [];
  const outOfScope = data?.out_of_scope || [];
  const available = data?.components_by_system?.[system?.id] || [];
  const selectedKeys = new Set((components || []).map((item) => item.component_key));

  const pick = (item) => {
    if (system?.id === item.id) {
      onSystemChange(null);
      onComponentsChange([]);
      return;
    }
    onSystemChange({
      id: item.id,
      key: item.key,
      label: item.name,
      version: item.version,
      status: item.status,
      relation: item.relation,
    });
    onComponentsChange([]);
  };

  const toggleComponent = (item) => {
    const exists = selectedKeys.has(item.component_key);
    if (exists) {
      onComponentsChange(components.filter((c) => c.component_key !== item.component_key));
      return;
    }
    onComponentsChange([
      ...components,
      {
        component_key: item.component_key,
        label: item.label,
        required: item.required,
        system_id: system?.id || "",
      },
    ]);
  };

  const buttonCls = (active) => `w-full text-left px-2.5 py-2 rounded-lg border text-[11px] ${
    active
      ? "bg-[#013144] text-white border-[#013144]"
      : "bg-white text-gray-700 border-gray-200"
  }`;

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Sistema constructivo</p>

      {published.length > 0 && (
        <div className="space-y-1">
          {published.map((item) => (
            <button key={item.id} type="button" onClick={() => pick(item)} className={buttonCls(system?.id === item.id)}>
              <span className="flex items-center justify-between gap-2">
                <span className="font-bold truncate">{item.name}</span>
                <span className="text-[9px] shrink-0 opacity-80">v{item.version}</span>
              </span>
              <span className={`block text-[9px] mt-0.5 ${system?.id === item.id ? "text-white/70" : "text-gray-400"}`}>
                {STATUS_LABEL[item.status] || item.status}
                {RELATION_LABEL[item.relation] ? ` · ${RELATION_LABEL[item.relation]}` : ""}
                {` · ${item.elements_count} elemento(s)`}
              </span>
            </button>
          ))}
        </div>
      )}

      {drafts.length > 0 && (
        <div className="space-y-1">
          <p className="text-[9px] font-bold text-amber-800">
            Borradores: sirven para preparar, no para generar
          </p>
          {drafts.map((item) => (
            <button key={item.id} type="button" onClick={() => pick(item)} className={buttonCls(system?.id === item.id)}>
              <span className="flex items-center justify-between gap-2">
                <span className="font-bold truncate">{item.name}</span>
                <span className="text-[9px] shrink-0 opacity-80">v{item.version}</span>
              </span>
              <span className={`block text-[9px] mt-0.5 ${system?.id === item.id ? "text-white/70" : "text-amber-700"}`}>
                Borrador
                {RELATION_LABEL[item.relation] ? ` · ${RELATION_LABEL[item.relation]}` : ""}
                {` · ${item.elements_count} elemento(s)`}
              </span>
            </button>
          ))}
        </div>
      )}

      {published.length + drafts.length === 0 && (
        <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
          {data?.note || "No hay sistema compatible declarado para esta tipología."}
        </p>
      )}

      {system && (
        <button
          type="button"
          onClick={() => { onSystemChange(null); onComponentsChange([]); }}
          className="text-[10px] font-bold text-[#013144] underline"
        >
          Quitar sistema y guardar como borrador conceptual
        </button>
      )}

      {system && available.length > 0 && (
        <div className="space-y-1 rounded-xl border border-gray-200 p-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
              Componentes del sistema ({components.length}/{available.length})
            </p>
            <button
              type="button"
              onClick={() => onComponentsChange(
                components.length === available.length
                  ? []
                  : available.map((item) => ({
                    component_key: item.component_key,
                    label: item.label,
                    required: item.required,
                    system_id: system.id,
                  })),
              )}
              className="text-[9px] font-bold text-[#013144] underline shrink-0"
            >
              {components.length === available.length ? "Quitar todos" : "Elegir todos"}
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {available.map((item) => {
              const active = selectedKeys.has(item.component_key);
              return (
                <button
                  key={item.component_key}
                  type="button"
                  onClick={() => toggleComponent(item)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${
                    active
                      ? "bg-[#E8F1F5] text-[#013144] border-[#013144]/30"
                      : "bg-white text-gray-600 border-gray-200"
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  {item.label}
                  {item.unit ? <span className="font-normal opacity-60">· {item.unit}</span> : null}
                </button>
              );
            })}
          </div>
          <p className="text-[9px] leading-snug text-gray-500">
            La biblioteca no declara qué componente es obligatorio: no se marca ninguno como tal.
          </p>
        </div>
      )}

      {undetermined.length > 0 && (
        <div className="rounded-xl border border-gray-200 p-2">
          <button
            type="button"
            onClick={() => setShowUndetermined((value) => !value)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-gray-600">
              <AlertTriangle className="w-3 h-3 text-amber-500" />
              Compatibilidad no determinada ({undetermined.length})
            </span>
            <span className="text-[9px] font-bold text-[#013144] underline">
              {showUndetermined ? "Ocultar" : "Ver"}
            </span>
          </button>
          {showUndetermined && (
            <>
              <p className="text-[9px] leading-snug text-gray-500 mt-1">
                Estos sistemas no declaran relación con la tipología. No se recomiendan como compatibles.
              </p>
              <div className="space-y-1 mt-1">
                {undetermined.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => pick(item)}
                    className={buttonCls(system?.id === item.id)}
                  >
                    <span className="font-bold truncate">{item.name}</span>
                    <span className={`block text-[9px] ${system?.id === item.id ? "text-white/70" : "text-gray-400"}`}>
                      {STATUS_LABEL[item.status] || item.status} · sin relación declarada
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {outOfScope.length > 0 && (
        <p className="text-[9px] leading-snug text-gray-500">
          {outOfScope.length} sistema(s) relacionado(s) quedan fuera del uso previsto elegido.
        </p>
      )}
    </div>
  );
}
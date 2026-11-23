import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

const asList = (res) => (Array.isArray(res) ? res : (res?.items || []));

// Selector de tipología. Las claves salen SIEMPRE de ConstructionTypology:
// no hay una lista de tipologías escrita en el frontend. Solo se ofrecen las
// activas y solo las hojas (una tipología con hijas agrupa, no se elige).
export default function TypologyPicker({ value, onChange, disabled }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["construction-typologies"],
    queryFn: () => base44.entities.ConstructionTypology
      .filter({ active: true }, "order")
      .then(asList),
    staleTime: 60000,
  });

  const groups = useMemo(() => {
    const rows = (data || []).filter((row) => row.active !== false && row.key);
    const isParent = (row) => rows.some((other) => other.parent_key === row.key);
    const leaves = rows.filter((row) => !isParent(row));
    const byParent = new Map();

    leaves.forEach((row) => {
      const parent = row.parent_key ? rows.find((r) => r.key === row.parent_key) : null;
      const groupLabel = parent ? parent.label : "";
      if (!byParent.has(groupLabel)) byParent.set(groupLabel, []);
      byParent.get(groupLabel).push(row);
    });

    return [...byParent.entries()]
      .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)))
      .map(([label, items]) => ({ label, items }));
  }, [data]);

  if (isLoading) {
    return (
      <p className="flex items-center gap-1.5 text-[10px] text-gray-400">
        <Loader2 className="w-3 h-3 animate-spin" /> Cargando tipologías…
      </p>
    );
  }

  if (!groups.length) {
    return (
      <p className="text-[10px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
        La biblioteca no tiene tipologías activas. Créalas en Biblioteca constructiva.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {groups.map((group) => (
        <div key={group.label || "sin-grupo"}>
          {group.label && (
            <p className="text-[9px] font-bold uppercase tracking-wider text-gray-400 mb-1">{group.label}</p>
          )}
          <div className="flex flex-wrap gap-1.5">
            {group.items.map((row) => {
              const active = row.key === value;
              return (
                <button
                  key={row.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(active ? "" : row.key)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border disabled:opacity-50 ${
                    active
                      ? "bg-[#013144] text-white border-[#013144]"
                      : "bg-white text-gray-600 border-gray-200"
                  }`}
                >
                  {row.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
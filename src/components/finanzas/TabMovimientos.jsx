import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Trash2, Download } from "lucide-react";

const TIPO_LABELS = { ing: "Ingreso", mat: "Material", mob: "Mano de Obra", gop: "Gasto Op." };
const TIPO_COLORS = {
  ing: "bg-green-100 text-green-700",
  mat: "bg-amber-100 text-amber-700",
  mob: "bg-blue-100 text-blue-700",
  gop: "bg-red-100 text-red-700",
};

const MONTHS_OPTIONS = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

function exportCSV(rows) {
  const headers = ["Fecha", "Tipo", "Proyecto", "Categoría", "Descripción", "Extra", "Monto"];
  const lines = rows.map(r => [
    r.fecha || "",
    TIPO_LABELS[r.tipo] || r.tipo,
    r._proyectoNombre || "",
    r.categoria || "",
    r.descripcion || "",
    r.extra || "",
    r.monto || 0,
  ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(","));
  const csv = [headers.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `movimientos_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function TabMovimientos() {
  const qc = useQueryClient();
  const [filterTipo, setFilterTipo] = useState("");
  const [filterMes, setFilterMes] = useState("");
  const [filterProyecto, setFilterProyecto] = useState("");

  const { data: movimientos = [], isLoading } = useQuery({
    queryKey: ["finanza-movimientos"],
    queryFn: () => base44.entities.FinanzaMovimiento.list("-fecha", 1000),
  });

  const { data: proyectos = [] } = useQuery({
    queryKey: ["finanza-proyectos"],
    queryFn: () => base44.entities.FinanzaProyecto.list("-created_date", 100),
  });

  const proyectoMap = useMemo(() => {
    const m = {};
    proyectos.forEach(p => { m[p.id] = p.nombre; });
    return m;
  }, [proyectos]);

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.FinanzaMovimiento.delete(id),
    onSuccess: () => {
      toast.success("Movimiento eliminado");
      qc.invalidateQueries({ queryKey: ["finanza-movimientos"] });
    },
    onError: () => toast.error("Error al eliminar"),
  });

  const filtered = useMemo(() => {
    return movimientos
      .filter(m => !filterTipo || m.tipo === filterTipo)
      .filter(m => {
        if (!filterMes) return true;
        if (!m.fecha) return false;
        const mes = new Date(m.fecha + "T12:00:00").getMonth() + 1;
        return mes === parseInt(filterMes);
      })
      .filter(m => !filterProyecto || m.proyectoId === filterProyecto)
      .map(m => ({ ...m, _proyectoNombre: proyectoMap[m.proyectoId] || "" }));
  }, [movimientos, filterTipo, filterMes, filterProyecto, proyectoMap]);

  const selectCls = "border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 bg-white";

  return (
    <div className="space-y-4">
      {/* Filtros + Exportar */}
      <div className="flex flex-wrap gap-2 items-center">
        <select className={selectCls} value={filterTipo} onChange={e => setFilterTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          <option value="ing">Ingreso</option>
          <option value="mat">Material</option>
          <option value="mob">Mano de Obra</option>
          <option value="gop">Gasto Op.</option>
        </select>

        <select className={selectCls} value={filterMes} onChange={e => setFilterMes(e.target.value)}>
          <option value="">Todos los meses</option>
          {MONTHS_OPTIONS.slice(1).map((m, i) => (
            <option key={i + 1} value={String(i + 1)}>{m}</option>
          ))}
        </select>

        <select className={selectCls} value={filterProyecto} onChange={e => setFilterProyecto(e.target.value)}>
          <option value="">Todos los proyectos</option>
          {proyectos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>

        <button
          onClick={() => exportCSV(filtered)}
          className="ml-auto flex items-center gap-2 px-4 py-2 bg-[#1E3A8A] hover:bg-[#1e2d6e] text-white text-sm font-semibold rounded-lg transition-colors"
        >
          <Download className="w-4 h-4" />
          Exportar CSV
        </button>
      </div>

      {/* Tabla */}
      {isLoading ? (
        <div className="text-center py-16 text-gray-400 text-sm">Cargando...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-2xl mb-2">📋</p>
          <p className="font-semibold">Sin movimientos registrados</p>
          <p className="text-xs mt-1">Registra tu primer movimiento en la pestaña General</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  {["Fecha", "Tipo", "Proyecto", "Categoría", "Descripción", "Extra", "Monto", ""].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(m => (
                  <tr key={m.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{m.fecha}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TIPO_COLORS[m.tipo]}`}>
                        {TIPO_LABELS[m.tipo]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs max-w-[120px] truncate">{m._proyectoNombre || "—"}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{m.categoria || "—"}</td>
                    <td className="px-4 py-3 text-gray-700 max-w-[160px] truncate">{m.descripcion}</td>
                    <td className="px-4 py-3 text-gray-400 text-xs max-w-[100px] truncate">{m.extra || "—"}</td>
                    <td className={`px-4 py-3 font-bold tabular-nums whitespace-nowrap ${m.tipo === "ing" ? "text-green-600" : "text-red-500"}`}>
                      {m.tipo === "ing" ? "+" : "−"}${Math.round(m.monto).toLocaleString("es-MX")}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => deleteMutation.mutate(m.id)}
                        disabled={deleteMutation.isPending}
                        className="text-gray-300 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-gray-50">
            {filtered.map(m => (
              <div key={m.id} className="px-4 py-3 flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TIPO_COLORS[m.tipo]}`}>
                      {TIPO_LABELS[m.tipo]}
                    </span>
                    <span className="text-xs text-gray-400">{m.fecha}</span>
                  </div>
                  <p className="text-sm text-gray-700 truncate">{m.descripcion}</p>
                  <p className="text-xs text-gray-400">{m.categoria} {m._proyectoNombre ? `· ${m._proyectoNombre}` : ""}</p>
                  {m.extra && <p className="text-xs text-gray-400 truncate">{m.extra}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`font-bold text-sm tabular-nums ${m.tipo === "ing" ? "text-green-600" : "text-red-500"}`}>
                    {m.tipo === "ing" ? "+" : "−"}${Math.round(m.monto).toLocaleString("es-MX")}
                  </span>
                  <button
                    onClick={() => deleteMutation.mutate(m.id)}
                    disabled={deleteMutation.isPending}
                    className="text-gray-300 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
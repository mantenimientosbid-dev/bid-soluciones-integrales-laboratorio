import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Plus, X, ChevronDown, ChevronUp, ExternalLink, Trash2 } from "lucide-react";

const ESTADO_COLORS = {
  Activo:   "bg-green-100 text-green-700",
  Pendiente:"bg-amber-100 text-amber-700",
  Cerrado:  "bg-gray-100 text-gray-500",
};

const TIPO_COLORS = { ing:"text-green-600", mat:"text-amber-600", mob:"text-blue-600", gop:"text-red-500" };
const TIPO_LABELS = { ing:"Ingreso", mat:"Material", mob:"Mano de Obra", gop:"Gasto Op." };

const fmt = v => `$${Math.round(v || 0).toLocaleString("es-MX")}`;
const pct = (num, den) => den > 0 ? `${Math.round((num / den) * 100)}%` : "—";

const SERVICIOS = ["Plomería","Electricidad","Pintura","Impermeabilización","Cerrajería","Carpintería","Mantenimiento Gral","Airbnb","Otro"];

const EMPTY_FORM = { nombre:"", cliente:"", estado:"Activo", servicio:"", fecha_inicio:"", direccion:"", presupuesto:"", notas:"" };

function NuevoProyectoModal({ onClose, onSave }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const inputCls = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30";
  const labelCls = "block text-xs font-semibold text-gray-500 mb-1";

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.nombre) { toast.error("El nombre es obligatorio"); return; }
    onSave({ ...form, presupuesto: form.presupuesto ? parseFloat(form.presupuesto) : undefined });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h2 className="font-bold text-gray-900">Nuevo proyecto</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Nombre *</label>
              <input className={inputCls} value={form.nombre} onChange={e => set("nombre", e.target.value)} required />
            </div>
            <div>
              <label className={labelCls}>Cliente</label>
              <input className={inputCls} value={form.cliente} onChange={e => set("cliente", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Estado</label>
              <select className={inputCls} value={form.estado} onChange={e => set("estado", e.target.value)}>
                {["Activo","Pendiente","Cerrado"].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Servicio</label>
              <select className={inputCls} value={form.servicio} onChange={e => set("servicio", e.target.value)}>
                <option value="">Seleccionar...</option>
                {SERVICIOS.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Fecha inicio</label>
              <input type="date" className={inputCls} value={form.fecha_inicio} onChange={e => set("fecha_inicio", e.target.value)} />
            </div>
            <div>
              <label className={labelCls}>Presupuesto cotizado ($)</label>
              <input type="number" min="0" step="0.01" className={inputCls} value={form.presupuesto} onChange={e => set("presupuesto", e.target.value)} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Dirección</label>
            <input className={inputCls} value={form.direccion} onChange={e => set("direccion", e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Notas</label>
            <textarea className={inputCls} rows={2} value={form.notas} onChange={e => set("notas", e.target.value)} />
          </div>
          <button type="submit" className="w-full bg-[#1E3A8A] text-white font-bold py-2.5 rounded-lg text-sm hover:bg-[#1e2d6e] transition-colors">
            Crear proyecto
          </button>
        </form>
      </div>
    </div>
  );
}

function ProyectoDetalle({ proyecto, movimientos }) {
  const movs = movimientos.filter(m => m.proyectoId === proyecto.id);
  const TIPO_BADGE = { ing:"bg-green-100 text-green-700", mat:"bg-amber-100 text-amber-700", mob:"bg-blue-100 text-blue-700", gop:"bg-red-100 text-red-700" };

  if (!movs.length) return <div className="py-6 text-center text-gray-400 text-sm">Sin movimientos en este proyecto</div>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-100">
            {["Fecha","Tipo","Categoría","Descripción","Monto"].map(h => (
              <th key={h} className="px-3 py-2 text-left text-xs font-bold text-gray-400 uppercase">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {movs.map(m => (
            <tr key={m.id} className="border-b border-gray-50 hover:bg-gray-50">
              <td className="px-3 py-2 text-gray-500 text-xs whitespace-nowrap">{m.fecha}</td>
              <td className="px-3 py-2">
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TIPO_BADGE[m.tipo]}`}>{TIPO_LABELS[m.tipo]}</span>
              </td>
              <td className="px-3 py-2 text-gray-400 text-xs">{m.categoria || "—"}</td>
              <td className="px-3 py-2 text-gray-700 max-w-[180px] truncate">{m.descripcion}</td>
              <td className={`px-3 py-2 font-bold tabular-nums text-xs ${m.tipo === "ing" ? "text-green-600" : "text-red-500"}`}>
                {m.tipo === "ing" ? "+" : "−"}{fmt(m.monto)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function TabProyectos() {
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [expandedId, setExpandedId] = useState(null);

  const { data: proyectos = [] } = useQuery({
    queryKey: ["finanza-proyectos"],
    queryFn: () => base44.entities.FinanzaProyecto.list("-created_date", 200),
  });

  const { data: movimientos = [] } = useQuery({
    queryKey: ["finanza-movimientos"],
    queryFn: () => base44.entities.FinanzaMovimiento.list("-fecha", 1000),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.FinanzaProyecto.create(data),
    onSuccess: () => {
      toast.success("Proyecto creado");
      setShowModal(false);
      qc.invalidateQueries({ queryKey: ["finanza-proyectos"] });
    },
    onError: () => toast.error("Error al crear proyecto"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.FinanzaProyecto.delete(id),
    onSuccess: () => {
      toast.success("Proyecto eliminado");
      qc.invalidateQueries({ queryKey: ["finanza-proyectos"] });
    },
    onError: () => toast.error("Error al eliminar proyecto"),
  });

  const handleDelete = (e, proyecto) => {
    e.stopPropagation();
    if (confirm(`¿Eliminar el proyecto "${proyecto.nombre}"? Esta acción no se puede deshacer.`)) {
      deleteMutation.mutate(proyecto.id);
    }
  };

  // KPIs
  const kpis = useMemo(() => {
    const activos = proyectos.filter(p => p.estado === "Activo").length;
    let ing = 0, costos = 0;
    movimientos.forEach(m => {
      if (!m.proyectoId) return;
      if (m.tipo === "ing") ing += m.monto || 0;
      else costos += m.monto || 0;
    });
    return { activos, ing, costos, util: ing - costos };
  }, [proyectos, movimientos]);

  // Per-project sums
  const projSums = useMemo(() => {
    const map = {};
    movimientos.forEach(m => {
      if (!m.proyectoId) return;
      if (!map[m.proyectoId]) map[m.proyectoId] = { ing:0, mat:0, mob:0, gop:0 };
      map[m.proyectoId][m.tipo] = (map[m.proyectoId][m.tipo] || 0) + (m.monto || 0);
    });
    return map;
  }, [movimientos]);

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: "Proyectos activos", value: kpis.activos, color: "#1E3A8A" },
          { label: "Ingresos proyectos", value: fmt(kpis.ing), color: "#16A34A" },
          { label: "Costos proyectos", value: fmt(kpis.costos), color: "#DC2626" },
          { label: "Utilidad proyectos", value: fmt(kpis.util), color: "#7C3AED" },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-xl p-4 shadow-sm">
            <p className="text-lg font-extrabold" style={{ color: k.color }}>{k.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Header + botón */}
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-gray-800">Proyectos</h2>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-[#1E3A8A] text-white text-sm font-semibold rounded-lg hover:bg-[#1e2d6e] transition-colors"
        >
          <Plus className="w-4 h-4" /> Nuevo Proyecto
        </button>
      </div>

      {/* Tabla */}
      {proyectos.length === 0 ? (
        <div className="text-center py-16 text-gray-400 bg-white rounded-xl">
          <p className="text-2xl mb-2">📁</p>
          <p className="font-semibold">Sin proyectos</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          {/* Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  {["Proyecto / Cliente","Estado","Servicio","Cotización","Ingresos","Materiales","Mano Obra","Gastos Op.","Utilidad","Margen",""].map(h => (
                    <th key={h} className="px-3 py-3 text-left text-xs font-bold text-gray-400 uppercase whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {proyectos.map(p => {
                  const s = projSums[p.id] || { ing:0, mat:0, mob:0, gop:0 };
                  const util = s.ing - s.mat - s.mob - s.gop;
                  const expanded = expandedId === p.id;
                  return (
                    <React.Fragment key={p.id}>
                      <tr
                        className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => setExpandedId(expanded ? null : p.id)}
                      >
                        <td className="px-3 py-3">
                          <div className="font-semibold text-gray-800 text-xs">{p.nombre}</div>
                          <div className="text-gray-400 text-xs">{p.cliente}</div>
                          <div className="flex gap-1 mt-1 flex-wrap">
                            {p.leadId && (
                              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[10px] font-bold rounded-full">Pipeline</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ESTADO_COLORS[p.estado] || "bg-gray-100 text-gray-500"}`}>
                            {p.estado}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-gray-500 text-xs">{p.servicio || "—"}</td>
                        <td className="px-3 py-3 text-gray-600 text-xs tabular-nums">{p.presupuesto ? fmt(p.presupuesto) : "—"}</td>
                        <td className="px-3 py-3 text-green-600 font-semibold text-xs tabular-nums">{fmt(s.ing)}</td>
                        <td className="px-3 py-3 text-amber-600 text-xs tabular-nums">{fmt(s.mat)}</td>
                        <td className="px-3 py-3 text-blue-600 text-xs tabular-nums">{fmt(s.mob)}</td>
                        <td className="px-3 py-3 text-red-500 text-xs tabular-nums">{fmt(s.gop)}</td>
                        <td className={`px-3 py-3 font-bold text-xs tabular-nums ${util >= 0 ? "text-[#1E3A8A]" : "text-red-500"}`}>{fmt(util)}</td>
                        <td className="px-3 py-3 text-xs text-gray-500">{pct(util, s.ing)}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-2">
                            {p.leadId && (
                              <a
                                href="/admin/pipeline"
                                onClick={e => e.stopPropagation()}
                                className="text-purple-400 hover:text-purple-600"
                                title="Ver en Pipeline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              onClick={e => handleDelete(e, p)}
                              className="text-red-300 hover:text-red-600 transition-colors"
                              title="Eliminar proyecto"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            {expanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                          </div>
                        </td>
                      </tr>
                      {expanded && (
                        <tr>
                          <td colSpan={11} className="bg-gray-50 px-4 py-3">
                            <ProyectoDetalle proyecto={p} movimientos={movimientos} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-gray-50">
            {proyectos.map(p => {
              const s = projSums[p.id] || { ing:0, mat:0, mob:0, gop:0 };
              const util = s.ing - s.mat - s.mob - s.gop;
              const expanded = expandedId === p.id;
              return (
                <div key={p.id}>
                  <div
                    className="px-4 py-3 cursor-pointer hover:bg-gray-50"
                    onClick={() => setExpandedId(expanded ? null : p.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-gray-800 text-sm">{p.nombre}</div>
                        <div className="text-xs text-gray-400">{p.cliente}</div>
                        <div className="flex gap-1 mt-1 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ESTADO_COLORS[p.estado] || "bg-gray-100 text-gray-500"}`}>{p.estado}</span>
                          {p.leadId && <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 text-[10px] font-bold rounded-full">Pipeline</span>}
                        </div>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <div className={`font-bold text-sm ${util >= 0 ? "text-[#1E3A8A]" : "text-red-500"}`}>{fmt(util)}</div>
                        <div className="text-xs text-gray-400">{pct(util, s.ing)}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            onClick={e => handleDelete(e, p)}
                            className="text-red-300 hover:text-red-600 transition-colors"
                            title="Eliminar proyecto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          {expanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                      <div><span className="text-gray-400">Ingresos: </span><span className="text-green-600 font-semibold">{fmt(s.ing)}</span></div>
                      <div><span className="text-gray-400">Costos: </span><span className="text-red-500 font-semibold">{fmt(s.mat + s.mob + s.gop)}</span></div>
                      <div><span className="text-gray-400">Cotiz: </span><span className="text-gray-600">{p.presupuesto ? fmt(p.presupuesto) : "—"}</span></div>
                    </div>
                  </div>
                  {expanded && (
                    <div className="bg-gray-50 px-4 py-3">
                      <ProyectoDetalle proyecto={p} movimientos={movimientos} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showModal && (
        <NuevoProyectoModal
          onClose={() => setShowModal(false)}
          onSave={(data) => createMutation.mutate(data)}
        />
      )}
    </div>
  );
}
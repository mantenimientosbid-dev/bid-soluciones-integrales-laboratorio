import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import { Plus, Pencil, Check, X, AlertCircle } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";

const MAT_STATUS_COLOR = {
  por_pedir: "#6B7280", pedido: "#1E6F92", en_transito: "#7048E8",
  entregado: "#2E9E5B", retrasado: "#E03131",
};
const MAT_STATUS_LABEL = {
  por_pedir: "Por pedir", pedido: "Pedido", en_transito: "En tránsito",
  entregado: "Entregado", retrasado: "Retrasado",
};
const STATUS_OPTS = Object.keys(MAT_STATUS_LABEL);

const INPUT = "w-full border border-gray-200 rounded px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-yellow-300";
const fmt = n => n != null && n !== "" ? `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "—";

const EMPTY = {
  material: "", supplier: "", quantity: "", cost_estimated: "", cost_real: "",
  required_date: "", delivery_date: "", status: "por_pedir", project_id: "", blocks_next_stage: false,
};

export default function OpsMaterials() {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState({ city: "", projectId: "", status: "" });
  const [adding, setAdding] = useState(false);
  const [newForm, setNewForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  const { data: materials = [] } = useQuery({
    queryKey: ["OpMaterial"],
    queryFn: () => base44.entities.OpMaterial.filter({}),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["OpProject"],
    queryFn: () => base44.entities.OpProject.filter({}),
  });

  const projectMap = useMemo(() => {
    const m = {};
    projects.forEach(p => { m[p.id] = p; });
    return m;
  }, [projects]);

  const cities = useMemo(() => {
    const set = new Set();
    projects.forEach(p => p.city && set.add(p.city));
    return Array.from(set).sort();
  }, [projects]);

  const filtered = useMemo(() => {
    return materials.filter(m => {
      const proj = projectMap[m.project_id];
      const cityOk = !filters.city || (proj?.city || "").toLowerCase() === filters.city.toLowerCase();
      const projOk = !filters.projectId || m.project_id === filters.projectId;
      const statusOk = !filters.status || m.status === filters.status;
      return cityOk && projOk && statusOk;
    }).sort((a, b) => (a.required_date || "9999").localeCompare(b.required_date || "9999"));
  }, [materials, projectMap, filters]);

  // KPIs (sobre el conjunto filtrado)
  const kpis = useMemo(() => ({
    por_pedir: filtered.filter(m => m.status === "por_pedir").length,
    en_transito: filtered.filter(m => m.status === "en_transito").length,
    retrasado: filtered.filter(m => m.status === "retrasado").length,
  }), [filtered]);

  function isBlocked(m) {
    return m.blocks_next_stage && m.status !== "entregado";
  }

  async function saveNew() {
    if (!newForm.material) return;
    setSaving(true);
    await base44.entities.OpMaterial.create({
      ...newForm,
      quantity: newForm.quantity ? Number(newForm.quantity) : undefined,
      cost_estimated: newForm.cost_estimated ? Number(newForm.cost_estimated) : undefined,
      cost_real: newForm.cost_real ? Number(newForm.cost_real) : undefined,
    });
    invalidate();
    setAdding(false);
    setNewForm(EMPTY);
    setSaving(false);
  }

  async function saveEdit() {
    setSaving(true);
    await base44.entities.OpMaterial.update(editingId, editForm);
    invalidate();
    setEditingId(null);
    setEditForm({});
    setSaving(false);
  }

  function invalidate() {
    queryClient.invalidateQueries(["OpMaterial"]);
    queryClient.invalidateQueries(["OpProject"]);
  }

  function startEdit(m) {
    setEditingId(m.id);
    setEditForm({ ...m });
  }
  const setE = (k, v) => setEditForm(f => ({ ...f, [k]: v }));
  const setN = (k, v) => setNewForm(f => ({ ...f, [k]: v }));

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto">
        {/* Header */}
        <div className="bg-white border-b border-gray-100 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold" style={{ color: "#013144" }}>Materiales · Vista global</h1>
            <p className="text-sm text-gray-500 mt-0.5">Todos los OpMaterial con filtros por ciudad, proyecto y status.</p>
          </div>
          <button onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
            style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
            <Plus className="w-4 h-4" /> Nuevo material
          </button>
        </div>

        {/* KPIs */}
        <div className="px-6 py-4 flex flex-wrap gap-4">
          <Kpi label="Por pedir" value={kpis.por_pedir} color="#6B7280" />
          <Kpi label="En tránsito" value={kpis.en_transito} color="#7048E8" />
          <Kpi label="Retrasados" value={kpis.retrasado} color="#E03131" />
        </div>

        {/* Filters */}
        <div className="px-6 pb-3 flex flex-wrap gap-3">
          <select value={filters.city} onChange={e => setFilters(f => ({ ...f, city: e.target.value, projectId: "" }))}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300 min-w-[140px]">
            <option value="">Todas las ciudades</option>
            {cities.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={filters.projectId} onChange={e => setFilters(f => ({ ...f, projectId: e.target.value }))}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300 min-w-[200px]">
            <option value="">Todos los proyectos</option>
            {projects
              .filter(p => !filters.city || (p.city || "").toLowerCase() === filters.city.toLowerCase())
              .map(p => <option key={p.id} value={p.id}>{p.title}{p.city ? ` · ${p.city}` : ""}</option>)}
          </select>
          <select value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
            className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300 min-w-[140px]">
            <option value="">Todos los status</option>
            {STATUS_OPTS.map(s => <option key={s} value={s}>{MAT_STATUS_LABEL[s]}</option>)}
          </select>
          <span className="self-center text-xs text-gray-400 ml-auto">{filtered.length} resultado(s)</span>
        </div>

        {/* Table */}
        <div className="px-6 pb-8">
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-3 py-3 font-semibold">Material</th>
                    <th className="text-left px-3 py-3 font-semibold">Proveedor</th>
                    <th className="text-right px-3 py-3 font-semibold">Cant.</th>
                    <th className="text-right px-3 py-3 font-semibold">Est.</th>
                    <th className="text-right px-3 py-3 font-semibold">Real</th>
                    <th className="text-left px-3 py-3 font-semibold">Req.</th>
                    <th className="text-left px-3 py-3 font-semibold">Entrega</th>
                    <th className="text-left px-3 py-3 font-semibold">Status</th>
                    <th className="text-left px-3 py-3 font-semibold">Proyecto</th>
                    <th className="text-center px-2 py-3 font-semibold">Bloq.</th>
                    <th className="px-2 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {adding && (
                    <NewRow form={newForm} set={setN} projects={projects} city={filters.city} onCancel={() => { setAdding(false); setNewForm(EMPTY); }} onSave={saveNew} saving={saving} />
                  )}
                  {filtered.length === 0 && !adding ? (
                    <tr><td colSpan={11} className="text-center py-10 text-gray-400">Sin materiales que mostrar.</td></tr>
                  ) : filtered.map(m => {
                    const proj = projectMap[m.project_id];
                    const blocked = isBlocked(m);
                    return editingId === m.id ? (
                      <EditRow key={m.id} form={editForm} set={setE} projects={projects}
                        onCancel={() => { setEditingId(null); setEditForm({}); }}
                        onSave={saveEdit} saving={saving} />
                    ) : (
                      <tr key={m.id}
                        className="border-t border-gray-50 hover:bg-gray-50 transition-colors"
                        style={blocked ? { backgroundColor: "#F3EDFE" } : {}}>
                        <td className="px-3 py-2.5 font-medium text-gray-800">{m.material || "—"}</td>
                        <td className="px-3 py-2.5 text-gray-500">{m.supplier || "—"}</td>
                        <td className="px-3 py-2.5 text-right text-gray-500">{m.quantity ?? "—"}</td>
                        <td className="px-3 py-2.5 text-right text-gray-500">{fmt(m.cost_estimated)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold" style={{ color: "#013144" }}>{fmt(m.cost_real)}</td>
                        <td className="px-3 py-2.5 text-gray-500 text-xs">{formatearFecha(m.required_date)}</td>
                        <td className="px-3 py-2.5 text-gray-500 text-xs">{formatearFecha(m.delivery_date)}</td>
                        <td className="px-3 py-2.5">
                          <span className="px-2 py-0.5 rounded text-xs font-bold"
                            style={{ backgroundColor: MAT_STATUS_COLOR[m.status] || "#6B7280", color: "#fff" }}>
                            {MAT_STATUS_LABEL[m.status] || m.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-gray-600 text-xs">{proj?.title || "—"}</td>
                        <td className="px-2 py-2.5 text-center">
                          {blocked ? (
                            <span title="Bloquea siguiente etapa" className="inline-flex items-center justify-center">
                              <AlertCircle className="w-4 h-4" style={{ color: "#7048E8" }} />
                            </span>
                          ) : m.blocks_next_stage ? (
                            <span className="text-gray-300 text-xs">✓</span>
                          ) : "—"}
                        </td>
                        <td className="px-2 py-2.5">
                          <button onClick={() => startEdit(m)} className="p-1.5 rounded hover:bg-gray-100 transition-colors">
                            <Pencil className="w-3.5 h-3.5 text-gray-400" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <p className="mt-3 text-xs text-gray-400 flex items-center gap-1.5">
            <span className="w-3 h-3 rounded" style={{ backgroundColor: "#7048E8" }} />
            Filas moradas = material bloquea la siguiente etapa y aún no está entregado.
          </p>
        </div>
      </main>
    </div>
  );
}

function Kpi({ label, value, color }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-3 flex flex-col gap-0.5"
      style={{ borderLeft: `4px solid ${color}` }}>
      <span className="text-xs text-gray-500 font-semibold uppercase tracking-wide">{label}</span>
      <span className="text-2xl font-bold" style={{ color: "#013144" }}>{value}</span>
    </div>
  );
}

function ProjectSelect({ value, onChange, projects, city }) {
  const filtered = projects.filter(p => !city || (p.city || "").toLowerCase() === city.toLowerCase());
  return (
    <select value={value || ""} onChange={e => onChange(e.target.value)} className={INPUT}>
      <option value="">Sin proyecto</option>
      {filtered.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
    </select>
  );
}

function NewRow({ form, set, projects, city, onCancel, onSave, saving }) {
  return (
    <tr className="border-t-2 border-yellow-300 bg-yellow-50/40">
      <td className="px-3 py-2"><input className={INPUT} value={form.material} onChange={e => set("material", e.target.value)} /></td>
      <td className="px-3 py-2"><input className={INPUT} value={form.supplier} onChange={e => set("supplier", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="number" className={INPUT} value={form.quantity} onChange={e => set("quantity", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="number" className={INPUT} value={form.cost_estimated} onChange={e => set("cost_estimated", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="number" className={INPUT} value={form.cost_real} onChange={e => set("cost_real", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="date" className={INPUT} value={form.required_date} onChange={e => set("required_date", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="date" className={INPUT} value={form.delivery_date} onChange={e => set("delivery_date", e.target.value)} /></td>
      <td className="px-3 py-2">
        <select className={INPUT} value={form.status} onChange={e => set("status", e.target.value)}>
          {STATUS_OPTS.map(s => <option key={s} value={s}>{MAT_STATUS_LABEL[s]}</option>)}
        </select>
      </td>
      <td className="px-3 py-2"><ProjectSelect value={form.project_id} onChange={v => set("project_id", v)} projects={projects} city={city} /></td>
      <td className="px-2 py-2 text-center">
        <input type="checkbox" checked={!!form.blocks_next_stage} onChange={e => set("blocks_next_stage", e.target.checked)} />
      </td>
      <td className="px-2 py-2">
        <div className="flex gap-1">
          <button onClick={onSave} disabled={saving} className="p-1 rounded hover:bg-green-100 transition-colors">
            <Check className="w-4 h-4 text-green-600" />
          </button>
          <button onClick={onCancel} className="p-1 rounded hover:bg-red-100 transition-colors">
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>
      </td>
    </tr>
  );
}

function EditRow({ form, set, projects, onCancel, onSave, saving }) {
  return (
    <tr className="border-t-2 border-yellow-300 bg-yellow-50/40">
      <td className="px-3 py-2"><input className={INPUT} value={form.material || ""} onChange={e => set("material", e.target.value)} /></td>
      <td className="px-3 py-2"><input className={INPUT} value={form.supplier || ""} onChange={e => set("supplier", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="number" className={INPUT} value={form.quantity ?? ""} onChange={e => set("quantity", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="number" className={INPUT} value={form.cost_estimated ?? ""} onChange={e => set("cost_estimated", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="number" className={INPUT} value={form.cost_real ?? ""} onChange={e => set("cost_real", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="date" className={INPUT} value={form.required_date || ""} onChange={e => set("required_date", e.target.value)} /></td>
      <td className="px-3 py-2"><input type="date" className={INPUT} value={form.delivery_date || ""} onChange={e => set("delivery_date", e.target.value)} /></td>
      <td className="px-3 py-2">
        <select className={INPUT} value={form.status || "por_pedir"} onChange={e => set("status", e.target.value)}>
          {STATUS_OPTS.map(s => <option key={s} value={s}>{MAT_STATUS_LABEL[s]}</option>)}
        </select>
      </td>
      <td className="px-3 py-2"><ProjectSelect value={form.project_id} onChange={v => set("project_id", v)} projects={projects} /></td>
      <td className="px-2 py-2 text-center">
        <input type="checkbox" checked={!!form.blocks_next_stage} onChange={e => set("blocks_next_stage", e.target.checked)} />
      </td>
      <td className="px-2 py-2">
        <div className="flex gap-1">
          <button onClick={onSave} disabled={saving} className="p-1 rounded hover:bg-green-100 transition-colors">
            <Check className="w-4 h-4 text-green-600" />
          </button>
          <button onClick={onCancel} className="p-1 rounded hover:bg-red-100 transition-colors">
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>
      </td>
    </tr>
  );
}
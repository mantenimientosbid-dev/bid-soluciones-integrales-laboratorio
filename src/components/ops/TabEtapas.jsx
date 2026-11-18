import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Plus, Pencil, Check, X } from "lucide-react";
import { formatearFecha } from "./fechaUtils";

const STATUS_COLOR = {
  programado: "#1E6F92", en_tiempo: "#2E9E5B", riesgo: "#FFCC16",
  retraso_menor: "#F08C00", retraso_critico: "#E03131",
  espera_material: "#7048E8", finalizado: "#868E96",
};
const STATUS_OPTS = Object.keys(STATUS_COLOR);

const EMPTY_STAGE = {
  name: "", status: "programado", progress: 0, responsible_bider_id: "",
  start_date: "", end_date: "", hours_estimated: "", cost_estimated: "", priority: "media",
};

export default function TabEtapas({ projectId, stages, onRefresh }) {
  const sorted = [...stages].sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [adding, setAdding] = useState(false);
  const [newForm, setNewForm] = useState(EMPTY_STAGE);
  const [saving, setSaving] = useState(false);

  function startEdit(stage) {
    setEditingId(stage.id);
    setEditForm({ ...stage });
  }
  function cancelEdit() { setEditingId(null); setEditForm({}); }

  async function saveEdit() {
    setSaving(true);
    await base44.entities.OpStage.update(editingId, editForm);
    onRefresh();
    setEditingId(null);
    setSaving(false);
  }

  async function saveNew() {
    if (!newForm.name) return;
    setSaving(true);
    await base44.entities.OpStage.create({ ...newForm, project_id: projectId, order_index: sorted.length });
    onRefresh();
    setAdding(false);
    setNewForm(EMPTY_STAGE);
    setSaving(false);
  }

  const setE = (k, v) => setEditForm(f => ({ ...f, [k]: v }));
  const setN = (k, v) => setNewForm(f => ({ ...f, [k]: v }));

  return (
    <div className="pb-8">
      <div className="flex justify-between items-center mb-4">
        <h2 className="font-bold text-sm text-gray-500 uppercase tracking-wide">
          {sorted.length} etapa(s)
        </h2>
        <button
          onClick={() => setAdding(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors"
          style={{ backgroundColor: "#FFCC16", color: "#013144" }}
        >
          <Plus className="w-4 h-4" /> Nueva etapa
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {/* New stage row */}
        {adding && (
          <StageForm
            form={newForm} set={setN}
            onSave={saveNew} onCancel={() => { setAdding(false); setNewForm(EMPTY_STAGE); }}
            saving={saving} isNew
          />
        )}

        {sorted.map(stage => (
          editingId === stage.id ? (
            <StageForm
              key={stage.id} form={editForm} set={setE}
              onSave={saveEdit} onCancel={cancelEdit}
              saving={saving}
            />
          ) : (
            <StageCard key={stage.id} stage={stage} onEdit={() => startEdit(stage)} />
          )
        ))}

        {sorted.length === 0 && !adding && (
          <p className="text-sm text-gray-400 py-4">No hay etapas. Agrega la primera.</p>
        )}
      </div>
    </div>
  );
}

function StageCard({ stage, onEdit }) {
  const bg = STATUS_COLOR[stage.status] || "#868E96";
  const isLight = stage.status === "riesgo";
  const pct = Math.min(100, Math.max(0, stage.progress || 0));

  return (
    <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex flex-wrap items-center gap-4 shadow-sm">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-sm" style={{ color: "#013144" }}>{stage.name}</span>
          <span className="px-2 py-0.5 rounded text-xs font-bold"
            style={{ backgroundColor: bg, color: isLight ? "#013144" : "#fff" }}>
            {stage.status}
          </span>
        </div>
        <div className="flex gap-4 text-xs text-gray-400 mt-1 flex-wrap">
          {stage.responsible_bider_id && <span>Resp: {stage.responsible_bider_id}</span>}
          {stage.start_date && <span>{formatearFecha(stage.start_date)} → {formatearFecha(stage.end_date)}</span>}
        </div>
        <div className="flex items-center gap-2 mt-2 max-w-xs">
          <div className="flex-1 bg-gray-200 rounded-full h-1.5">
            <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: "#013144" }} />
          </div>
          <span className="text-xs text-gray-500">{pct}%</span>
        </div>
      </div>
      <button onClick={onEdit} className="p-1.5 rounded hover:bg-gray-100 transition-colors">
        <Pencil className="w-4 h-4 text-gray-400" />
      </button>
    </div>
  );
}

function StageForm({ form, set, onSave, onCancel, saving, isNew }) {
  return (
    <div className="bg-white rounded-xl border-2 border-yellow-300 px-4 py-4 shadow-sm">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Nombre *">
          <input className={INPUT} value={form.name || ""} onChange={e => set("name", e.target.value)} />
        </Field>
        <Field label="Status">
          <select className={INPUT} value={form.status || "programado"} onChange={e => set("status", e.target.value)}>
            {STATUS_OPTS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Avance (%)">
          <input type="number" min={0} max={100} className={INPUT} value={form.progress || 0}
            onChange={e => set("progress", Number(e.target.value))} />
        </Field>
        <Field label="Responsable (ID Bider)">
          <input className={INPUT} value={form.responsible_bider_id || ""} onChange={e => set("responsible_bider_id", e.target.value)} />
        </Field>
        <Field label="Inicio">
          <input type="date" className={INPUT} value={form.start_date || ""} onChange={e => set("start_date", e.target.value)} />
        </Field>
        <Field label="Fin">
          <input type="date" className={INPUT} value={form.end_date || ""} onChange={e => set("end_date", e.target.value)} />
        </Field>
        <Field label="Horas estimadas">
          <input type="number" className={INPUT} value={form.hours_estimated || ""} onChange={e => set("hours_estimated", Number(e.target.value))} />
        </Field>
        <Field label="Costo estimado ($)">
          <input type="number" className={INPUT} value={form.cost_estimated || ""} onChange={e => set("cost_estimated", Number(e.target.value))} />
        </Field>
      </div>
      <div className="flex justify-end gap-2 mt-3">
        <button onClick={onCancel} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-500 hover:bg-gray-100 transition-colors">
          <X className="w-3.5 h-3.5" /> Cancelar
        </button>
        <button onClick={onSave} disabled={saving} className="flex items-center gap-1 px-4 py-1.5 rounded-lg text-sm font-bold transition-colors"
          style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
          <Check className="w-3.5 h-3.5" /> {saving ? "Guardando..." : (isNew ? "Crear" : "Guardar")}
        </button>
      </div>
    </div>
  );
}

const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
const Field = ({ label, children }) => (
  <div>
    <label className="block text-xs font-semibold text-gray-500 mb-1">{label}</label>
    {children}
  </div>
);
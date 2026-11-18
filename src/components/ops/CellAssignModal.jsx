import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { X, Plus, Trash2, Loader2, AlertTriangle } from "lucide-react";
import { formatearFecha } from "./fechaUtils";
import { STATUS_COLOR, STATUS_LABEL } from "./opsResourcesUtils";

const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300";

export default function CellAssignModal({ tech, date, assigns, projectStatusMap, onClose }) {
  const queryClient = useQueryClient();
  const [projects, setProjects] = useState([]);
  const [rates, setRates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [projectId, setProjectId] = useState("");
  const [shift, setShift] = useState("jornada_completa");
  const [hours, setHours] = useState(8);
  const [costDay, setCostDay] = useState("");
  const [costHalf, setCostHalf] = useState("");
  const [manualMode, setManualMode] = useState(false);
  const [editDate, setEditDate] = useState(date);

  useEffect(() => {
    (async () => {
      try {
        const [projs, allRates] = await Promise.all([
          base44.entities.OpProject.filter({}),
          base44.entities.OpBiderRate.filter({ active: true }),
        ]);
        setProjects(projs);
        setRates(allRates);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const currentRate = useMemo(() => {
    if (!tech?.id) return null;
    const biderRates = rates
      .filter(r => r.technician_id === tech.id && r.active)
      .filter(r => !r.effective_from || r.effective_from <= editDate)
      .sort((a, b) => (b.effective_from || "").localeCompare(a.effective_from || ""));
    return biderRates[0] || null;
  }, [tech, editDate, rates]);

  const computedCost = useMemo(() => {
    if (!currentRate) return null;
    if (shift === "jornada_completa") return currentRate.rate_day;
    if (shift === "media_jornada") return currentRate.rate_half_day;
    const dayRate = currentRate.rate_day || 0;
    return dayRate > 0 ? (dayRate / 8) * (Number(hours) || 0) : null;
  }, [currentRate, shift, hours]);

  useEffect(() => {
    if (!tech?.id) { setCostDay(""); setCostHalf(""); return; }
    setCostDay(currentRate?.rate_day != null ? String(currentRate.rate_day) : "");
    setCostHalf(currentRate?.rate_half_day != null ? String(currentRate.rate_half_day) : "");
  }, [tech, currentRate]);

  const effectiveCostDay = manualMode && costDay !== "" ? Number(costDay) : computedCost;
  const effectiveCost = shift === "jornada_completa"
    ? effectiveCostDay
    : (manualMode && costHalf !== "" ? Number(costHalf) : computedCost);

  function handleShiftChange(value) {
    setShift(value);
    if (value === "media_jornada") setHours(4);
    else if (value === "jornada_completa") setHours(8);
  }

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["OpAssignment"] });
  }

  async function handleSave() {
    if (!projectId || !editDate) return;
    setSaving(true);
    try {
      const cost = effectiveCost;
      const proj = projects.find(p => p.id === projectId);

      // Sync rate if manual or no rate
      if ((manualMode || !currentRate) && costDay !== "") {
        const existingActive = rates.find(r => r.technician_id === tech.id && r.active);
        const payload = {
          technician_id: tech.id,
          rate_day: Number(costDay),
          rate_half_day: costHalf !== "" ? Number(costHalf) : undefined,
          effective_from: editDate,
          active: true,
        };
        if (existingActive) {
          await base44.entities.OpBiderRate.update(existingActive.id, payload);
        } else {
          await base44.entities.OpBiderRate.create(payload);
        }
      }

      const newAssign = await base44.entities.OpAssignment.create({
        project_id: projectId,
        technician_id: tech.id,
        technician_name: tech.name || "",
        date: editDate,
        shift,
        hours: Number(hours) || undefined,
        rate_day: cost ?? undefined,
        cost_day: cost ?? undefined,
        is_conflict: false,
      });

      // Check conflicts
      const sameDay = await base44.entities.OpAssignment.filter({ technician_id: tech.id, date: editDate });
      const others = sameDay.filter(a => a.id !== newAssign.id);
      if (others.length > 0) {
        await base44.entities.OpAssignment.update(newAssign.id, { is_conflict: true });
        await Promise.all(others.map(o => base44.entities.OpAssignment.update(o.id, { is_conflict: true })));
        await base44.entities.OpAlert.create({
          type: "bider_doble",
          severity: "warning",
          technician_id: tech.id,
          project_id: projectId,
          title: "Técnico asignado a 2 proyectos",
          resolved: false,
        });
      }

      setShowForm(false);
      setProjectId("");
      refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(assignId) {
    if (!confirm("¿Eliminar esta asignación?")) return;
    await base44.entities.OpAssignment.delete(assignId);
    refresh();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="font-bold text-base" style={{ color: "#013144" }}>{tech?.name || "Técnico"}</h2>
            <p className="text-xs text-gray-400">{formatearFecha(editDate)} · {assigns.length} asignación(es)</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {/* Existing assignments */}
        <div className="px-6 py-4 space-y-2 overflow-y-auto flex-1">
          {assigns.length === 0 && !showForm && (
            <p className="text-center text-sm text-gray-400 py-6">Sin asignaciones este día</p>
          )}
          {assigns.map(a => {
            const proj = projectStatusMap[a.project_id];
            const color = proj?.status ? STATUS_COLOR[proj.status] : "#868E96";
            return (
              <div key={a.id} className="border border-gray-100 rounded-lg px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-gray-800 truncate">
                    {proj?.title || "Sin proyecto"}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="px-2 py-0.5 rounded text-xs font-bold"
                      style={{ backgroundColor: color, color: proj?.status === "riesgo" ? "#013144" : "#fff" }}>
                      {proj?.status ? STATUS_LABEL[proj.status] : "?"}
                    </span>
                    <button onClick={() => handleDelete(a.id)}
                      className="p-1 rounded hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex gap-3 text-xs text-gray-500 mt-1.5">
                  <span>Turno: {a.shift === "jornada_completa" ? "Jornada completa" : a.shift === "media_jornada" ? "Media jornada" : "Día especial"}</span>
                  {a.hours != null && <span>· {a.hours}h</span>}
                  {a.cost_day != null && <span>· ${Number(a.cost_day).toLocaleString("es-MX")}</span>}
                </div>
                {a.is_conflict && (
                  <div className="flex items-center gap-1 mt-2 text-xs text-red-500 font-semibold">
                    <AlertTriangle className="w-3 h-3" /> Conflicto de doble asignación
                  </div>
                )}
              </div>
            );
          })}

          {/* Add form */}
          {showForm && (
            <div className="border-2 border-yellow-300 rounded-lg p-3 space-y-3 mt-2">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Proyecto *</label>
                <select value={projectId} onChange={e => setProjectId(e.target.value)} className={INPUT}>
                  <option value="">Seleccionar...</option>
                  {projects.map(p => (
                    <option key={p.id} value={p.id}>{p.title || "Sin título"}{p.client_name ? ` · ${p.client_name}` : ""}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Fecha</label>
                <input type="date" value={editDate} onChange={e => setEditDate(e.target.value)} className={INPUT} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Turno</label>
                  <select value={shift} onChange={e => handleShiftChange(e.target.value)} className={INPUT}>
                    <option value="jornada_completa">Jornada completa (8h)</option>
                    <option value="media_jornada">Media jornada (4h)</option>
                    <option value="dia_especial">Día especial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Horas</label>
                  <input type="number" min={0} value={hours} onChange={e => setHours(e.target.value)} className={INPUT} disabled={shift !== "dia_especial"} />
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg px-3 py-2 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    {manualMode ? "Costo editable" : "Costo calculado"}
                  </span>
                  <span className="font-bold text-sm" style={{ color: "#013144" }}>
                    {effectiveCost != null ? `$${Number(effectiveCost).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "Sin tarifa"}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={manualMode} onChange={e => setManualMode(e.target.checked)} />
                  Editar costo manualmente
                </label>
                {manualMode && (
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" min={0} value={costDay} onChange={e => setCostDay(e.target.value)} placeholder="Día completo" className={INPUT} />
                    <input type="number" min={0} value={costHalf} onChange={e => setCostHalf(e.target.value)} placeholder="Medio día" className={INPUT} />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button onClick={() => setShowForm(false)} className="px-3 py-1.5 rounded-lg text-xs text-gray-600 hover:bg-gray-100 transition-colors">
                  Cancelar
                </button>
                <button onClick={handleSave} disabled={saving || !projectId || effectiveCost == null}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                  style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
                  {saving ? "Guardando..." : "Asignar"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {!showForm && (
          <div className="px-6 py-3 border-t border-gray-100 shrink-0">
            <button onClick={() => setShowForm(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-colors"
              style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
              <Plus className="w-4 h-4" />
              {assigns.length > 0 ? "Agregar otra asignación" : "Agregar asignación"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
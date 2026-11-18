import React, { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, ClipboardList } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300";

export default function AssignBiderModal({ projectId, onClose, onSaved }) {
  const { toast } = useToast();
  const [technicians, setTechnicians] = useState([]);
  const [rates, setRates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assigned, setAssigned] = useState(false);
  const [genOT, setGenOT] = useState(false);

  const [technicianId, setTechnicianId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [shift, setShift] = useState("jornada_completa");
  const [hours, setHours] = useState(8);

  function handleShiftChange(value) {
    setShift(value);
    if (value === "media_jornada") setHours(4);
    else if (value === "jornada_completa") setHours(8);
    // dia_especial: el usuario captura las horas manualmente
  }
  const [costDay, setCostDay] = useState("");
  const [costHalf, setCostHalf] = useState("");
  const [manualMode, setManualMode] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [techs, allRates] = await Promise.all([
          base44.entities.Technician.filter({ active: true }),
          base44.entities.OpBiderRate.filter({ active: true }),
        ]);
        setTechnicians(techs);
        setRates(allRates);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const selectedTech = technicians.find(t => t.id === technicianId);

  // Tarifa vigente para el bider y fecha elegidos
  const currentRate = useMemo(() => {
    if (!technicianId) return null;
    const techRates = rates
      .filter(r => r.technician_id === technicianId && r.active)
      .filter(r => !r.effective_from || r.effective_from <= date)
      .sort((a, b) => (b.effective_from || "").localeCompare(a.effective_from || ""));
    return techRates[0] || null;
  }, [technicianId, date, rates]);

  const computedCost = useMemo(() => {
    if (!currentRate) return null;
    if (shift === "jornada_completa") return currentRate.rate_day;
    if (shift === "media_jornada") return currentRate.rate_half_day;
    // dia_especial: prorrateo por horas sobre tarifa de día completo
    const dayRate = currentRate.rate_day || 0;
    return dayRate > 0 ? (dayRate / 8) * (Number(hours) || 0) : null;
  }, [currentRate, shift, hours]);

  // Cuando cambia el bider o la tarifa vigente, precarga los campos editables
  useEffect(() => {
    if (!technicianId) {
      setCostDay("");
      setCostHalf("");
      return;
    }
    setCostDay(currentRate?.rate_day != null ? String(currentRate.rate_day) : "");
    setCostHalf(currentRate?.rate_half_day != null ? String(currentRate.rate_half_day) : "");
  }, [technicianId, currentRate]);

  const effectiveCostDay = manualMode && costDay !== "" ? Number(costDay) : computedCost;
  const effectiveCost = shift === "jornada_completa"
    ? effectiveCostDay
    : (manualMode && costHalf !== "" ? Number(costHalf) : computedCost);

  async function handleSave() {
    if (!technicianId || !date) return;
    setSaving(true);
    try {
      const tech = selectedTech;
      const cost = effectiveCost;

      // Si el usuario editó manualmente o no había tarifa vigente, sincroniza OpBiderRate
      if ((manualMode || !currentRate) && costDay !== "") {
        const existingActive = rates.find(r => r.technician_id === technicianId && r.active);
        const payload = {
          technician_id: technicianId,
          rate_day: Number(costDay),
          rate_half_day: costHalf !== "" ? Number(costHalf) : undefined,
          effective_from: date,
          active: true,
        };
        if (existingActive) {
          await base44.entities.OpBiderRate.update(existingActive.id, payload);
        } else {
          await base44.entities.OpBiderRate.create(payload);
        }
      }

      // 1. Crear nueva asignación
      const newAssign = await base44.entities.OpAssignment.create({
        project_id: projectId,
        technician_id: technicianId,
        technician_name: tech?.name || "",
        date,
        shift,
        hours: Number(hours) || undefined,
        rate_day: cost ?? undefined,
        cost_day: cost ?? undefined,
        is_conflict: false,
      });

      // 2. Revisar conflictos: mismo bider, misma fecha, otro proyecto o mismo proyecto
      const sameDay = await base44.entities.OpAssignment.filter({ technician_id: technicianId, date });
      const others = sameDay.filter(a => a.id !== newAssign.id);
      if (others.length > 0) {
        // Marcar ambas como conflicto
        await base44.entities.OpAssignment.update(newAssign.id, { is_conflict: true });
        await Promise.all(others.map(o => base44.entities.OpAssignment.update(o.id, { is_conflict: true })));
        // Crear alerta
        await base44.entities.OpAlert.create({
          type: "bider_doble",
          severity: "warning",
          technician_id: technicianId,
          project_id: projectId,
          title: "Técnico asignado a 2 proyectos",
          resolved: false,
        });
      }

      // 3. Sincronizar orden: si el proyecto tiene orden ligada sin técnico, asignar este técnico
      try {
        const proj = await base44.entities.OpProject.get(projectId);
        if (proj?.order_id) {
          const ord = await base44.entities.ServiceOrder.get(proj.order_id);
          if (ord && !ord.technician_id) {
            await base44.entities.ServiceOrder.update(ord.id, {
              technician_id: technicianId,
              technician_name: tech?.name || ord.technician_name || "",
            });
          }
        }
      } catch (_) { /* sincronía de orden: no bloquear la asignación */ }

      onSaved();
      setAssigned(true);
    } finally {
      setSaving(false);
    }
  }

  const generarOT = async () => {
    setGenOT(true);
    try {
      const r = await base44.functions.invoke("generarOrdenTrabajo", { project_id: projectId });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      const w = window.open("", "_blank");
      if (w) {
        const fname = (d.file_name || "orden-trabajo").replace(/\.pdf$/i, "");
        w.document.open();
        w.document.write(d.html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},400)}<\/script>`);
        w.document.close();
      }
    } catch (e) {
      toast({ title: "Error al generar OT", description: e?.message || String(e), variant: "destructive" });
    } finally { setGenOT(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="font-bold text-base" style={{ color: "#013144" }}>{assigned ? "Técnico asignado" : "Asignar técnico"}</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 transition-colors">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {loading ? (
          <div className="px-6 py-12 flex items-center justify-center text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : (
          <div className="px-6 py-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Técnico *</label>
              <select value={technicianId} onChange={e => setTechnicianId(e.target.value)} className={INPUT}>
                <option value="">Seleccionar...</option>
                {technicians.map(t => (
                  <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ""}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Fecha *</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} className={INPUT} />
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
                <input
                  type="number"
                  min={0}
                  value={hours}
                  onChange={e => setHours(e.target.value)}
                  className={INPUT}
                  disabled={shift !== "dia_especial"}
                />
                {shift !== "dia_especial" && (
                  <p className="text-[10px] text-gray-400 mt-1">Se calcula automáticamente según el turno</p>
                )}
                {shift === "dia_especial" && (
                  <p className="text-[10px] text-amber-600 mt-1">Captura las horas del día especial</p>
                )}
              </div>
            </div>

            {/* Costos editables */}
            <div className="bg-gray-50 rounded-lg px-4 py-3 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                  {manualMode ? "Costo editable" : "Costo calculado"}
                </span>
                <span className="font-bold text-base" style={{ color: "#013144" }}>
                  {effectiveCost != null
                    ? `$${Number(effectiveCost).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`
                    : "Sin tarifa"}
                </span>
              </div>

              <label className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={manualMode}
                  onChange={e => setManualMode(e.target.checked)}
                />
                Editar costo manualmente (guarda la tarifa en OpBiderRate)
              </label>

              {manualMode && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Costo día completo</label>
                    <input
                      type="number"
                      min={0}
                      value={costDay}
                      onChange={e => setCostDay(e.target.value)}
                      placeholder="0.00"
                      className={INPUT}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Costo medio día</label>
                    <input
                      type="number"
                      min={0}
                      value={costHalf}
                      onChange={e => setCostHalf(e.target.value)}
                      placeholder="0.00"
                      className={INPUT}
                    />
                  </div>
                </div>
              )}
            </div>
            {technicianId && !currentRate && !manualMode && (
              <p className="text-xs text-amber-600 -mt-1">
                ⚠ No se encontró tarifa vigente (OpBiderRate active). Activa "Editar costo manualmente" para capturarla.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors">
                {assigned ? "Cerrar" : "Cancelar"}
              </button>
              {!assigned ? (
                <button onClick={handleSave} disabled={saving || !technicianId || effectiveCost == null}
                  className="px-5 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50"
                  style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
                  {saving ? "Asignando..." : "Asignar"}
                </button>
              ) : (
                <button onClick={generarOT} disabled={genOT}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50 border-2"
                  style={{ borderColor: "#013144", color: "#013144" }}>
                  {genOT ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />}
                  {genOT ? "Generando..." : "Generar orden de trabajo"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
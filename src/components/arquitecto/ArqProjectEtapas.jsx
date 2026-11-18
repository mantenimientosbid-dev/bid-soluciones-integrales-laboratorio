import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Plus, X, Loader2, ChevronRight, UserPlus, RefreshCw } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import AudioNoteButton from "./AudioNoteButton";
import EtapaDesgloseModal from "./EtapaDesgloseModal";
import AsignarBiderEtapaModal from "./AsignarBiderEtapaModal";

const BID_NAVY = "#013144";
const STATUS_COLOR = {
  programado: "#1E6F92", en_tiempo: "#2E9E5B", riesgo: "#FFCC16",
  retraso_menor: "#F08C00", retraso_critico: "#E03131",
  espera_material: "#7048E8", finalizado: "#868E96",
};
const STATUS_OPTS = Object.keys(STATUS_COLOR);
const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300";

const EMPTY = { name: "", status: "programado", progress: 0, responsible_technician_id: "", start_date: "", end_date: "", hours_estimated: "", cost_estimated: "", priority: "media" };

// Sección ETAPAS del arquitecto. Reusa la gestión de etapas (OpStage) vía arqSaveStage.
// Ahora también muestra los BIDERS asignados a cada etapa (OpAssignment con stage_id)
// y permite asignar por etapa (reusa arqAssignBider con stage_id + firma+historial).
// Muestra la comparación real vs planeado (real_vs_planned_days) al completar etapas.
// Si hay etapas retrasadas, ofrece emitir una nueva versión del cronograma firmado.
export default function ArqProjectEtapas({ projectId, stages = [], assignments = [], technicians = [], notas = [], onRefresh, work }) {
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [selStage, setSelStage] = useState(null);
  const [assignStage, setAssignStage] = useState(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const sorted = [...stages].sort((a, b) => (a.order_index || 0) - (b.order_index || 0));

  // Indexar asignaciones por stage_id
  const assignsByStage = {};
  for (const a of (assignments || [])) {
    if (a.stage_id) {
      (assignsByStage[a.stage_id] = assignsByStage[a.stage_id] || []).push(a);
    }
  }
  const techById = {};
  for (const t of (technicians || [])) { techById[t.id] = t; }
  const hasDelayed = sorted.some(s => s.status === "retraso_menor" || s.status === "retraso_critico");

  async function save() {
    if (!form.name) return;
    setSaving(true);
    try {
      const r = await base44.functions.invoke("arqSaveStage", { project_id: projectId, stage: form });
      const res = r?.data ?? r;
      if (res?.error) throw new Error(res.error);
      toast({ title: "Etapa agregada" });
      setAdding(false); setForm(EMPTY); onRefresh();
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(false); }
  }

  async function emitirNuevaVersion() {
    if (!confirm("¿Emitir una nueva versión del cronograma? La versión actual quedará como reemplazada y deberás firmarla de nuevo para enviarla al cliente.")) return;
    try {
      const docs = await base44.entities.DocumentoProyecto.filter({ project_id: projectId, doc_type: "cronograma" });
      const vigente = (docs || []).find(d => d.cronograma_status === "vigente") || (docs || []).find(d => d.cronograma_status === "firmado_bid");
      if (!vigente) { alert("No hay cronograma vigente para reemplazar."); return; }
      const r = await base44.functions.invoke("reemplazarCronograma", { document_id: vigente.id });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      toast({ title: "Nueva versión generada", description: `Cronograma v${d.cronograma_version} en borrador. Fírmalo para enviarlo al cliente.` });
      onRefresh();
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-bold text-sm" style={{ color: BID_NAVY }}>{sorted.length} etapa(s)</h3>
        <div className="flex items-center gap-2">
          {hasDelayed && (
            <button onClick={emitirNuevaVersion} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
              style={{ backgroundColor: "#FFF6D6", color: "#C98A00", border: "1px solid #FFCC16" }}>
              <RefreshCw className="w-4 h-4" /> Nueva versión cronograma
            </button>
          )}
          <button onClick={() => setAdding(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
            style={{ backgroundColor: "#FFCC16", color: BID_NAVY }}>
            <Plus className="w-4 h-4" /> Nueva etapa
          </button>
        </div>
      </div>

      {adding && (
        <div className="bg-white rounded-xl border-2 border-yellow-300 px-4 py-4 mb-3 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Nombre *</label>
              <input className={INPUT} value={form.name} onChange={e => set("name", e.target.value)} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Estado</label>
              <select className={INPUT} value={form.status} onChange={e => set("status", e.target.value)}>
                {STATUS_OPTS.map(s => <option key={s} value={s}>{s}</option>)}</select></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Avance (%)</label>
              <input type="number" min={0} max={100} className={INPUT} value={form.progress} onChange={e => set("progress", Number(e.target.value))} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Responsable (ID técnico)</label>
              <input className={INPUT} value={form.responsible_technician_id} onChange={e => set("responsible_technician_id", e.target.value)} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Inicio</label>
              <input type="date" className={INPUT} value={form.start_date} onChange={e => set("start_date", e.target.value)} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Fin</label>
              <input type="date" className={INPUT} value={form.end_date} onChange={e => set("end_date", e.target.value)} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Horas estimadas</label>
              <input type="number" className={INPUT} value={form.hours_estimated} onChange={e => set("hours_estimated", e.target.value)} /></div>
            <div><label className="block text-xs font-semibold text-gray-500 mb-1">Costo estimado ($)</label>
              <input type="number" className={INPUT} value={form.cost_estimated} onChange={e => set("cost_estimated", e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2 mt-3">
            <button onClick={() => { setAdding(false); setForm(EMPTY); }} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm text-gray-500 hover:bg-gray-100">
              <X className="w-3.5 h-3.5" /> Cancelar</button>
            <button onClick={save} disabled={saving} className="flex items-center gap-1 px-4 py-1.5 rounded-lg text-sm font-bold disabled:opacity-60"
              style={{ backgroundColor: BID_NAVY, color: "#FFCC16" }}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} {saving ? "Guardando..." : "Crear etapa"}</button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {sorted.length === 0 && !adding && <p className="text-sm text-gray-400 py-4">No hay etapas. Agrega la primera.</p>}
        {sorted.map((s, i) => {
          const bg = STATUS_COLOR[s.status] || "#868E96";
          const pct = Math.min(100, Math.max(0, s.progress || 0));
          const stageAssigns = assignsByStage[s.id] || [];
          return (
            <div key={s.id} className="bg-white rounded-xl border border-gray-100 px-4 py-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <button onClick={() => setSelStage(s)} className="flex flex-wrap items-center gap-3 flex-1 min-w-0 text-left">
                  <span className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                    style={{ backgroundColor: bg + "22", color: bg }}>{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm" style={{ color: BID_NAVY }}>{s.name}</span>
                      <span className="px-2 py-0.5 rounded text-xs font-bold" style={{ backgroundColor: bg, color: s.status === "riesgo" ? BID_NAVY : "#fff" }}>{s.status}</span>
                    </div>
                    <div className="flex gap-4 text-xs text-gray-400 mt-1 flex-wrap">
                      {s.start_date && <span>{formatearFecha(s.start_date)} → {formatearFecha(s.end_date)}</span>}
                      {s.hours_estimated ? <span>{s.hours_estimated}h</span> : null}
                      {s.cost_estimated ? <span>${Number(s.cost_estimated).toLocaleString("es-MX")}</span> : null}
                      {s.real_vs_planned_days != null && s.status === "finalizado" && (
                        <span style={{ color: s.real_vs_planned_days > 0 ? "#E03131" : s.real_vs_planned_days < 0 ? "#2E9E5B" : "#868E96", fontWeight: 700 }}>
                          {s.real_vs_planned_days > 0 ? `+${s.real_vs_planned_days}d retraso` : s.real_vs_planned_days < 0 ? `${s.real_vs_planned_days}d adelanto` : "A tiempo"}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 max-w-[140px]">
                    <div className="flex-1 bg-gray-200 rounded-full h-1.5"><div className="h-1.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: BID_NAVY }} /></div>
                    <span className="text-xs text-gray-500">{pct}%</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </button>
              </div>
              {/* Biders asignados a esta etapa + botón asignar */}
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                {stageAssigns.map(a => (
                  <span key={a.id} className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg" style={{ backgroundColor: "#E3F0F7", color: BID_NAVY }}>
                    <UserPlus className="w-3 h-3" /> {a.technician_name || techById[a.technician_id]?.name || "—"}
                    <span className="text-[10px] opacity-60">· {a.shift === "media_jornada" ? "1/2 jornada" : "Completa"}</span>
                  </span>
                ))}
                <button onClick={() => setAssignStage(s)} title="Asignar bider a esta etapa"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold"
                  style={{ backgroundColor: BID_NAVY, color: "#FFCC16" }}>
                  <UserPlus className="w-3 h-3" /> {stageAssigns.length ? "Agregar" : "Asignar bider"}
                </button>
                <div className="ml-auto">
                  <AudioNoteButton projectId={projectId} actionType="etapa" refId={s.id} refLabel={s.name} notas={notas} onSaved={onRefresh} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {selStage && (
        <EtapaDesgloseModal open onClose={() => setSelStage(null)} stage={selStage} work={work || { project_id: projectId }} />
      )}
      {assignStage && (
        <AsignarBiderEtapaModal
          stage={assignStage}
          project={{ id: projectId, title: work?.work_label || "" }}
          technicians={technicians}
          onClose={() => setAssignStage(null)}
          onDone={() => { setAssignStage(null); onRefresh(); }}
        />
      )}
    </div>
  );
}
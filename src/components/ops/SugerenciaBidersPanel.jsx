import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, RefreshCw, Users, Calendar, AlertTriangle, CheckCircle2, UserPlus, Clock } from "lucide-react";
import SignaturePad from "@/components/workproof/SignaturePad";
import { formatearFecha } from "@/components/ops/fechaUtils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const SHIFT_LABEL = { media_jornada: "Media jornada", jornada_completa: "Jornada completa" };

function dataURLtoFile(dataurl, filename) {
  const arr = dataurl.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8 = new Uint8Array(n);
  while (n--) u8[n] = bstr.charCodeAt(n);
  return new File([u8], filename, { type: mime });
}

// Panel de SUGERENCIA de biders para el cronograma borrador (post-agendado).
// Reusa el flujo de asignación por etapa existente (arqAssignBider con stage_id):
// firma + historial + aviso al bider. NUNCA asigna solo; el arquitecto confirma.
// Doble ciego: no muestra costos internos del bider, solo perfil y disponibilidad.
export default function SugerenciaBidersPanel({ projectId }) {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState({}); // { [stage_id]: { technician_id, shift } }
  const [sig, setSig] = useState(null);
  const [showSign, setShowSign] = useState(false);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const r = await base44.functions.invoke("sugerirBidersEtapas", { project_id: projectId });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setData(d);
      const pre = {};
      (d.stages || []).forEach(s => {
        if (s.already_assigned) return; // no pre-seleccionar etapas ya asignadas
        const firstAvail = s.candidates.find(c => c.available);
        if (firstAvail) pre[s.stage_id] = { technician_id: firstAvail.id, shift: s.jornada };
      });
      setSel(pre);
    } catch (e) {
      setData(null);
    } finally { setLoading(false); }
  }

  useEffect(() => { if (projectId) load(); /* eslint-disable-next-line */ }, [projectId]);

  async function confirm() {
    const selected = Object.entries(sel).filter(([, v]) => v?.technician_id);
    if (!selected.length) { toast({ title: "Selecciona al menos un técnico" }); return; }
    if (!sig) { toast({ title: "Firma requerida", description: "Firma para respaldar las asignaciones." }); return; }
    setSaving(true);
    try {
      const up = await base44.integrations.Core.UploadFile({ file: dataURLtoFile(sig, `firma_sugerencia_${projectId}.png`) });
      const signature_url = up?.file_url;
      if (!signature_url) throw new Error("No se pudo subir la firma");
      let ok = 0, fail = 0;
      for (const [stage_id, v] of selected) {
        const stage = (data.stages || []).find(s => s.stage_id === stage_id);
        try {
          const r = await base44.functions.invoke("arqAssignBider", {
            project_id: projectId,
            stage_id,
            technician_id: v.technician_id,
            date: stage?.start_date,
            shift: v.shift,
            signature_url,
          });
          const res = r?.data ?? r;
          if (res?.error) throw new Error(res.error);
          ok++;
        } catch (e) { fail++; }
      }
      toast({
        title: `${ok} etapa(s) asignada(s)`,
        description: fail ? `${fail} con error` : "Los biders fueron notificados.",
        variant: fail ? "destructive" : "default",
      });
      setShowSign(false); setSig(null);
      load();
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(false); }
  }

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-gray-400 py-3"><Loader2 className="w-4 h-4 animate-spin" /> Analizando disponibilidad de biders…</div>;
  }
  if (!data) return null;
  const stages = data.stages || [];
  if (!stages.length) return null;

  const hasSelection = Object.values(sel).some(v => v?.technician_id);

  return (
    <div className="rounded-xl border-2 border-yellow-200 bg-yellow-50/40 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold flex items-center gap-2" style={{ color: BID_NAVY }}>
          <Users className="w-4 h-4" style={{ color: BID_GOLD }} /> Sugerencia de biders (propuesta)
        </h4>
        <button onClick={load} className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
          <RefreshCw className="w-3.5 h-3.5" /> Refrescar
        </button>
      </div>

      {/* Resumen útil */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-2 border border-gray-100">
          <div className="text-[10px] uppercase text-gray-400 font-bold flex items-center gap-1"><Calendar className="w-3 h-3" /> Duración</div>
          <div className="text-lg font-bold" style={{ color: BID_NAVY }}>{data.total_days} <span className="text-xs font-medium text-gray-400">días</span></div>
        </div>
        <div className="bg-white rounded-lg p-2 border border-gray-100">
          <div className="text-[10px] uppercase text-gray-400 font-bold flex items-center gap-1"><Users className="w-3 h-3" /> Técnicos</div>
          <div className="text-lg font-bold" style={{ color: BID_NAVY }}>{data.technicians_needed} <span className="text-xs font-medium text-gray-400">sugeridos</span></div>
        </div>
        <div className="bg-white rounded-lg p-2 border border-gray-100">
          <div className="text-[10px] uppercase text-gray-400 font-bold flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Sin candidato</div>
          <div className="text-lg font-bold" style={{ color: (data.stages_without_candidate?.length ? "#C0392B" : BID_NAVY) }}>{data.stages_without_candidate?.length || 0}</div>
        </div>
      </div>

      {data.stages_without_candidate?.length > 0 && (
        <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg p-2 space-y-0.5">
          {data.stages_without_candidate.map(s => (
            <div key={s.stage_id}>⚠️ {s.name}: sin técnicos de {s.specialty} libres el {formatearFecha(s.start_date)}{s.nearest_free_date ? ` — próxima fecha libre: ${formatearFecha(s.nearest_free_date)}` : ""}.</div>
          ))}
        </div>
      )}

      {data.parallelizable_pairs?.length > 0 && (
        <div className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-lg p-2">
          💡 Etapas que podrían ir en paralelo (distinta especialidad, sin dependencia):
          <div className="mt-0.5">
            {data.parallelizable_pairs.map((p, i) => (
              <span key={i} className="block">· «{p.aName}» ‖ «{p.bName}»</span>
            ))}
          </div>
        </div>
      )}

      {/* Por etapa */}
      <div className="space-y-2">
        {stages.map((s, i) => {
          const chosen = sel[s.stage_id];
          const parallelHint = s.can_parallel_with?.length > 0;
          return (
            <div key={s.stage_id} className="bg-white rounded-lg border border-gray-100 p-3">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold" style={{ backgroundColor: BID_NAVY + "22", color: BID_NAVY }}>{i + 1}</span>
                <span className="font-semibold text-sm" style={{ color: BID_NAVY }}>{s.name}</span>
                {parallelHint && <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 font-bold">↔ paralelo</span>}
                {s.already_assigned && <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-50 text-green-600 font-bold">✓ ya asignado</span>}
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-gray-500 mb-2">
                <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatearFecha(s.start_date)} → {formatearFecha(s.end_date)}</span>
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {SHIFT_LABEL[s.jornada]}</span>
                <span>Perfil: <strong style={{ color: BID_NAVY }}>{s.specialty.label}</strong> · {s.people} persona(s)</span>
              </div>
              <div className="space-y-1.5">
                {s.candidates.length === 0 && (
                  <p className="text-xs text-red-500">
                    Sin técnicos de {s.specialty.label}. {s.nearest_free_date ? `Próxima fecha libre: ${formatearFecha(s.nearest_free_date)}` : "Considera reasignar la especialidad o la fecha."}
                  </p>
                )}
                {s.candidates.map(c => {
                  const isChosen = chosen?.technician_id === c.id;
                  return (
                    <label key={c.id} className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${c.available ? "" : "opacity-60"}`}
                      style={{ borderColor: isChosen ? BID_NAVY : "#e5e7eb", backgroundColor: isChosen ? BID_NAVY + "08" : "white" }}>
                      <input type="radio" name={`stage-${s.stage_id}`} checked={!!isChosen} disabled={!c.available || s.already_assigned}
                        onChange={() => setSel(p => ({ ...p, [s.stage_id]: { technician_id: c.id, shift: s.jornada } }))} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium" style={{ color: BID_NAVY }}>{c.name}</div>
                        <div className="text-[11px] text-gray-400">{c.city ? `${c.city} · ` : ""}★ {c.rating.toFixed(1)} · {c.total_jobs} trabajos</div>
                      </div>
                      {c.available
                        ? <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-50 text-green-600 font-bold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Libre</span>
                        : <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-500 font-bold" title={c.reason}>Ocupado</span>}
                    </label>
                  );
                })}
              </div>
              {chosen && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className="text-gray-400">Jornada:</span>
                  <select value={chosen.shift} onChange={e => setSel(p => ({ ...p, [s.stage_id]: { ...p[s.stage_id], shift: e.target.value } }))}
                    className="border border-gray-200 rounded px-2 py-1 text-xs">
                    <option value="jornada_completa">Jornada completa</option>
                    <option value="media_jornada">Media jornada</option>
                  </select>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Confirmar (reusa flujo de asignación por etapa existente) */}
      {!showSign ? (
        <button onClick={() => setShowSign(true)} disabled={!hasSelection}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold disabled:opacity-40"
          style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 44 }}>
          <UserPlus className="w-4 h-4" /> Confirmar asignaciones de biders
        </button>
      ) : (
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-bold" style={{ color: BID_NAVY }}>Firma de respaldo (responsable de obra)</p>
          <div style={{ minHeight: 220 }}><SignaturePad onConfirm={setSig} hideConfirm /></div>
          {sig && <p className="text-xs text-green-600">✓ Firma capturada</p>}
          <div className="flex gap-2">
            <button onClick={() => { setShowSign(false); setSig(null); }} className="flex-1 py-2.5 rounded-xl text-sm font-bold border border-gray-200">Volver</button>
            <button onClick={confirm} disabled={saving} className="flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />} {saving ? "Asignando…" : "Asignar biders"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Plus, X, Loader2, AlertTriangle, ChevronDown } from "lucide-react";
import SignaturePad from "@/components/workproof/SignaturePad";
import { formatearFecha } from "@/components/ops/fechaUtils";
import AudioNoteButton from "./AudioNoteButton";

const BID_NAVY = "#013144";
const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
const SHIFT_LABEL = { media_jornada: "Media jornada", jornada_completa: "Jornada completa", dia_especial: "Día especial" };
const fmt = (n) => n != null ? `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "—";

function dataURLtoFile(dataurl, filename) {
  const arr = dataurl.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8 = new Uint8Array(n);
  while (n--) u8[n] = bstr.charCodeAt(n);
  return new File([u8], filename, { type: mime });
}

// Sección BIDERS del arquitecto. Reusa la asignación con FIRMA+HISTORIAL (arqAssignBider).
// Cada asignación lleva un botón de NOTA DE AUDIO ligado a esa entrada.
export default function ArqProjectBiders({ project, assignments = [], technicians = [], historial = [], notas = [], onRefresh }) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [shift, setShift] = useState("jornada_completa");
  const [sig, setSig] = useState(null);
  const [saving, setSaving] = useState(false);

  const sorted = [...assignments].sort((a, b) => (a.date > b.date ? -1 : 1));

  async function assign() {
    if (!selected) { toast({ title: "Selecciona un técnico" }); return; }
    if (!sig) { toast({ title: "Firma requerida", description: "Firma para respaldar la decisión." }); return; }
    setSaving(true);
    try {
      const up = await base44.integrations.Core.UploadFile({ file: dataURLtoFile(sig, `firma_${project.id}.png`) });
      const signature_url = up?.file_url;
      if (!signature_url) throw new Error("No se pudo subir la firma");
      const r = await base44.functions.invoke("arqAssignBider", {
        project_id: project.id, technician_id: selected, date, shift, signature_url,
      });
      const res = r?.data ?? r;
      if (res?.error) throw new Error(res.error);
      toast({ title: res.action === "reasignar" ? "Técnico reasignado" : "Técnico asignado", description: res.technician });
      setOpen(false); setSelected(""); setSig(null); setShift("jornada_completa"); onRefresh();
    } catch (e) {
      toast({ title: "Error al asignar", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(false); }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-3">
        <h3 className="font-bold text-sm" style={{ color: BID_NAVY }}>{sorted.length} asignación(es)</h3>
        <button onClick={() => setOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold"
          style={{ backgroundColor: "#FFCC16", color: BID_NAVY }}>
          <Plus className="w-4 h-4" /> Asignar técnico
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                <th className="text-left px-4 py-3 font-semibold">Técnico</th>
                <th className="text-left px-4 py-3 font-semibold">Fecha</th>
                <th className="text-left px-4 py-3 font-semibold">Turno</th>
                <th className="text-right px-4 py-3 font-semibold">Costo día</th>
                <th className="text-center px-4 py-3 font-semibold">Nota</th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-8 text-gray-400">Sin asignaciones</td></tr>
              ) : sorted.map(a => (
                <tr key={a.id} className="border-t border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-gray-800">
                    <span className="flex items-center gap-1.5">
                      {a.technician_name || a.technician_id || "—"}
                      {a.is_conflict && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-gray-500">{formatearFecha(a.date)}</td>
                  <td className="px-4 py-2.5 text-gray-500">{SHIFT_LABEL[a.shift] || a.shift || "—"}</td>
                  <td className="px-4 py-2.5 text-right font-semibold" style={{ color: BID_NAVY }}>{fmt(a.cost_day)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <AudioNoteButton projectId={project.id} actionType="bider" refId={a.id} refLabel={a.technician_name || "Asignación"} notas={notas} onSaved={onRefresh} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Historial (firma + historial) */}
      {historial.length > 0 && (
        <div className="mt-3">
          <button onClick={() => setExpanded(!expanded)} className="flex items-center gap-2 text-xs font-semibold text-gray-500 hover:bg-gray-50 px-2 py-1 rounded">
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
            Historial de asignación ({historial.length})
          </button>
          {expanded && (
            <div className="px-2 pb-2 space-y-2">
              {historial.map(h => (
                <div key={h.id} className="flex items-start gap-3 text-sm bg-white rounded-lg border border-gray-100 px-3 py-2">
                  {h.signature_url && <img src={h.signature_url} alt="firma" className="w-24 h-10 object-contain border border-gray-200 rounded bg-white" />}
                  <div className="min-w-0">
                    <p className="text-gray-800">
                      <span className="font-semibold">{h.assigned_by_name}</span>
                      <span className="text-xs ml-1 px-1.5 py-0.5 rounded" style={{ backgroundColor: h.assigned_by_role === "arquitecto" ? "#FFF3D0" : "#E0E7FF", color: BID_NAVY }}>{h.assigned_by_role}</span>
                      {" "}{h.action === "reasignar" ? "reasignó a" : "asignó a"} <span className="font-semibold">{h.technician_name}</span>
                    </p>
                    <p className="text-xs text-gray-400">{formatearFecha(h.date)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal asignar */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={() => setOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between">
              <h3 className="font-bold" style={{ color: BID_NAVY }}>Asignar técnico · {project.title}</h3>
              <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Técnico *</label>
                <select value={selected} onChange={e => setSelected(e.target.value)} className={INPUT}>
                  <option value="">Seleccionar...</option>
                  {technicians.map(t => <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ""}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Fecha *</label>
                  <input type="date" value={date} onChange={e => setDate(e.target.value)} className={INPUT} /></div>
                <div><label className="block text-xs font-semibold text-gray-600 mb-1">Jornada</label>
                  <select value={shift} onChange={e => setShift(e.target.value)} className={INPUT}>
                    <option value="jornada_completa">Jornada completa</option>
                    <option value="media_jornada">Media jornada</option>
                  </select></div>
              </div>
              <div>
                <p className="text-sm font-bold text-gray-800 mb-2">Firma de respaldo</p>
                <SignaturePad onConfirm={setSig} title="Firma de quien asigna" />
                {sig && <p className="text-xs text-green-600 mt-1">✓ Firma capturada</p>}
              </div>
              <button onClick={assign} disabled={saving} className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: BID_NAVY, color: "#FFCC16" }}>
                {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                {saving ? "Asignando..." : "Confirmar asignación"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
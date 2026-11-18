import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { X, Loader2, Calendar, Clock } from "lucide-react";
import SignaturePad from "@/components/workproof/SignaturePad";
import { formatearFecha } from "@/components/ops/fechaUtils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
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

// Modal para asignar un BIDER a una ETAPA específica del cronograma.
// Reusa el flujo de asignación con firma+historial (arqAssignBider con stage_id).
// Muestra las fechas de la etapa (del cronograma firmado) y la jornada que le toca.
// Al asignar, setea responsible_technician_id en OpStage → el bider la ve en "Mi día".
export default function AsignarBiderEtapaModal({ stage, project, technicians = [], onClose, onDone }) {
  const { toast } = useToast();
  const [selected, setSelected] = useState("");
  const [shift, setShift] = useState("jornada_completa");
  const [sig, setSig] = useState(null);
  const [saving, setSaving] = useState(false);

  async function assign() {
    if (!selected) { toast({ title: "Selecciona un técnico" }); return; }
    if (!sig) { toast({ title: "Firma requerida", description: "Firma para respaldar la decisión." }); return; }
    setSaving(true);
    try {
      const up = await base44.integrations.Core.UploadFile({ file: dataURLtoFile(sig, `firma_etapa_${stage.id}.png`) });
      const signature_url = up?.file_url;
      if (!signature_url) throw new Error("No se pudo subir la firma");
      const r = await base44.functions.invoke("arqAssignBider", {
        project_id: project.id,
        stage_id: stage.id,
        technician_id: selected,
        date: stage.start_date,
        shift,
        signature_url,
      });
      const res = r?.data ?? r;
      if (res?.error) throw new Error(res.error);
      toast({ title: "Bider asignado a la etapa", description: res.technician });
      onDone?.();
    } catch (e) {
      toast({ title: "Error al asignar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between">
          <h3 className="font-bold" style={{ color: BID_NAVY }}>Asignar bider · {stage.name}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3">
          {/* Info de la etapa */}
          <div className="bg-gray-50 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="w-4 h-4" style={{ color: BID_NAVY }} />
              <span className="font-semibold" style={{ color: BID_NAVY }}>{formatearFecha(stage.start_date)} → {formatearFecha(stage.end_date)}</span>
            </div>
            {stage.hours_estimated != null && (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Clock className="w-3.5 h-3.5" /> ≈ {stage.hours_estimated}h estimadas
              </div>
            )}
            <p className="text-xs text-gray-400">Proyecto: {project.title || "—"}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Técnico *</label>
            <select value={selected} onChange={e => setSelected(e.target.value)} className={INPUT}>
              <option value="">Seleccionar...</option>
              {technicians.map(t => <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ""}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Jornada</label>
            <select value={shift} onChange={e => setShift(e.target.value)} className={INPUT}>
              <option value="jornada_completa">Jornada completa</option>
              <option value="media_jornada">Media jornada</option>
            </select>
          </div>
          <div>
            <p className="text-sm font-bold text-gray-800 mb-2">Firma de respaldo</p>
            <SignaturePad onConfirm={setSig} title="Firma de quien asigna" />
            {sig && <p className="text-xs text-green-600 mt-1">✓ Firma capturada</p>}
          </div>
          <button onClick={assign} disabled={saving} className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 48 }}>
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
            {saving ? "Asignando..." : "Confirmar asignación"}
          </button>
        </div>
      </div>
    </div>
  );
}
import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import VoiceRecorder from "@/components/workproof/VoiceRecorder";
import BidaiPropuestaEditor from "@/components/arquitecto/BidaiPropuestaEditor";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, X, Sparkles, Trash2 } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function dataURLtoFile(dataURL, name) {
  const [meta, b64] = dataURL.split(",");
  const mime = (meta.match(/:(.*?);/) || [])[1] || "audio/webm";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}

// BIDAI (unificado) — UNA sola herramienta para cotizar por voz y planear obra.
// Permite grabar VARIAS notas por proyecto (un concepto cada una). Las notas se
// guardan localmente; al presionar "Analizar" se suben y transcriben todas y se
// combinan en un solo análisis. Luego la PROPUESTA EDITABLE. No reproduce audio.
export default function BidaiModal({ open, onClose, work, technicians = [], onDone }) {
  const { toast } = useToast();
  const [phase, setPhase] = useState("voz");
  // audios: [{id, dataURL}] — locales, sin subir aún
  const [audios, setAudios] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, msg: "" });
  const [recKey, setRecKey] = useState(0);
  const [reportId, setReportId] = useState("");
  const [initial, setInitial] = useState(null);
  const [transcripcionFinal, setTranscripcionFinal] = useState("");

  useEffect(() => {
    if (!open) {
      setPhase("voz"); setAudios([]); setReportId(""); setInitial(null);
      setRecKey(0); setProgress({ done: 0, total: 0, msg: "" }); setTranscripcionFinal("");
    }
  }, [open]);

  function onRecorded(dataURL) {
    if (!dataURL) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setAudios((p) => [...p, { id, dataURL }]);
    setRecKey((k) => k + 1); // reinicia el grabador para poder grabar otra vez
  }

  function quitarAudio(id) { setAudios((p) => p.filter((a) => a.id !== id)); }

  async function analizar() {
    if (audios.length === 0) { toast({ title: "Graba al menos una nota de voz" }); return; }
    setBusy(true);
    setProgress({ done: 0, total: audios.length, msg: "Subiendo notas..." });
    try {
      const transcripciones = [];
      let firstAudioUrl = "";
      for (let i = 0; i < audios.length; i++) {
        const a = audios[i];
        setProgress({ done: i, total: audios.length, msg: `Transcribiendo nota ${i + 1} de ${audios.length}...` });
        try {
          const file = dataURLtoFile(a.dataURL, `bidai_${a.id}.webm`);
          const up = await base44.integrations.Core.UploadFile({ file });
          const audio_url = up?.file_url || "";
          if (i === 0) firstAudioUrl = audio_url;
          const tr = await base44.integrations.Core.TranscribeAudio({ audio_url });
          const text = typeof tr === "string" ? tr : (tr?.data || tr?.text || "");
          if (text) transcripciones.push(text);
        } catch {
          toast({ title: `No se pudo transcribir la nota ${i + 1}`, variant: "destructive" });
        }
      }
      if (transcripciones.length === 0) {
        toast({ title: "No se pudo transcribir ninguna nota", variant: "destructive" });
        return;
      }
      const transcription = transcripciones.join("\n\n");
      setTranscripcionFinal(transcription);
      setProgress({ done: audios.length, total: audios.length, msg: "Analizando con IA..." });
      const r = await base44.functions.invoke("bidaiAnalizar", { transcription, audio_url: firstAudioUrl, work });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setReportId(d.report_id || "");
      setInitial({ stages: d.stages || [], materials: d.materials || [], crew: d.crew || [], labor: d.suggested_labor_cost || 0, hoursTotal: d.estimated_hours_total || 0, learningNote: d.learning_note || "", trabajos: d.trabajos || [] });
      setPhase("propuesta");
      toast({ title: "Reporte guardado", description: "La propuesta quedó registrada en el trabajo." });
    } catch (e) {
      toast({ title: "Error al analizar", description: e?.message || String(e), variant: "destructive" });
    } finally { setBusy(false); setProgress({ done: 0, total: 0, msg: "" }); }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-full max-w-2xl mx-auto max-h-[94vh] overflow-y-auto rounded-2xl p-0">
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between">
          <DialogHeader className="flex-1">
            <DialogTitle className="text-base font-extrabold flex items-center gap-2" style={{ color: BID_NAVY }}>
              <Sparkles className="w-4 h-4" /> BIDAI
              <span className="text-xs font-medium text-gray-400">{work?.work_label || "Trabajo"}</span>
            </DialogTitle>
          </DialogHeader>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>

        {phase === "voz" ? (
          <div className="px-5 py-5 space-y-4">
            <div className="rounded-xl p-4" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
              <p className="text-sm font-semibold mb-1" style={{ color: BID_NAVY }}>Describe el trabajo hablando 🎙️</p>
              <p className="text-xs text-gray-500 mb-3">
                Puedes grabar varias notas si son varios conceptos (una por grabación). Graba todas las que necesites y, cuando termines, presiona <b>Analizar</b> para subirlas y crear la planeación.
              </p>
              <VoiceRecorder key={recKey} onRecorded={onRecorded} hidePlayback />
              <p className="text-xs text-gray-400 mt-2">Las notas se guardan en tu dispositivo; se suben y transcriben al analizar.</p>
            </div>

            {audios.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide" style={{ color: BID_NAVY }}>
                  Notas grabadas ({audios.length})
                </p>
                {audios.map((a, i) => (
                  <div key={a.id} className="flex items-center justify-between rounded-xl p-3" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
                    <span className="text-sm font-semibold" style={{ color: BID_NAVY }}>Nota {i + 1}</span>
                    <button onClick={() => quitarAudio(a.id)} className="p-1 text-red-500"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}

            <button onClick={analizar} disabled={busy || audios.length === 0}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold disabled:opacity-50"
              style={{ minHeight: 56, backgroundColor: BID_NAVY, color: BID_GOLD }}>
              {busy ? <><Loader2 className="w-5 h-5 animate-spin" /> {progress.msg || "Procesando..."} ({progress.done}/{progress.total})</>
                : <><Sparkles className="w-5 h-5" /> {audios.length === 0 ? "Graba al menos una nota" : `Subir y analizar ${audios.length} nota${audios.length === 1 ? "" : "s"}`}</>}
            </button>
          </div>
        ) : (
          initial && (
            <BidaiPropuestaEditor
              work={work}
              technicians={technicians}
              reportId={reportId}
              transcription={transcripcionFinal}
              initial={initial}
              onDone={() => { onDone?.(); onClose?.(); }}
            />
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
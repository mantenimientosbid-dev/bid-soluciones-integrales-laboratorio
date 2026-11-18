import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Mic, Loader2, StickyNote } from "lucide-react";
import VoiceRecorder from "@/components/workproof/VoiceRecorder";

const BID_NAVY = "#013144";

function dataURLtoFile(dataURL, name) {
  const [meta, b64] = dataURL.split(",");
  const mime = (meta.match(/:(.*?);/) || [])[1] || "audio/webm";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}

function fmtTS(d) {
  if (!d) return "";
  try { return new Date(d).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
  catch { return d; }
}

// Botón de NOTA DE AUDIO reutilizable para las 3 acciones del arquitecto (etapa/bider/material).
// Graba audio, lo transcribe con IA (Core.TranscribeAudio) y lo liga a la entrada (ref_id).
export default function AudioNoteButton({ projectId, actionType, refId, refLabel, notas = [], onSaved }) {
  const [open, setOpen] = useState(false);
  const [audio, setAudio] = useState(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const mine = notas.filter(n => n.ref_id === refId && n.action_type === actionType);

  const reset = () => { setAudio(null); setText(""); setErr(""); };

  const save = async () => {
    setErr("");
    if (!audio && !text.trim()) { setErr("Graba un audio o escribe un texto"); return; }
    setSaving(true);
    try {
      let audio_url = "";
      let transcribed = text.trim();
      if (audio) {
        const file = dataURLtoFile(audio, `nota_${actionType}_${refId || projectId}_${Date.now()}.webm`);
        const up = await base44.integrations.Core.UploadFile({ file });
        audio_url = up?.file_url || "";
        if (audio_url) {
          try {
            const tr = await base44.integrations.Core.TranscribeAudio({ audio_url });
            const t = typeof tr === "string" ? tr : (tr?.data || tr?.text || "");
            if (t) transcribed = (text.trim() ? text.trim() + " — " : "") + t;
          } catch (_) { /* si la transcripción falla, se guarda el audio + texto opcional */ }
        }
      }
      await base44.functions.invoke("saveArquitectoNota", {
        project_id: projectId, action_type: actionType, ref_id: refId || "",
        ref_label: refLabel || "", audio_url, text: transcribed,
      });
      reset(); setOpen(false); onSaved?.();
    } catch (e) {
      setErr(e?.message || "No se pudo guardar la nota");
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <button type="button" className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold transition-colors"
          style={{ backgroundColor: "#FFF3D0", color: BID_NAVY }}>
          <Mic className="w-3.5 h-3.5" /> Nota
          {mine.length > 0 && <span className="ml-0.5 px-1 rounded-full text-[10px]" style={{ backgroundColor: BID_NAVY, color: "#FFCC16" }}>{mine.length}</span>}
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <StickyNote className="w-4 h-4" /> Nota de audio · {refLabel || actionType}
          </DialogTitle>
        </DialogHeader>

        {mine.length > 0 && (
          <div className="space-y-2 max-h-40 overflow-y-auto mb-2">
            {mine.map(n => (
              <div key={n.id} className="rounded-lg p-2" style={{ backgroundColor: "#F8FAFC", borderLeft: "3px solid #FFCC16" }}>
                <p className="text-[10px] text-gray-400 mb-0.5">{fmtTS(n.created_date)}{n.created_by_name ? ` · ${n.created_by_name}` : ""}</p>
                {n.text && <p className="text-sm text-gray-700">{n.text}</p>}
                {n.audio_url && <audio src={n.audio_url} controls className="mt-1 w-full" style={{ height: 32 }} />}
              </div>
            ))}
          </div>
        )}

        <div className="space-y-3">
          <VoiceRecorder onRecorded={setAudio} />
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Texto opcional (se combina con la transcripción del audio)"
            rows={2} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300 resize-none" />
          {err && <p className="text-xs text-red-500">{err}</p>}
          <button onClick={save} disabled={saving}
            className="w-full flex items-center justify-center gap-2 rounded-xl font-bold text-sm disabled:opacity-60"
            style={{ minHeight: 48, backgroundColor: BID_NAVY, color: "#FFCC16" }}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
            {saving ? "Guardando..." : "Guardar nota"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
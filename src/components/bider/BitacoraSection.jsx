import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Send, Mic2, ClipboardList } from "lucide-react";
import VoiceRecorder from "../workproof/VoiceRecorder";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const CATS = [
  { key: "trabajo", label: "Trabajo", color: "#013144" },
  { key: "material", label: "Material", color: "#1D4ED8" },
  { key: "complicacion", label: "Complicación", color: "#C2410C" },
  { key: "solucion", label: "Solución", color: "#16A34A" },
  { key: "extra", label: "Extra", color: "#7C3AED" },
];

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

export default function BitacoraSection({ order, enabled }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [cat, setCat] = useState("trabajo");
  const [audio, setAudio] = useState(null); // dataURL
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["work-log", order.id],
    queryFn: async () => {
      const r = await base44.functions.invoke("getWorkLogEntries", { order_id: order.id });
      return r?.data ?? r;
    },
  });
  const entries = data?.entries || [];

  const save = async () => {
    setErr("");
    if (!text.trim() && !audio) { setErr("Agrega texto o una nota de voz"); return; }
    setSaving(true);
    try {
      let audio_url = "";
      if (audio) {
        const file = dataURLtoFile(audio, `bitacora_${order.id}_${Date.now()}.webm`);
        const up = await base44.integrations.Core.UploadFile({ file });
        audio_url = up?.file_url || "";
      }
      await base44.functions.invoke("saveWorkLogEntry", { order_id: order.id, text: text.trim(), audio_url, category: cat });
      setText(""); setAudio(null); setCat("trabajo");
      queryClient.invalidateQueries({ queryKey: ["work-log", order.id] });
    } catch (e) {
      setErr(e?.message || "No se pudo guardar la entrada");
    } finally { setSaving(false); }
  };

  return (
    <div className="bg-white rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <ClipboardList className="w-4 h-4" style={{ color: BID_NAVY }} />
        <p className="font-bold text-sm" style={{ color: BID_NAVY }}>Bitácora de avance</p>
        <span className="text-[10px] text-gray-400 ml-auto">{entries.length} entradas</span>
      </div>

      {/* Historial (cronológico ascendente) */}
      {isLoading ? (
        <div className="flex justify-center py-3"><Loader2 className="w-5 h-5 animate-spin text-gray-300" /></div>
      ) : entries.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-3">Aún no hay entradas. {enabled ? "Registra lo que vas haciendo." : ""}</p>
      ) : (
        <div className="space-y-2 mb-4 max-h-64 overflow-y-auto pr-1">
          {entries.map((e) => {
            const c = CATS.find((x) => x.key === e.category) || CATS[0];
            return (
              <div key={e.id} className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC", borderLeft: `3px solid ${c.color}` }}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: c.color + "22", color: c.color }}>{c.label}</span>
                  <span className="text-[10px] text-gray-400">{fmtTS(e.created_date)}</span>
                </div>
                {e.text && <p className="text-sm text-gray-700 whitespace-pre-wrap">{e.text}</p>}
                {e.audio_url && <audio src={e.audio_url} controls className="mt-2 w-full" style={{ height: 36 }} />}
              </div>
            );
          })}
        </div>
      )}

      {/* Agregar entrada */}
      {enabled ? (
        <div className="pt-3 border-t border-gray-100">
          <div className="flex flex-wrap gap-1.5 mb-2">
            {CATS.map((c) => (
              <button key={c.key} onClick={() => setCat(c.key)}
                className="text-[11px] font-bold px-2.5 py-1 rounded-full transition-transform active:scale-95"
                style={{
                  backgroundColor: cat === c.key ? c.color : c.color + "15",
                  color: cat === c.key ? "#fff" : c.color,
                }}>
                {c.label}
              </button>
            ))}
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="¿Qué hiciste, qué usaste, alguna complicación o solución?"
            rows={2}
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300 resize-none"
          />
          <div className="mt-2">
            <VoiceRecorder onRecorded={setAudio} />
          </div>
          {err && <p className="text-[11px] text-red-500 mt-2">{err}</p>}
          <button onClick={save} disabled={saving}
            className="w-full mt-3 flex items-center justify-center gap-2 rounded-xl font-bold text-sm disabled:opacity-60 active:scale-[0.99] transition-transform"
            style={{ minHeight: 52, backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {saving ? "Guardando..." : "Agregar entrada"}
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-gray-400 text-center pt-2 border-t border-gray-100">
          <Mic2 className="w-3 h-3 inline mr-1" /> La bitácora se habilita cuando el servicio esté en curso.
        </p>
      )}
    </div>
  );
}
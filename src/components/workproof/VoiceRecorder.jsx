import React, { useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";

export default function VoiceRecorder({ onRecorded, existingUrl, hidePlayback }) {
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState(existingUrl || null);
  const [seconds, setSeconds] = useState(0);
  const mrRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        const reader = new FileReader();
        reader.onloadend = () => onRecorded(reader.result);
        reader.readAsDataURL(blob);
        stream.getTracks().forEach(t => t.stop());
      };
      mr.start();
      mrRef.current = mr;
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
    } catch {
      alert("No se pudo acceder al micrófono");
    }
  };

  const stop = () => {
    mrRef.current?.stop();
    setRecording(false);
    clearInterval(timerRef.current);
  };

  const remove = () => {
    setAudioUrl(null);
    onRecorded(null);
  };

  return (
    <div className="flex items-center gap-3">
      {!recording ? (
        <button
          onClick={start}
          className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl font-bold"
          style={{ minHeight: 56, backgroundColor: "#FFCC16", color: "#013144" }}
        >
          <Mic className="w-5 h-5" /> {audioUrl ? "Re-grabar" : "Grabar nota de voz"}
        </button>
      ) : (
        <button
          onClick={stop}
          className="flex-1 flex items-center justify-center gap-2 py-4 rounded-xl font-bold animate-pulse"
          style={{ minHeight: 56, backgroundColor: "#E03131", color: "#fff" }}
        >
          <Square className="w-5 h-5" /> Detener ({seconds}s)
        </button>
      )}
      {audioUrl && !recording && !hidePlayback && (
        <div className="flex items-center gap-2">
          <audio src={audioUrl} controls className="h-12" style={{ maxWidth: 160 }} />
          <button onClick={remove} className="p-2 text-[#E03131]">
            <Trash2 className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
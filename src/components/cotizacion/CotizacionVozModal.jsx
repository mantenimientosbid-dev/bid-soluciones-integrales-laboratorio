import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import VoiceRecorder from "@/components/workproof/VoiceRecorder";
import VozDraftEditor from "./VozDraftEditor";
import { useToast } from "@/components/ui/use-toast";
import { Mic, Loader2, X, Sparkles, Plus, Trash2, CheckCircle2, FileText, Files, ArrowLeft, Volume2 } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const SERVICE_TYPES = [
  { value: "plomeria", label: "Plomeria" }, { value: "electricidad", label: "Electricidad" },
  { value: "pintura", label: "Pintura" }, { value: "impermeabilizacion", label: "Impermeabilizacion" },
  { value: "carpinteria", label: "Carpinteria" }, { value: "cerrajeria", label: "Cerrajeria" },
  { value: "mantenimiento_general", label: "Mantenimiento General" }, { value: "otro", label: "Otro" },
];

function dataURLtoFile(dataURL, name) {
  const [meta, b64] = dataURL.split(",");
  const mime = (meta.match(/:(.*?);/) || [])[1] || "audio/webm";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}

function tituloHeuristic(text) {
  const words = String(text || "").trim().split(/\s+/).filter(w => w.length > 2).slice(0, 2);
  if (!words.length) return "Concepto";
  return words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
}

// COTIZADOR POR VOZ MULTI-AUDIO. El arquitecto recorre la casa y graba por área
// (baño, cocina, techo...). Cada grabación se agrega como un concepto con título
// editable y transcripción. Al terminar, la IA analiza todo y el usuario elige
// una sola cotización (todos los conceptos) o una por cada concepto. BORRADOR editable.
// Reusa cotizarPorVoz (análisis + costos + creación del borrador) sin duplicar lógica.
//
// CONTINUAR BORRADOR: si llega `draft` (una Cotizacion entity en status "borrador"),
// abre directo en la fase de resultado con TODO cargado (conceptos, materiales,
// etapas, mano de obra) para seguir editando y enviar. No vuelve a analizar.

// Mapea una Cotizacion entity al shape que espera VozDraftEditor (el mismo que
// devuelve cotizarPorVoz). Conserva conceptos, materiales, mano de obra y horas.
function entityToDraft(cot) {
  return {
    cotizacion_id: cot.id,
    folio: cot.folio,
    token: cot.token,
    html: cot.html || "",
    file_name: cot.file_name || "",
    service_description: cot.description || "",
    ai_intro: cot.ai_intro || "",
    stages: cot.stages || [],
    materials: cot.voz_materiales || [],
    suggested_labor_cost: cot.voz_mano_obra || 0,
    estimated_hours: cot.voz_horas_estimadas || 0,
    subtotal: cot.subtotal || 0,
    service_type: cot.service_type || "mantenimiento_general",
    voz_conceptos: cot.voz_conceptos || [],
  };
}

export default function CotizacionVozModal({ open, onClose, onCreated, lead, draft }) {
  const { toast } = useToast();
  const [phase, setPhase] = useState("grabando"); // grabando | opcion | analizando | resultado
  const [client, setClient] = useState({ client_name: "", client_phone: "", client_email: "", service_type: "mantenimiento_general" });
  const [concepts, setConcepts] = useState([]); // {id, title, transcription, audio_url}
  const [currentAudio, setCurrentAudio] = useState(null);
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState("combinada"); // combinada | separada
  const [drafts, setDrafts] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [progress, setProgress] = useState("");
  const idRef = useRef(1);

  useEffect(() => {
    if (!open) {
      setPhase("grabando"); setConcepts([]); setCurrentAudio(null);
      setDrafts([]); setActiveIdx(0); setMode("combinada"); setProgress("");
      setClient({ client_name: "", client_phone: "", client_email: "", service_type: "mantenimiento_general" });
      return;
    }
    // CONTINUAR BORRADOR: abre en resultado con todo cargado tal como quedó.
    if (draft) {
      const d = entityToDraft(draft);
      setDrafts([d]); setActiveIdx(0); setPhase("resultado"); setMode("combinada");
      setClient({
        client_name: draft.client_name || "",
        client_phone: draft.client_phone || "",
        client_email: draft.client_email || "",
        service_type: draft.service_type || "mantenimiento_general",
      });
      setConcepts((draft.voz_conceptos || []).map((c, i) => ({
        id: idRef.current++,
        title: c.title || `Concepto ${i + 1}`,
        transcription: c.transcription || "",
        audio_url: c.audio_url || "",
      })));
      return;
    }
    if (lead) {
      setClient({
        client_name: lead.client_name || "",
        client_phone: lead.client_phone || "",
        client_email: lead.client_email || "",
        service_type: lead.service_type || "mantenimiento_general",
      });
    }
  }, [open, lead, draft]);

  const setC = (k, v) => setClient(p => ({ ...p, [k]: v }));

  // Agrega la grabación actual a la lista: sube, transcribe y propone un título con IA.
  async function agregarGrabacion() {
    if (!currentAudio) { toast({ title: "Graba una nota de voz primero" }); return; }
    setAdding(true);
    try {
      const file = dataURLtoFile(currentAudio, `voz_${Date.now()}.webm`);
      const up = await base44.integrations.Core.UploadFile({ file });
      const audio_url = up?.file_url || "";
      let text = "";
      try {
        const tr = await base44.integrations.Core.TranscribeAudio({ audio_url });
        text = typeof tr === "string" ? tr : (tr?.data || tr?.text || "");
      } catch {
        toast({ title: "No se pudo transcribir", description: "Intenta regrabar", variant: "destructive" });
        setAdding(false); return;
      }
      let title = tituloHeuristic(text);
      try {
        const t = await base44.integrations.Core.InvokeLLM({
          prompt: `De esta transcripción de un responsable de obra, propón un TÍTULO CORTO (1-3 palabras) que identifique el área o concepto (ej: "Baño", "Cocina", "Techo", "Sala"). Responde SOLO el título, sin comillas ni puntos.\nTranscripción: "${String(text).slice(0, 500)}"`,
        });
        const cand = String(t || "").trim().split(/\n/)[0].replace(/["'.]/g, "").slice(0, 30);
        if (cand) title = cand;
      } catch { /* fallback heurístico */ }
      setConcepts(p => [...p, { id: idRef.current++, title, transcription: text, audio_url }]);
      setCurrentAudio(null);
    } catch (e) {
      toast({ title: "Error al agregar grabación", description: e?.message || String(e), variant: "destructive" });
    } finally { setAdding(false); }
  }

  const removeConcept = (i) => setConcepts(p => p.filter((_, idx) => idx !== i));
  const editTitle = (i, v) => setConcepts(p => p.map((c, idx) => idx === i ? { ...c, title: v } : c));

  // Analiza todos los conceptos y crea el/los borrador(es) reusando cotizarPorVoz.
  async function analizarYGenerar() {
    if (!concepts.length) { toast({ title: "Agrega al menos una grabación" }); return; }
    if (!client.client_name) { toast({ title: "Captura el nombre del cliente" }); return; }
    setPhase("analizando");
    try {
      if (mode === "combinada") {
        setProgress("Analizando todos los conceptos juntos...");
        const combined = concepts.map(c => `Área "${c.title}": ${c.transcription}`).join("\n\n");
        const conceptosPayload = concepts.map(c => ({ title: c.title, transcription: c.transcription, audio_url: c.audio_url || "" }));
        const r = await base44.functions.invoke("cotizarPorVoz", {
          transcription: combined, ...client, lead_id: lead?.id || "",
          conceptos: conceptosPayload,
        });
        const d = r?.data ?? r;
        if (d?.error) throw new Error(d.error);
        setDrafts([d]);
        setActiveIdx(0);
        if (onCreated) onCreated();
      } else {
        const out = [];
        for (let i = 0; i < concepts.length; i++) {
          const c = concepts[i];
          setProgress(`Analizando ${i + 1} de ${concepts.length}: ${c.title}...`);
          const r = await base44.functions.invoke("cotizarPorVoz", {
            transcription: c.transcription, ...client,
            lead_id: i === 0 ? (lead?.id || "") : "",
            conceptos: [{ title: c.title, transcription: c.transcription, audio_url: c.audio_url || "" }],
          });
          const d = r?.data ?? r;
          if (d?.error) throw new Error(d.error);
          out.push(d);
        }
        setDrafts(out);
        setActiveIdx(0);
        if (onCreated) onCreated();
      }
      setPhase("resultado");
    } catch (e) {
      toast({ title: "Error al analizar", description: e?.message || String(e), variant: "destructive" });
      setPhase("opcion");
    }
  }

  const canAnalyze = concepts.length > 0 && client.client_name;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-full max-w-2xl mx-auto max-h-[94vh] overflow-y-auto rounded-2xl p-0">
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between">
          <DialogHeader className="flex-1">
            <DialogTitle className="text-base font-extrabold flex items-center gap-2" style={{ color: BID_NAVY }}>
              <Mic className="w-4 h-4" /> Cotizar por voz
              <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FFF3D0", color: BID_NAVY }}>
                {concepts.length} {concepts.length === 1 ? "concepto" : "conceptos"}
              </span>
            </DialogTitle>
          </DialogHeader>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>

        {phase === "grabando" && (
          <div className="px-5 py-5 space-y-4">
            {/* Datos del cliente */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><Label className="text-xs font-semibold text-gray-600">Cliente *</Label>
                <Input className="mt-1 rounded-xl" value={client.client_name} onChange={e => setC("client_name", e.target.value)} placeholder="Nombre" /></div>
              <div><Label className="text-xs font-semibold text-gray-600">Teléfono</Label>
                <Input className="mt-1 rounded-xl" value={client.client_phone} onChange={e => setC("client_phone", e.target.value)} placeholder="WhatsApp" /></div>
              <div><Label className="text-xs font-semibold text-gray-600">Email</Label>
                <Input className="mt-1 rounded-xl" value={client.client_email} onChange={e => setC("client_email", e.target.value)} placeholder="correo@..." /></div>
              <div><Label className="text-xs font-semibold text-gray-600">Tipo de trabajo</Label>
                <Select value={client.service_type} onValueChange={v => setC("service_type", v)}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>{SERVICE_TYPES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
                </Select></div>
            </div>

            {/* Lista de conceptos grabados */}
            {concepts.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-bold" style={{ color: BID_NAVY }}>Conceptos grabados</Label>
                {concepts.map((c, i) => (
                  <div key={c.id} className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
                    <div className="flex items-center gap-2">
                      <span className="flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold shrink-0" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>{i + 1}</span>
                      <Input className="flex-1 rounded-lg text-sm font-semibold" value={c.title} onChange={e => editTitle(i, e.target.value)} placeholder="Título del área" />
                      <button onClick={() => removeConcept(i)} className="p-1.5 text-red-500 shrink-0"><Trash2 className="w-4 h-4" /></button>
                    </div>
                    <p className="text-xs text-gray-500 mt-1.5 line-clamp-2">{c.transcription}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Grabadora — sin reproductor (hidePlayback). Solo grabar/regrabar. */}
            <div className="rounded-xl p-4" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
              <p className="text-sm font-semibold mb-1" style={{ color: BID_NAVY }}>
                {currentAudio ? "Grabación lista ✓" : "Describe el área hablando 🎙️"}
              </p>
              <p className="text-xs text-gray-500 mb-3">
                {currentAudio ? "Toca «Agregar a la lista» para guardar este concepto, o regraba si salió mal." : "Ej: recorre el baño y describe lo que ves. Luego agrega otra grabación para la cocina."}
              </p>
              <VoiceRecorder key={concepts.length} onRecorded={setCurrentAudio} hidePlayback />
            </div>

            {/* Acciones de grabación */}
            {currentAudio && (
              <button onClick={agregarGrabacion} disabled={adding}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold disabled:opacity-50"
                style={{ minHeight: 56, backgroundColor: BID_GOLD, color: BID_NAVY, border: "1px solid " + BID_NAVY }}>
                {adding ? <><Loader2 className="w-5 h-5 animate-spin" /> Transcribiendo...</> : <><Plus className="w-5 h-5" /> Agregar a la lista</>}
              </button>
            )}
            {!currentAudio && concepts.length > 0 && (
              <p className="text-center text-xs text-gray-400 flex items-center justify-center gap-1">
                <Volume2 className="w-3 h-3" /> Toca «Grabar nota de voz» para agregar otra área
              </p>
            )}

            {/* Analizar todo */}
            {concepts.length > 0 && (
              <button onClick={() => setPhase("opcion")} disabled={!canAnalyze}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold disabled:opacity-50"
                style={{ minHeight: 56, backgroundColor: BID_NAVY, color: BID_GOLD }}>
                <Sparkles className="w-5 h-5" /> Analizar {concepts.length} {concepts.length === 1 ? "concepto" : "conceptos"} con IA
              </button>
            )}
          </div>
        )}

        {phase === "opcion" && (
          <div className="px-5 py-5 space-y-4">
            <button onClick={() => setPhase("grabando")} className="text-sm font-semibold text-gray-500 flex items-center gap-1">
              <ArrowLeft className="w-4 h-4" /> Volver a grabar
            </button>
            <div>
              <h3 className="text-base font-extrabold" style={{ color: BID_NAVY }}>¿Cómo quieres cotizar?</h3>
              <p className="text-sm text-gray-500">Vas a cotizar {concepts.length} {concepts.length === 1 ? "concepto" : "conceptos"} para <strong>{client.client_name}</strong>.</p>
            </div>
            <button onClick={() => { setMode("combinada"); analizarYGenerar(); }}
              className="w-full text-left rounded-xl p-4 transition-all" style={{ border: "2px solid " + BID_NAVY, backgroundColor: "#FFF3D0" }}>
              <div className="flex items-center gap-3">
                <FileText className="w-6 h-6" style={{ color: BID_NAVY }} />
                <div>
                  <p className="font-bold" style={{ color: BID_NAVY }}>Una sola cotización</p>
                  <p className="text-xs text-gray-600">Todos los conceptos como secciones de una misma cotización (mismo cliente y domicilio).</p>
                </div>
              </div>
            </button>
            <button onClick={() => { setMode("separada"); analizarYGenerar(); }}
              className="w-full text-left rounded-xl p-4 transition-all" style={{ border: "2px solid #E5E7EB", backgroundColor: "#F8FAFC" }}>
              <div className="flex items-center gap-3">
                <Files className="w-6 h-6" style={{ color: BID_NAVY }} />
                <div>
                  <p className="font-bold" style={{ color: BID_NAVY }}>Cotizaciones separadas</p>
                  <p className="text-xs text-gray-600">Una cotización por cada concepto, por si quieres cotizarlos por separado.</p>
                </div>
              </div>
            </button>
            <p className="text-center text-xs text-gray-400 flex items-center justify-center gap-1"><CheckCircle2 className="w-3 h-3" /> Se generan como borrador editable antes de enviar.</p>
          </div>
        )}

        {phase === "analizando" && (
          <div className="px-5 py-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-10 h-10 animate-spin" style={{ color: BID_NAVY }} />
            <p className="text-sm font-semibold text-gray-600">{progress || "Analizando con IA..."}</p>
            <p className="text-xs text-gray-400">Extrayendo etapas, materiales y costos</p>
          </div>
        )}

        {phase === "resultado" && (
          <div className="px-4 sm:px-5 py-4 space-y-3">
            {/* Selector de borradores si son varios (modo separada) */}
            {drafts.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-2">
                {drafts.map((d, i) => (
                  <button key={d.cotizacion_id || i} onClick={() => setActiveIdx(i)}
                    className="shrink-0 px-3 py-2 rounded-xl text-xs font-bold transition-all"
                    style={i === activeIdx
                      ? { backgroundColor: BID_NAVY, color: BID_GOLD }
                      : { backgroundColor: "#F8FAFC", color: BID_NAVY, border: "1px solid #E5E7EB" }}>
                    {concepts[i]?.title || `Concepto ${i + 1}`} · {d.folio}
                  </button>
                ))}
              </div>
            )}
            {drafts.length > 1 && (
              <p className="text-xs text-green-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Se crearon {drafts.length} cotizaciones borrador. Edita cada una y guárdala.
              </p>
            )}
            {drafts[activeIdx] && (
              <VozDraftEditor
                draft={drafts[activeIdx]}
                client={client}
                conceptLabel={drafts.length > 1 ? (concepts[activeIdx]?.title || `Concepto ${activeIdx + 1}`) : null}
                onSent={() => onCreated?.()}
                onDiscard={() => { onCreated?.(); onClose?.(); }}
              />
            )}
            {drafts.length > 1 && (
              <button onClick={() => { setPhase("grabando"); }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border border-gray-300 text-gray-700 hover:bg-gray-50">
                <ArrowLeft className="w-4 h-4" /> Volver a las grabaciones
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
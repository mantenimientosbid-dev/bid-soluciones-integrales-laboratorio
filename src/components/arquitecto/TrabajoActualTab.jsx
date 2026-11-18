import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import VoiceRecorder from "@/components/workproof/VoiceRecorder";
import BidaiPropuestaEditor from "@/components/arquitecto/BidaiPropuestaEditor";
import { useToast } from "@/components/ui/use-toast";
import {
  MapPin, Loader2, Plus, Camera, Trash2, Sparkles, CheckCircle2,
  Flag, Clock, Mic, X, FileSearch,
} from "lucide-react";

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

function getGeo() {
  return new Promise((resolve) => {
    if (!navigator?.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { timeout: 4000, maximumAge: 30000 }
    );
  });
}

// Pestaña "TRABAJO ACTUAL" del Responsable de Obra (en campo, mobile-first).
// Reusa BIDAI (voz/IA/inventario), captura de fotos, etapas/materiales y la
// asignación existente. Aditiva y segura (RLS own+admin sobre ReporteVisita).
export default function TrabajoActualTab({ projectId, project, technicians = [], onRefresh }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [user, setUser] = useState(null);
  const [arriving, setArriving] = useState(false);
  const [desc, setDesc] = useState("");
  const [audio, setAudio] = useState(null);
  const [photoFiles, setPhotoFiles] = useState([]);
  const [photoUrls, setPhotoUrls] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [proposal, setProposal] = useState(null);
  const [finishing, setFinishing] = useState(false);
  const [genRT, setGenRT] = useState(false);

  React.useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);

  const { data: reporte, isLoading } = useQuery({
    queryKey: ["reporte-visita-activo", projectId],
    queryFn: () => base44.entities.ReporteVisita.filter({ project_id: projectId, status: "en_curso" }, "-created_date", 5),
    enabled: !!projectId,
  });
  const activo = (reporte || [])[0] || null;

  const work = {
    project_id: projectId,
    work_label: project?.title || project?.client_name || "Proyecto",
    client_name: project?.client_name || "",
    client_email: project?.client_email || "",
    client_phone: project?.client_phone || "",
    service_type: project?.service_type || "mantenimiento_general",
    address: project?.address || "",
  };

  async function llegar() {
    setArriving(true);
    try {
      const geo = await getGeo();
      const r = await base44.functions.invoke("registrarLlegadaRO", {
        project_id: projectId,
        lat: geo?.lat,
        lng: geo?.lng,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      qc.invalidateQueries({ queryKey: ["reporte-visita-activo", projectId] });
      qc.invalidateQueries({ queryKey: ["reportes-visita", projectId] });
      toast({ title: "Llegada registrada", description: "Se avisó al admin." });
    } catch (e) {
      toast({ title: "No se pudo registrar", description: e?.message || String(e), variant: "destructive" });
    } finally { setArriving(false); }
  }

  async function onPhotos(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const urls = [];
      for (const f of files) {
        const up = await base44.integrations.Core.UploadFile({ file: f });
        if (up?.file_url) urls.push(up.file_url);
      }
      setPhotoUrls((p) => [...p, ...urls]);
      setPhotoFiles((p) => [...p, ...files]);
    } catch (e) {
      toast({ title: "Error al subir fotos", description: e?.message, variant: "destructive" });
    } finally { setUploading(false); }
  }

  function removePhoto(i) {
    setPhotoUrls((p) => p.filter((_, j) => j !== i));
    setPhotoFiles((p) => p.filter((_, j) => j !== i));
  }

  async function agregarConcepto() {
    if (!desc.trim() && !audio) { toast({ title: "Agrega una descripción o nota de voz" }); return; }
    setAdding(true);
    try {
      let audio_url = "";
      let text = desc.trim();
      if (audio) {
        const up = await base44.integrations.Core.UploadFile({ file: dataURLtoFile(audio, `concepto_${Date.now()}.webm`) });
        audio_url = up?.file_url || "";
        try {
          const tr = await base44.integrations.Core.TranscribeAudio({ audio_url });
          const t = typeof tr === "string" ? tr : (tr?.data || tr?.text || "");
          if (t) text = (text ? text + "\n" : "") + t;
        } catch { /* la voz queda como audio aunque no transcriba */ }
      }
      const nuevo = { description: text, audio_url, photos: photoUrls, created_at: new Date().toISOString() };
      const concepts = [...(activo?.concepts || []), nuevo];
      await base44.entities.ReporteVisita.update(activo.id, { concepts });
      setDesc(""); setAudio(null); setPhotoUrls([]); setPhotoFiles([]);
      qc.invalidateQueries({ queryKey: ["reporte-visita-activo", projectId] });
      qc.invalidateQueries({ queryKey: ["reportes-visita", projectId] });
      toast({ title: "Concepto agregado" });
    } catch (e) {
      toast({ title: "Error", description: e?.message, variant: "destructive" });
    } finally { setAdding(false); }
  }

  async function quitarConcepto(i) {
    if (!activo) return;
    const concepts = (activo.concepts || []).filter((_, j) => j !== i);
    await base44.entities.ReporteVisita.update(activo.id, { concepts });
    qc.invalidateQueries({ queryKey: ["reporte-visita-activo", projectId] });
    qc.invalidateQueries({ queryKey: ["reportes-visita", projectId] });
  }

  async function analizar() {
    const concepts = activo?.concepts || [];
    if (!concepts.length) { toast({ title: "Agrega al menos un concepto" }); return; }
    setAnalyzing(true);
    try {
      const transcription = concepts.map((c) => c.description || "(sin descripción)").join("\n—\n");
      const photos = concepts.flatMap((c) => c.photos || []);
      const r = await base44.functions.invoke("bidaiAnalizar", { transcription, audio_url: "", work, file_urls: photos });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      await base44.entities.ReporteVisita.update(activo.id, { bidai_reporte_id: d.report_id || "" }).catch(() => {});
      setProposal({
        reportId: d.report_id || "",
        transcription,
        initial: { stages: d.stages || [], materials: d.materials || [], crew: d.crew || [], labor: d.suggested_labor_cost || 0, hoursTotal: d.estimated_hours_total || 0, trabajos: d.trabajos || [] },
      });
      qc.invalidateQueries({ queryKey: ["reportes-visita", projectId] });
      toast({ title: "Propuesta lista", description: "Edita y aplica o genera cotización." });
    } catch (e) {
      toast({ title: "Error al analizar", description: e?.message, variant: "destructive" });
    } finally { setAnalyzing(false); }
  }

  async function generarRT() {
    if (!activo) return;
    setGenRT(true);
    try {
      const r = await base44.functions.invoke("generarReporteTecnico", {
        project_id: projectId,
        visita_id: activo.id,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      const w = window.open("", "_blank");
      if (w) {
        const fname = (d.file_name || "reporte-tecnico").replace(/\.pdf$/i, "");
        w.document.open();
        w.document.write(d.html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},400)}<\/script>`);
        w.document.close();
      }
      toast({ title: "Reporte técnico generado", description: d.folio });
    } catch (e) {
      toast({ title: "Error", description: e?.message, variant: "destructive" });
    } finally { setGenRT(false); }
  }

  async function finalizar() {
    setFinishing(true);
    try {
      await base44.entities.ReporteVisita.update(activo.id, { status: "finalizado", finished_at: new Date().toISOString() });
      qc.invalidateQueries({ queryKey: ["reporte-visita-activo", projectId] });
      qc.invalidateQueries({ queryKey: ["reportes-visita", projectId] });
      setProposal(null);
      toast({ title: "Recorrido finalizado" });
    } catch (e) {
      toast({ title: "Error", description: e?.message, variant: "destructive" });
    } finally { setFinishing(false); }
  }

  if (isLoading) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin" style={{ color: BID_NAVY }} /></div>;

  // Sin reporte activo → botón YA LLEGUÉ
  if (!activo) {
    return (
      <div className="max-w-md mx-auto py-6">
        <div className="bg-white rounded-2xl p-6 text-center border" style={{ borderColor: "#E5E7EB" }}>
          <MapPin className="w-10 h-10 mx-auto mb-3" style={{ color: BID_NAVY }} />
          <p className="font-bold text-lg" style={{ color: BID_NAVY }}>¿Ya llegaste a la obra?</p>
          <p className="text-sm text-gray-500 mb-5">Registra tu llegada para empezar a reportar hallazgos en campo.</p>
          <button onClick={llegar} disabled={arriving}
            className="w-full flex items-center justify-center gap-2 py-5 rounded-2xl font-extrabold text-lg disabled:opacity-50"
            style={{ minHeight: 64, backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {arriving ? <Loader2 className="w-6 h-6 animate-spin" /> : <MapPin className="w-6 h-6" />} YA LLEGUÉ
          </button>
          <p className="text-xs text-gray-400 mt-3">Se registra hora y ubicación (si está disponible) y se avisa al admin.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto pb-6">
      {/* Llegada */}
      <div className="rounded-2xl p-4 mb-4 text-white" style={{ backgroundColor: BID_NAVY }}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>Llegada</p>
            <p className="text-lg font-extrabold" style={{ color: BID_GOLD }}>{activo.arrival_at ? new Date(activo.arrival_at).toLocaleString("es-MX") : "—"}</p>
          </div>
          <Clock className="w-6 h-6" style={{ color: BID_GOLD }} />
        </div>
        {(activo.arrival_lat || activo.arrival_lat === 0) && (
          <p className="text-xs mt-1 flex items-center gap-1" style={{ color: "rgba(255,255,255,0.7)" }}>
            <MapPin className="w-3 h-3" /> {Number(activo.arrival_lat).toFixed(5)}, {Number(activo.arrival_lng).toFixed(5)}
          </p>
        )}
      </div>

      {/* Reportar conceptos */}
      {!proposal && (
        <>
          <div className="bg-white rounded-2xl p-4 mb-4 border" style={{ borderColor: "#E5E7EB" }}>
            <p className="font-bold mb-3 flex items-center gap-2" style={{ color: BID_NAVY }}>
              <Plus className="w-4 h-4" /> Reportar hallazgo / problema
            </p>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={2}
              placeholder="Describe el hallazgo (texto) o grábalo por voz abajo"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300 mb-2"
            />
            <div className="rounded-xl p-3 mb-2" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
              <p className="text-xs font-semibold text-gray-500 mb-2 flex items-center gap-1"><Mic className="w-3.5 h-3.5" /> Nota de voz (opcional)</p>
              <VoiceRecorder onRecorded={setAudio} />
            </div>

            <div className="mb-2">
              <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer" style={{ backgroundColor: "#F8FAFC", border: "1px dashed #CBD5E1" }}>
                <Camera className="w-5 h-5" style={{ color: BID_NAVY }} />
                <span className="text-sm font-semibold" style={{ color: BID_NAVY }}>{uploading ? "Subiendo..." : "Tomar / subir fotos"}</span>
                <input type="file" accept="image/*" multiple capture="environment" onChange={onPhotos} className="hidden" disabled={uploading} />
              </label>
              {photoUrls.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {photoUrls.map((u, i) => (
                    <div key={i} className="relative">
                      <img src={u} alt="" className="w-14 h-14 object-cover rounded-lg border border-gray-200" />
                      <button onClick={() => removePhoto(i)} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5"><X className="w-3 h-3" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button onClick={agregarConcepto} disabled={adding}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold disabled:opacity-50"
              style={{ minHeight: 52, backgroundColor: BID_GOLD, color: BID_NAVY }}>
              {adding ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />} Agregar concepto
            </button>
          </div>

          {/* Lista acumulada */}
          <div className="mb-4">
            <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: BID_NAVY }}>Conceptos reportados ({(activo.concepts || []).length})</p>
            <div className="space-y-2">
              {(activo.concepts || []).map((c, i) => (
                <div key={i} className="bg-white rounded-xl p-3 border" style={{ borderColor: "#E5E7EB" }}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm text-gray-700 whitespace-pre-wrap flex-1">{c.description || "—"}</p>
                    <button onClick={() => quitarConcepto(i)} className="p-1 text-red-500"><Trash2 className="w-4 h-4" /></button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {(c.photos || []).map((p, j) => (
                      <a key={j} href={p} target="_blank" rel="noreferrer"><img src={p} alt="" className="w-12 h-12 object-cover rounded-md border border-gray-200" /></a>
                    ))}
                    {c.audio_url && <a href={c.audio_url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 inline-flex items-center gap-1"><Mic className="w-3 h-3" /> Audio</a>}
                  </div>
                </div>
              ))}
              {(!activo.concepts || activo.concepts.length === 0) && <p className="text-sm text-gray-400">Aún sin conceptos. Agrega el primero arriba.</p>}
            </div>
          </div>

          <button onClick={analizar} disabled={analyzing || !(activo.concepts || []).length}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-extrabold disabled:opacity-50 mb-3"
            style={{ minHeight: 56, backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {analyzing ? <><Loader2 className="w-5 h-5 animate-spin" /> Analizando con IA...</> : <><Sparkles className="w-5 h-5" /> Analizar todo con IA</>}
          </button>
          <button onClick={finalizar} disabled={finishing}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold border disabled:opacity-50"
            style={{ minHeight: 48, borderColor: "#CBD5E1", color: BID_NAVY }}>
            {finishing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Flag className="w-4 h-4" />} Finalizar recorrido
          </button>
        </>
      )}

      {/* Propuesta editable (reusa BIDAI) */}
      {proposal && (
        <div className="bg-white rounded-2xl border" style={{ borderColor: "#E5E7EB" }}>
          <div className="px-4 py-3 border-b flex items-center gap-2" style={{ borderColor: "#E5E7EB" }}>
            <CheckCircle2 className="w-5 h-5" style={{ color: "#15803D" }} />
            <p className="font-bold" style={{ color: BID_NAVY }}>Propuesta de la IA</p>
          </div>
          <BidaiPropuestaEditor
            work={work}
            technicians={technicians}
            reportId={proposal.reportId}
            transcription={proposal.transcription}
            initial={proposal.initial}
            onDone={() => { onRefresh?.(); qc.invalidateQueries({ queryKey: ["reportes-visita", projectId] }); }}
          />
          <div className="px-4 pb-4 space-y-2">
            <button onClick={generarRT} disabled={genRT}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold disabled:opacity-50"
              style={{ minHeight: 48, backgroundColor: BID_NAVY, color: BID_GOLD }}>
              {genRT ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileSearch className="w-4 h-4" />} Generar reporte técnico
            </button>
            <button onClick={finalizar} disabled={finishing}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold border disabled:opacity-50"
              style={{ minHeight: 48, borderColor: "#CBD5E1", color: BID_NAVY }}>
              {finishing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Flag className="w-4 h-4" />} Finalizar recorrido
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
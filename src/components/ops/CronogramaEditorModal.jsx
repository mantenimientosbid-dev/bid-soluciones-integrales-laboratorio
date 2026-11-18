import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useMutation } from "@tanstack/react-query";
import { X, Calendar, Loader2, AlertCircle, Plus, Trash2, ChevronUp, ChevronDown, PenLine, Send } from "lucide-react";
import SignaturePad from "@/components/workproof/SignaturePad";
import SugerenciaBidersPanel from "./SugerenciaBidersPanel";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Modal donde el ARQUITECTO/RESPONSABLE DE OBRA edita el cronograma antes de firmarlo.
// Puede editar fechas de cada etapa, agregar/quitar etapas y reordenarlas.
// Al firmar, el cronograma pasa a "firmado_bid" y se envía al cliente.
// Reusa el SignaturePad existente (mismo flujo que cotización y solicitud extra).
export default function CronogramaEditorModal({ documentId, onClose, onDone }) {
  const [doc, setDoc] = useState(null);
  const [stages, setStages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [signature, setSignature] = useState(null);
  const [signedBy, setSignedBy] = useState("");
  const [showSign, setShowSign] = useState(false);

  useEffect(() => {
    (async () => {
      if (!documentId) { setError("Falta document_id"); setLoading(false); return; }
      try {
        const found = await base44.entities.DocumentoProyecto.filter({ id: documentId });
        const d = found?.[0] || null;
        if (!d) { setError("Cronograma no encontrado"); setLoading(false); return; }
        setDoc(d);
        setSignedBy(d.generated_by_name || "");
        setStages((d.stages_snapshot || []).map((s, i) => ({
          name: s.name || `Etapa ${i + 1}`,
          start_date: s.start_date || "",
          end_date: s.end_date || "",
          notes: s.notes || "",
        })));
      } catch (e) {
        setError(e?.message || "Error al cargar el cronograma");
      } finally {
        setLoading(false);
      }
    })();
  }, [documentId]);

  const mutation = useMutation({
    mutationFn: async () => {
      const blob = await (await fetch(signature)).blob();
      const file = new File([blob], `firma-cronograma-${doc.folio}.png`, { type: "image/png" });
      const up = await base44.integrations.Core.UploadFile({ file });
      if (!up?.file_url) throw new Error("No se pudo guardar la firma");
      const r = await base44.functions.invoke("firmarCronogramaBid", {
        document_id: documentId,
        stages,
        signature_url: up.file_url,
        signed_by: signedBy.trim(),
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      return d;
    },
    onSuccess: (d) => {
      onDone?.(d);
      onClose?.();
    },
    onError: (e) => setError(e?.message || "Error al firmar"),
  });

  function updateStage(i, field, value) {
    setStages(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: value } : s));
  }

  function addStage() {
    const lastEnd = stages.length ? stages[stages.length - 1].end_date : "";
    const nextStart = lastEnd ? addDaysLocal(lastEnd, 1) : "";
    setStages(prev => [...prev, { name: `Etapa ${prev.length + 1}`, start_date: nextStart, end_date: nextStart, notes: "" }]);
  }

  function removeStage(i) {
    setStages(prev => prev.filter((_, idx) => idx !== i));
  }

  function moveStage(i, dir) {
    setStages(prev => {
      const arr = [...prev];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return arr;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return arr;
    });
  }

  function addDaysLocal(dateStr, days) {
    const d = new Date(dateStr + "T00:00:00");
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  const canSign = signature && signedBy.trim() && stages.length > 0 && stages.every(s => s.start_date && s.end_date);

  if (loading) {
    return (
      <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-white" />
      </div>
    );
  }

  if (error && !doc) {
    return (
      <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full text-center">
          <AlertCircle className="w-10 h-10 mx-auto text-red-400 mb-3" />
          <p className="text-sm text-gray-600">{error}</p>
          <button onClick={onClose} className="mt-4 px-4 py-2 rounded-lg text-sm font-bold" style={{ background: BID_NAVY, color: BID_GOLD }}>Cerrar</button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center overflow-auto p-3">
      <div className="bg-white w-full max-w-3xl rounded-2xl mt-6 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 rounded-t-2xl" style={{ background: BID_NAVY }}>
          <h3 className="text-white font-bold text-sm flex items-center gap-2">
            <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} /> Editar y firmar cronograma
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white hover:bg-white/10"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          {/* Info */}
          <div className="flex flex-wrap gap-3 text-xs text-gray-500">
            <span>Folio: <strong style={{ color: BID_NAVY }}>{doc?.folio}</strong></span>
            <span>Cliente: <strong style={{ color: BID_NAVY }}>{doc?.client_name}</strong></span>
            {doc?.cronograma_version > 1 && <span className="px-2 py-0.5 rounded font-bold" style={{ background: "#FFF6D6", color: "#946800" }}>v{doc.cronograma_version}</span>}
          </div>

          {(doc?.cronograma_status === "borrador" || doc?.cronograma_status === "firmado_bid") && doc?.project_id && (
            <SugerenciaBidersPanel projectId={doc.project_id} />
          )}

          {/* Stages editor */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase text-gray-500">Etapas del cronograma</label>
              <button onClick={addStage} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold" style={{ background: BID_GOLD, color: BID_NAVY }}>
                <Plus className="w-3.5 h-3.5" /> Agregar etapa
              </button>
            </div>
            <div className="space-y-2">
              {stages.map((s, i) => (
                <div key={i} className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                  <div className="flex items-start gap-2">
                    <div className="flex flex-col gap-1 pt-1">
                      <button onClick={() => moveStage(i, -1)} disabled={i === 0} className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30">
                        <ChevronUp className="w-3.5 h-3.5" style={{ color: BID_NAVY }} />
                      </button>
                      <button onClick={() => moveStage(i, 1)} disabled={i === stages.length - 1} className="p-0.5 rounded hover:bg-gray-200 disabled:opacity-30">
                        <ChevronDown className="w-3.5 h-3.5" style={{ color: BID_NAVY }} />
                      </button>
                    </div>
                    <div className="flex-1 space-y-2">
                      <input
                        value={s.name}
                        onChange={e => updateStage(i, "name", e.target.value)}
                        placeholder="Nombre de la etapa"
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase">Inicio</label>
                          <input
                            type="date"
                            value={s.start_date}
                            onChange={e => updateStage(i, "start_date", e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-sm"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-gray-400 uppercase">Fin</label>
                          <input
                            type="date"
                            value={s.end_date}
                            onChange={e => updateStage(i, "end_date", e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-sm"
                          />
                        </div>
                      </div>
                    </div>
                    <button onClick={() => removeStage(i)} className="p-1.5 rounded-lg hover:bg-red-50 mt-1">
                      <Trash2 className="w-4 h-4 text-red-400" />
                    </button>
                  </div>
                </div>
              ))}
              {stages.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-4">No hay etapas. Agrega una para empezar.</p>
              )}
            </div>
          </div>

          {/* Signature section */}
          {!showSign ? (
            <button
              onClick={() => setShowSign(true)}
              disabled={stages.length === 0 || stages.some(s => !s.start_date || !s.end_date)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold disabled:opacity-40"
              style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 52 }}
            >
              <PenLine className="w-4 h-4" /> Firmar y enviar al cliente
            </button>
          ) : (
            <div className="space-y-3 border-t pt-4">
              <div>
                <label className="text-xs font-bold mb-1 block" style={{ color: BID_NAVY }}>Tu nombre (responsable de obra)</label>
                <input
                  value={signedBy}
                  onChange={e => setSignedBy(e.target.value)}
                  placeholder="Nombre completo"
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm"
                />
              </div>
              <div style={{ minHeight: 280 }}><SignaturePad onConfirm={setSignature} hideConfirm /></div>
              {error && <p className="text-xs text-red-500 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> {error}</p>}
              <div className="flex gap-2">
                <button onClick={() => { setShowSign(false); setSignature(null); setError(null); }} className="flex-1 py-3 rounded-xl text-sm font-bold border border-gray-200">Volver</button>
                <button
                  onClick={() => mutation.mutate()}
                  disabled={!canSign || mutation.isPending}
                  className="flex-1 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
                  style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 48 }}
                >
                  {mutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {mutation.isPending ? "Enviando…" : "Firmar y enviar"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
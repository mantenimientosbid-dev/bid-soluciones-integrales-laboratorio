import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { motion } from "framer-motion";
import {
  CheckCircle2, AlertCircle, Loader2, X, Camera, Upload,
  FileSignature, ChevronRight, MessageSquareWarning,
} from "lucide-react";
import SignaturePad from "@/components/workproof/SignaturePad";

// PANTALLA DE CONFIRMACIÓN DEL CIERRE POR EL CLIENTE (desde su portal).
// El cliente ve el MISMO checklist que llenó el técnico, confirma punto por
// punto, puede reportar si algo no quedó bien (con foto + comentario), y firma.
// Al firmar: si todo bien → completado; si hay problema → con_observaciones.
// DOBLE CIEGO: nunca muestra pago del técnico, costos ni margen.
export default function ClientConfirmClose({ order, onClose, onDone }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [techChecklist, setTechChecklist] = useState([]);
  const [techPhotos, setTechPhotos] = useState([]);
  const [confirmations, setConfirmations] = useState([]);
  const [observations, setObservations] = useState("");
  const [obsPhotos, setObsPhotos] = useState([]);
  const [sigOpen, setSigOpen] = useState(false);
  const [sigName, setSigName] = useState("");
  const [signatureUrl, setSignatureUrl] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);

  // Cargar el checklist + fotos del técnico (getClientEvidence)
  useEffect(() => {
    if (!order?.id) return;
    setLoading(true);
    base44.functions.invoke("getClientEvidence", { order_id: order.id })
      .then(res => {
        const data = res.data || {};
        setTechChecklist(data.checklist || []);
        setTechPhotos(data.photos || []);
        // Inicializar confirmaciones con las preguntas del técnico
        setConfirmations((data.checklist || []).map(c => ({
          question: c.question,
          technician_answer: c.answer,
          client_answer: null,
          comment: "",
          photo_url: null,
        })));
      })
      .catch(e => setError(e?.response?.data?.error || e?.message || "Error al cargar"))
      .finally(() => setLoading(false));
  }, [order?.id]);

  const setAnswer = (idx, answer) => {
    setConfirmations(prev => prev.map((c, i) =>
      i === idx ? { ...c, client_answer: c.client_answer === answer ? null : answer } : c
    ));
  };

  const setComment = (idx, comment) => {
    setConfirmations(prev => prev.map((c, i) => i === idx ? { ...c, comment } : c));
  };

  const handleObsPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setObsPhotos(prev => [...prev, file_url]);
    } catch (err) {
      setError("No se pudo subir la foto: " + (err?.message || ""));
    }
    e.target.value = "";
  };

  const handleProblemPhoto = async (idx, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setConfirmations(prev => prev.map((c, i) => i === idx ? { ...c, photo_url: file_url } : c));
    } catch (err) {
      setError("No se pudo subir la foto: " + (err?.message || ""));
    }
    e.target.value = "";
  };

  const handleSignatureConfirm = async (dataUrl) => {
    // Subir la firma
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], "firma_cliente.png", { type: blob.type });
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setSignatureUrl(file_url);
      setSigOpen(false);
    } catch (err) {
      setError("No se pudo guardar la firma: " + (err?.message || ""));
    }
  };

  const allAnswered = confirmations.length > 0 && confirmations.every(c => c.client_answer);
  const hasProblems = confirmations.some(c => c.client_answer === "No") || (observations.trim().length > 0);
  const canSubmit = allAnswered && signatureUrl && !submitting;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("confirmarCierreCliente", {
        order_id: order.id,
        checklist_confirmations: confirmations,
        signature_url: signatureUrl,
        signature_name: sigName || order.client_name || "Cliente",
        observations,
        observation_photos: obsPhotos,
      });
      const data = res.data || {};
      if (data.error) {
        setError(data.error);
      } else {
        setSubmitResult(data);
        if (onDone) onDone(data);
      }
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Error al confirmar");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 p-8 flex flex-col items-center">
        <Loader2 className="w-8 h-8 text-[#013144] animate-spin mb-3" />
        <p className="text-sm text-gray-500">Cargando el checklist del técnico…</p>
      </div>
    );
  }

  if (submitResult) {
    const isObs = submitResult.status === "con_observaciones";
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl border border-gray-100 p-8 text-center"
      >
        {isObs ? (
          <>
            <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-4">
              <MessageSquareWarning className="w-8 h-8 text-amber-600" />
            </div>
            <h2 className="font-bold text-lg text-[#0A1628] mb-2">Observación enviada</h2>
            <p className="text-sm text-gray-500 mb-6">
              {submitResult.message || "Tu observación fue enviada al equipo de BID. Te contactaremos para resolverlo."}
            </p>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
            <h2 className="font-bold text-lg text-[#0A1628] mb-2">¡Servicio confirmado!</h2>
            <p className="text-sm text-gray-500 mb-6">
              {submitResult.message || "Gracias por confirmar. Tu servicio quedó cerrado."}
            </p>
          </>
        )}
        <button
          onClick={onClose}
          className="px-6 py-3 rounded-xl font-bold text-sm text-white"
          style={{ backgroundColor: "#013144" }}
        >
          Volver a mis servicios
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-gray-100 overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-5" style={{ background: "linear-gradient(135deg,#013144,#012a37)" }}>
        <h2 className="font-bold text-white text-lg">Confirma tu servicio</h2>
        <p className="text-sm text-white/70 mt-1">
          Tu técnico cerró su parte. Revisa el checklist punto por punto y firma para cerrar tu servicio.
        </p>
      </div>

      <div className="px-6 py-5 space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <p className="text-xs text-red-700">{error}</p>
          </div>
        )}

        {/* Fotos del técnico (antes/después) — solo lectura */}
        {techPhotos.length > 0 && (
          <div>
            <h3 className="text-sm font-bold text-[#013144] mb-2">Evidencia del técnico</h3>
            <div className="grid grid-cols-4 gap-2">
              {techPhotos.slice(0, 8).map((p, i) => (
                <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border border-gray-200">
                  <img src={p.thumbnail_url || p.url} alt="" className="w-full h-16 object-cover" />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Checklist del técnico → cliente confirma */}
        {confirmations.length > 0 && (
          <div>
            <h3 className="text-sm font-bold text-[#013144] mb-3">Confirma punto por punto</h3>
            <div className="space-y-3">
              {confirmations.map((item, i) => (
                <div key={i} className="border border-gray-200 rounded-xl p-3">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="text-sm font-medium text-gray-700 flex-1">{item.question}</p>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                      item.technician_answer === "Sí" || item.technician_answer === "Si" ? "bg-green-100 text-green-700" :
                      item.technician_answer === "No" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"
                    }`}>
                      Técnico: {item.technician_answer || "—"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {["Sí", "No", "NA"].map(opt => {
                      const isActive = item.client_answer === opt;
                      const colors = {
                        "Sí": "#10B981",
                        "No": "#EF4444",
                        "NA": "#868E96",
                      };
                      const c = colors[opt];
                      return (
                        <button
                          key={opt}
                          onClick={() => setAnswer(i, opt)}
                          className="flex-1 py-2.5 rounded-lg font-bold text-sm transition-all active:scale-95"
                          style={{
                            minHeight: 42,
                            backgroundColor: isActive ? c : `${c}15`,
                            color: isActive ? "#fff" : c,
                            border: `1.5px solid ${c}${isActive ? "" : "30"}`,
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {/* Si marcó "No", pedir comentario + foto */}
                  {item.client_answer === "No" && (
                    <div className="mt-3 space-y-2">
                      <textarea
                        placeholder="¿Qué no quedó bien?"
                        value={item.comment}
                        onChange={e => setComment(i, e.target.value)}
                        rows={2}
                        className="w-full border border-red-200 rounded-lg px-3 py-2 text-sm resize-none"
                      />
                      <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        {item.photo_url ? "Foto subida ✓" : "Subir foto del problema"}
                        <input type="file" accept="image/*" className="hidden" onChange={e => handleProblemPhoto(i, e)} />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Observación general */}
        <div>
          <h3 className="text-sm font-bold text-[#013144] mb-2">¿Algo más que quieras comentar? (opcional)</h3>
          <textarea
            placeholder="Si algo no quedó bien, descríbelo aquí…"
            value={observations}
            onChange={e => setObservations(e.target.value)}
            rows={2}
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm resize-none"
          />
          {observations.trim() && (
            <div className="mt-2">
              <label className="flex items-center gap-2 text-xs text-gray-500 cursor-pointer">
                <Camera className="w-4 h-4" />
                Subir foto
                <input type="file" accept="image/*" className="hidden" onChange={handleObsPhoto} />
              </label>
              {obsPhotos.length > 0 && (
                <div className="flex gap-2 mt-2">
                  {obsPhotos.map((url, i) => (
                    <img key={i} src={url} alt="" className="w-16 h-16 rounded-lg object-cover border border-gray-200" />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Firma del cliente */}
        <div>
          <h3 className="text-sm font-bold text-[#013144] mb-2 flex items-center gap-1.5">
            <FileSignature className="w-4 h-4" /> Tu firma
          </h3>
          {signatureUrl ? (
            <div>
              <img src={signatureUrl} alt="Firma" className="w-full bg-white rounded-xl border-2 border-[#FFCC16] max-h-28 object-contain" />
              <button onClick={() => setSigOpen(true)} className="text-xs text-[#013144] font-bold underline mt-2">
                Re-hacer firma
              </button>
            </div>
          ) : (
            <button
              onClick={() => setSigOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-sm transition-all active:scale-95"
              style={{ minHeight: 52, backgroundColor: "#013144", color: "#FFCC16" }}
            >
              <FileSignature className="w-5 h-5" /> Firmar
            </button>
          )}
        </div>

        {/* Aviso sobre cierre automático */}
        <p className="text-[11px] text-gray-400 text-center">
          Si no firmas en 48 horas, el servicio se cerrará automáticamente.
        </p>

        {/* Botón enviar */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-base transition-all active:scale-95 disabled:opacity-40"
          style={{ minHeight: 56, backgroundColor: "#FFCC16", color: "#013144" }}
        >
          {submitting ? (
            <><Loader2 className="w-5 h-5 animate-spin" /> Enviando…</>
          ) : hasProblems ? (
            <><MessageSquareWarning className="w-5 h-5" /> Enviar observación</>
          ) : (
            <><CheckCircle2 className="w-5 h-5" /> Confirmar y cerrar servicio <ChevronRight className="w-5 h-5" /></>
          )}
        </button>
        {!allAnswered && (
          <p className="text-[11px] text-center text-gray-400 -mt-2">
            Responde todos los puntos del checklist para continuar.
          </p>
        )}
      </div>

      {/* Fullscreen signature overlay */}
      {sigOpen && (
        <div className="fixed inset-0 z-50 bg-[#F4F6F8] flex flex-col p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="font-bold text-[#013144]">Tu firma</p>
            <button onClick={() => setSigOpen(false)} className="p-2"><X className="w-5 h-5 text-[#013144]" /></button>
          </div>
          <input
            type="text"
            value={sigName}
            onChange={e => setSigName(e.target.value)}
            placeholder="Tu nombre"
            className="w-full border border-[#E9ECEF] rounded-xl px-3 py-3 text-sm text-[#013144] mb-3"
            style={{ minHeight: 48 }}
          />
          <div className="flex-1">
            <SignaturePad onConfirm={handleSignatureConfirm} />
          </div>
        </div>
      )}
    </motion.div>
  );
}
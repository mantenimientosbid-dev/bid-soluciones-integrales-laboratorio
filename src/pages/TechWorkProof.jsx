import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useWorkProofSync } from "@/hooks/useWorkProofSync";
import SignaturePad from "@/components/workproof/SignaturePad";
import VoiceRecorder from "@/components/workproof/VoiceRecorder";
import HomeButton from "@/components/HomeButton";
import WorkProofErrorBoundary from "@/components/workproof/WorkProofErrorBoundary";

async function compressImage(dataUrl, maxSize = 1280, quality = 0.7) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
      }
      try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}
import {
  Camera, CameraOff, CheckCircle, CloudOff, Loader2, X,
  MapPin, User, Calendar, ChevronRight, AlertCircle, Check, Upload,
  ArrowRight, AlertTriangle,
} from "lucide-react";

const PHOTO_SECTIONS = [
  { type: "BEFORE", label: "Antes", emoji: "📸", color: "#1E6F92" },
  { type: "AFTER", label: "Después", emoji: "📸", color: "#2E9E5B" },
];

function TechWorkProofInner() {
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get("order_id");
  const mode = params.get("mode");
  const fromBider = params.get("from") === "bider";
  const isBeforeMode = mode === "before";
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [technician, setTechnician] = useState(null);
  const [sigOpen, setSigOpen] = useState(false);
  const [sigName, setSigName] = useState("");
  const [photoError, setPhotoError] = useState(null);
  const [exitPrompt, setExitPrompt] = useState(false);

  useEffect(() => {
    base44.auth.me()
      .then(async u => {
        setUser(u);
        const techs = await base44.entities.Technician.filter({ email: u.email });
        if (techs.length > 0) setTechnician(techs[0]);
      })
      .catch(() => navigate("/bider"));
  }, [navigate]);

  const technicianId = technician?.id || user?.id || "";

  // Destino al finalizar según identidad: el técnico (bider) regresa a SU dashboard;
  // el admin que entra desde el Pipeline regresa al Pipeline. Robusto: se basa en rol/
  // technician record, no solo en el query param `from`.
  const isTechnicianUser = !!technician || (!!user && user.role !== 'admin');
  const destPath = (isTechnicianUser || fromBider) ? '/bider/dashboard' : '/admin/pipeline';

  const isProj = String(orderId || "").startsWith("proj:");
  const { data: order } = useQuery({
    queryKey: ["workproof-order", orderId],
    queryFn: async () => {
      if (isProj) {
        // proj: aún no tiene ServiceOrder real; traer info del proyecto vía
        // getMyJobStages (valida pertenencia del bider y devuelve
        // project_title/client_name). La evidencia se guarda igual (el
        // backend crea la orden real perezosamente).
        const r = await base44.functions.invoke("getMyJobStages", { order_id: orderId });
        const d = r?.data ?? r;
        return {
          client_name: d?.client_name || "",
          service_address: "",
          service_date: "",
          service_time: "",
          services: [{ service_name: d?.project_title || "Servicio" }],
        };
      }
      const r = await base44.entities.ServiceOrder.filter({ id: orderId });
      return r?.[0];
    },
    enabled: !!orderId,
  });

  const sync = useWorkProofSync(orderId, technicianId);
  const { draft, isOnline, syncState, error } = sync;

  useEffect(() => {
    if (order && draft) {
      sync.persist({ service_type: order.services?.[0]?.service_name || "" });
    }
  }, [order]);

  // Gestionar flag beforeOnly según el modo
  useEffect(() => {
    if (!draft) return;
    if (isBeforeMode && !draft.beforeOnly) {
      sync.persist({ beforeOnly: true });
    } else if (!isBeforeMode && draft.beforeOnly) {
      sync.persist({ beforeOnly: false });
    }
  }, [isBeforeMode, draft]);

  // En modo "before": volver al origen al guardar (online u offline)
  useEffect(() => {
    if (isBeforeMode && (syncState === "synced" || syncState === "pending")) {
      const t = setTimeout(() => navigate(destPath), 800);
      return () => clearTimeout(t);
    }
  }, [isBeforeMode, syncState, navigate, destPath]);

  // Respaldo: auto-redirect al dashboard ~2.5s tras guardar evidencia completa
  useEffect(() => {
    if (!isBeforeMode && syncState === "synced") {
      const t = setTimeout(() => navigate(destPath, { state: { justCompletedId: orderId } }), 2500);
      return () => clearTimeout(t);
    }
  }, [isBeforeMode, syncState, navigate, destPath, orderId]);

  if (!orderId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]">
        <p className="text-[#6C7576]">Falta el ID de la orden</p>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]">
        <Loader2 className="w-8 h-8 animate-spin text-[#013144]" />
      </div>
    );
  }

  const handlePhotoCapture = (type) => async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        // Comprimir imagen antes de guardar (evita crash por data URL enorme)
        const compressed = await compressImage(reader.result);
        // Guardar la foto INMEDIATAMENTE — el GPS es opcional y no bloqueante
        sync.addPhoto(type, compressed, null);
        // GPS en segundo plano (fire-and-forget, nunca bloquea)
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            () => {},
            () => {},
            { enableHighAccuracy: true, timeout: 3000 }
          );
        }
      } catch (err) {
        console.error("Error al procesar foto:", err);
        setPhotoError("No se pudo procesar la foto. Intenta de nuevo o usa 'Subir foto'.");
      }
    };
    reader.onerror = () => {
      setPhotoError("No se pudo leer el archivo de la foto.");
    };
    try {
      reader.readAsDataURL(file);
    } catch (err) {
      console.error("Error al leer foto:", err);
      setPhotoError("Error al leer la foto: " + (err.message || "desconocido"));
    }
    e.target.value = "";
  };

  const handleSignatureConfirm = (dataUrl) => {
    sync.setSignature(dataUrl);
    sync.setSignatureName(sigName || "Cliente");
    setSigOpen(false);
  };

  const checklist = Array.isArray(draft.checklist) ? draft.checklist : [];
  const photos = Array.isArray(draft.photos) ? draft.photos : [];
  const allChecklistAnswered = checklist.every(c => c.answer);
  const hasBeforePhotos = photos.some(p => p.type === "BEFORE");
  const hasAfterPhotos = photos.some(p => p.type === "AFTER");
  const hasAnyPhoto = photos.length > 0;
  // Cuenta firma ya guardada en backend (signature_saved) y fotos ya guardadas (con id)
  const hasSignature = !!draft.signature_data || !!draft.signature_saved;
  const canFinalize = allChecklistAnswered && hasAnyPhoto && hasAfterPhotos && hasSignature;
  const beforePhotos = photos.filter(p => p.type === "BEFORE");
  const afterPhotos = photos.filter(p => p.type === "AFTER");

  // Lista específica de requisitos faltantes para mostrar bajo el botón Finalizar
  const missingReqs = [];
  if (!hasBeforePhotos) missingReqs.push("foto Antes");
  if (!hasAfterPhotos) missingReqs.push("foto Después");
  if (!allChecklistAnswered) {
    const pendingN = checklist.filter(c => !c.answer).length;
    missingReqs.push(`${pendingN} ítem${pendingN === 1 ? "" : "s"} del checklist`);
  }
  if (!hasSignature) missingReqs.push("firma del cliente");

  const renderCapture = (type) => {
    const sec = PHOTO_SECTIONS.find(s => s.type === type);
    return (
      <div className="flex gap-2">
        <label className="flex-1 flex flex-col items-center justify-center gap-1 rounded-xl py-4 font-bold cursor-pointer transition-all active:scale-95"
          style={{ minHeight: 56, backgroundColor: `${sec.color}15`, color: sec.color, border: `2px solid ${sec.color}30` }}>
          <Camera className="w-5 h-5" />
          <span className="text-xs">Tomar foto</span>
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoCapture(type)} />
        </label>
        <label className="flex-1 flex flex-col items-center justify-center gap-1 rounded-xl py-4 font-bold cursor-pointer transition-all active:scale-95"
          style={{ minHeight: 56, backgroundColor: `${sec.color}15`, color: sec.color, border: `2px solid ${sec.color}30` }}>
          <Upload className="w-5 h-5" />
          <span className="text-xs">Subir foto</span>
          <input type="file" accept="image/*" className="hidden" onChange={handlePhotoCapture(type)} />
        </label>
      </div>
    );
  };

  const renderThumbs = (type, withRemove) => {
    const items = photos.map((ph, i) => ({ ph, i })).filter(x => x.ph.type === type);
    if (!items.length) return null;
    const sec = PHOTO_SECTIONS.find(s => s.type === type);
    return (
      <div className="flex gap-2 overflow-x-auto pb-1 mt-2">
        {items.map(({ ph, i }) => (
          <div key={i} className="relative shrink-0">
            <img src={ph.dataUrl} alt="" className="w-16 h-16 rounded-lg object-cover border-2" style={{ borderColor: sec.color }} />
            {withRemove && (
              <button onClick={() => sync.removePhoto(i)} className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center">
                <X className="w-3 h-3" />
              </button>
            )}
            <span className="absolute bottom-0 left-0 right-0 text-[8px] text-center bg-black/50 text-white rounded-b-lg py-0.5 uppercase font-bold">{type}</span>
          </div>
        ))}
      </div>
    );
  };

  const handleFinalize = () => {
    sync.sync();
  };

  const handleBeforeSave = () => {
    sync.sync();
  };

  // --- Cierre seguro y aditivo ---
  const hasCaptured = photos.length > 0 || checklist.some(c => c.answer) || !!draft.signature_data;
  const canSaveCurrent = isBeforeMode ? hasBeforePhotos : canFinalize;
  const isIncomplete = hasCaptured && !canSaveCurrent && syncState !== "synced";

  const navigateToDashboard = () => {
    navigate(destPath, { state: { justCompletedId: orderId } });
  };

  const handleAttemptClose = () => {
    if (syncState === "syncing") return; // no interrumpir subida en curso
    if (syncState === "synced") { navigateToDashboard(); return; }
    if (!hasCaptured) { navigateToDashboard(); return; }
    if (isIncomplete) {
      setExitPrompt(true);
    } else {
      // completo pero no subido: el borrador ya está en localStorage, puede finalizar después
      navigateToDashboard();
    }
  };

  const handleSaveDraftAndExit = () => {
    // Marca el borrador como pendiente para que se suba cuando regrese; nunca borra datos
    sync.persist({ pending_sync: true });
    navigateToDashboard();
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-32">
      {/* Top bar */}
      <div className="sticky top-0 z-30 bg-[#013144] text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HomeButton variant="dark" />
          <div>
            <p className="font-bold text-sm leading-tight">Registro Digital de Servicio</p>
            <p className="text-[10px] opacity-60">Evidencia de cierre</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
            style={{ backgroundColor: isOnline ? "rgba(46,158,91,0.2)" : "rgba(224,49,49,0.2)" }}>
            {isOnline ? <CheckCircle className="w-3.5 h-3.5 text-green-400" /> : <CloudOff className="w-3.5 h-3.5 text-red-400" />}
            <span className={isOnline ? "text-green-400" : "text-red-400"}>{isOnline ? "En línea" : "Sin señal"}</span>
          </div>
          <button onClick={handleAttemptClose} className="p-2 -mr-1" aria-label="Cerrar">
            <X className="w-5 h-5 text-white" />
          </button>
        </div>
      </div>

      <div className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Order info (auto-filled) */}
        {order && (
          <div className="bg-white rounded-2xl p-4 border-l-4 border-[#FFCC16]">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#FFCC16] mb-2">Servicio en curso</p>
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center gap-2 text-[#013144]">
                <User className="w-4 h-4 text-[#6C7576]" />
                <span className="font-semibold">{order.client_name}</span>
              </div>
              <div className="flex items-center gap-2 text-[#013144]">
                <MapPin className="w-4 h-4 text-[#6C7576]" />
                <span className="truncate">{order.service_address}</span>
              </div>
              <div className="flex items-center gap-2 text-[#6C7576] text-xs">
                <Calendar className="w-3.5 h-3.5" />
                {order.service_date} — {order.service_time}
              </div>
            </div>
          </div>
        )}

        {/* SECTION 1: PHOTOS */}
        <section className="bg-white rounded-2xl p-4">
          <h2 className="font-bold text-[#013144] text-sm mb-3 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#FFCC16] text-[#013144] flex items-center justify-center text-xs font-bold">1</span>
            {isBeforeMode ? "Foto Antes del Servicio" : "Fotos del servicio"}
          </h2>

          {isBeforeMode ? (
            <>
              {renderCapture("BEFORE")}
              {renderThumbs("BEFORE", true)}
              {!hasBeforePhotos && (
                <p className="text-xs text-[#ADB5BD] text-center py-2">Toma al menos una foto para continuar</p>
              )}
            </>
          ) : (
            <>
              {/* Antes: ya capturadas (solo lectura) o captura si faltan */}
              <div className="mb-3">
                <p className="text-xs font-bold mb-1.5" style={{ color: "#1E6F92" }}>Antes</p>
                {hasBeforePhotos ? (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {beforePhotos.map((ph, i) => (
                      <img key={i} src={ph.dataUrl} alt="" className="w-16 h-16 rounded-lg object-cover border-2" style={{ borderColor: "#1E6F92" }} />
                    ))}
                  </div>
                ) : (
                  <>
                    {renderCapture("BEFORE")}
                    {renderThumbs("BEFORE", true)}
                  </>
                )}
              </div>
              {/* Después: captura */}
              <div>
                <p className="text-xs font-bold mb-1.5" style={{ color: "#2E9E5B" }}>Después</p>
                {renderCapture("AFTER")}
                {renderThumbs("AFTER", true)}
              </div>
            </>
          )}

          {photoError && (
            <p className="text-xs text-red-500 text-center py-2 flex items-center justify-center gap-1">
              <AlertCircle className="w-3 h-3" /> {photoError}
            </p>
          )}
        </section>

        {!isBeforeMode && (<>
        {/* SECTION 2: CHECKLIST */}
        <section className="bg-white rounded-2xl p-4">
          <h2 className="font-bold text-[#013144] text-sm mb-3 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#FFCC16] text-[#013144] flex items-center justify-center text-xs font-bold">2</span>
            Checklist
          </h2>
          <div className="space-y-3">
            {checklist.map((item, i) => (
              <div key={i} className="border-b border-[#E9ECEF] pb-3 last:border-0">
                <p className="text-sm text-[#013144] font-medium mb-2">{item.question}</p>
                <div className="flex gap-2">
                  {["Si", "No", "NA"].map(opt => {
                    const isActive = item.answer === opt;
                    const colors = {
                      Si: { active: "#2E9E5B", inactive: "#2E9E5B" },
                      No: { active: "#E03131", inactive: "#E03131" },
                      NA: { active: "#868E96", inactive: "#868E96" },
                    };
                    const c = colors[opt];
                    return (
                      <button
                        key={opt}
                        onClick={() => sync.setChecklistAnswer(i, isActive ? null : opt)}
                        className="flex-1 py-3 rounded-lg font-bold text-sm transition-all active:scale-95"
                        style={{
                          minHeight: 48,
                          backgroundColor: isActive ? c.active : `${c.inactive}15`,
                          color: isActive ? "#fff" : c.inactive,
                          border: `1.5px solid ${c.inactive}${isActive ? "" : "30"}`,
                        }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 3: NOTE */}
        <section className="bg-white rounded-2xl p-4">
          <h2 className="font-bold text-[#013144] text-sm mb-3 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#FFCC16] text-[#013144] flex items-center justify-center text-xs font-bold">3</span>
            Nota (opcional)
          </h2>
          <VoiceRecorder onRecorded={sync.setVoiceNote} existingUrl={draft.voice_note_url} />
          <textarea
            value={draft.close_note || ""}
            onChange={e => sync.setCloseNote(e.target.value)}
            placeholder="O escribe una nota…"
            rows={2}
            className="w-full mt-3 border border-[#E9ECEF] rounded-xl px-3 py-2 text-sm text-[#013144] resize-none"
          />
        </section>

        {/* SECTION 4: SIGNATURE */}
        <section className="bg-white rounded-2xl p-4">
          <h2 className="font-bold text-[#013144] text-sm mb-3 flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#FFCC16] text-[#013144] flex items-center justify-center text-xs font-bold">4</span>
            Firma del cliente
          </h2>
          {draft.signature_data ? (
            <div>
              <img src={draft.signature_data} alt="Firma" className="w-full bg-white rounded-xl border-2 border-[#FFCC16] max-h-32 object-contain" />
              <div className="flex items-center justify-between mt-2">
                <span className="flex items-center gap-1 text-xs text-green-600 font-semibold">
                  <Check className="w-4 h-4" /> Firma capturada
                </span>
                <button onClick={() => setSigOpen(true)} className="text-xs text-[#013144] font-bold underline">
                  Re-hacer
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setSigOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-5 rounded-xl font-bold text-lg transition-all active:scale-95"
              style={{ minHeight: 64, backgroundColor: "#013144", color: "#FFCC16" }}
            >
              ✍️ Firma del cliente
            </button>
          )}
        </section>
        </>)}
      </div>

      {/* Sticky bottom: Finalizar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E9ECEF] px-4 py-3 max-w-md mx-auto">
        {error && (
          <div className="mb-2 p-2 rounded-lg bg-red-50 border border-red-200">
            <div className="flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
              <p className="text-[11px] text-red-700 break-words whitespace-pre-wrap max-h-28 overflow-y-auto flex-1 leading-snug">{error}</p>
            </div>
            <button
              onClick={() => { try { navigator.clipboard?.writeText(error); } catch (_) {} }}
              className="text-[10px] text-red-700 font-bold underline mt-1"
            >
              Copiar error
            </button>
          </div>
        )}
        {syncState === "synced" ? (
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 py-1 text-green-600 font-bold text-sm">
              <CheckCircle className="w-5 h-5" /> {isBeforeMode ? "¡Fotos antes guardadas!" : "¡Evidencia guardada!"}
            </div>
            {!isBeforeMode && (
              <button
                onClick={navigateToDashboard}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-lg transition-all active:scale-95"
                style={{ minHeight: 56, backgroundColor: "#013144", color: "#FFCC16" }}
              >
                Volver a mis trabajos <ArrowRight className="w-5 h-5" />
              </button>
            )}
          </div>
        ) : syncState === "pending" ? (
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2 py-3 text-[#FFCC16] font-bold bg-[#013144] rounded-xl text-center text-xs px-3">
              <CloudOff className="w-5 h-5 shrink-0" />
              {isOnline ? "Pendiente de subir" : "Guardado. Se subirá cuando haya internet."}
            </div>
            {isOnline && (
              <button
                onClick={() => sync.sync()}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all active:scale-95"
                style={{ minHeight: 48, backgroundColor: "#013144", color: "#FFCC16" }}
              >
                <Upload className="w-4 h-4" /> Volver a subir
              </button>
            )}
          </div>
        ) : isBeforeMode ? (
          <button
            onClick={handleBeforeSave}
            disabled={!hasBeforePhotos || syncState === "syncing"}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-lg transition-all active:scale-95 disabled:opacity-40"
            style={{ minHeight: 60, backgroundColor: "#FFCC16", color: "#013144" }}
          >
            {syncState === "syncing" ? (
              <><Loader2 className="w-5 h-5 animate-spin" /> Guardando…</>
            ) : (
              <>📸 Guardar fotos y volver</>
            )}
          </button>
        ) : (
          <button
            onClick={handleFinalize}
            disabled={!canFinalize || syncState === "syncing"}
            className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-lg transition-all active:scale-95 disabled:opacity-40"
            style={{ minHeight: 60, backgroundColor: "#FFCC16", color: "#013144" }}
          >
            {syncState === "syncing" ? (
              <><Loader2 className="w-5 h-5 animate-spin" /> Guardando…</>
            ) : (
              <>✅ Finalizar</>
            )}
          </button>
        )}
        {!canFinalize && (syncState === "idle" || syncState === "pending") && !isBeforeMode && (
          <p className="text-[10px] text-center text-[#6C7576] mt-1.5">
            {missingReqs.length ? `Falta: ${missingReqs.join(", ")}` : "Completa los requisitos para finalizar"}
          </p>
        )}
        {isBeforeMode && !hasBeforePhotos && syncState === "idle" && (
          <p className="text-[10px] text-center text-[#ADB5BD] mt-1.5">Toma o sube al menos una foto</p>
        )}
      </div>

      {/* Fullscreen signature overlay */}
      {sigOpen && (
        <div className="fixed inset-0 z-50 bg-[#F4F6F8] flex flex-col p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="font-bold text-[#013144]">Firma del cliente</p>
            <button onClick={() => setSigOpen(false)} className="p-2"><X className="w-5 h-5 text-[#013144]" /></button>
          </div>
          <input
            type="text"
            value={sigName}
            onChange={e => setSigName(e.target.value)}
            placeholder="Nombre de quien firma"
            className="w-full border border-[#E9ECEF] rounded-xl px-3 py-3 text-sm text-[#013144] mb-3"
            style={{ minHeight: 48 }}
          />
          <div className="flex-1">
            <SignaturePad onConfirm={handleSignatureConfirm} />
          </div>
        </div>
      )}

      {/* Diálogo de cierre con registro incompleto */}
      {exitPrompt && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-6 h-6 shrink-0" style={{ color: "#C2410C" }} />
              <p className="font-bold text-lg" style={{ color: "#013144" }}>Registro incompleto</p>
            </div>
            <p className="text-sm text-gray-500 mb-5">Tu registro está incompleto. ¿Quieres salir? Lo que ya capturaste se guarda como borrador para que puedas continuar después.</p>
            <div className="space-y-2">
              <button onClick={() => setExitPrompt(false)}
                className="w-full py-3.5 rounded-xl font-bold text-sm active:scale-95 transition-transform"
                style={{ minHeight: 52, backgroundColor: "#013144", color: "#FFCC16" }}>
                Seguir aquí
              </button>
              <button onClick={handleSaveDraftAndExit}
                className="w-full py-3.5 rounded-xl font-bold text-sm active:scale-95 transition-transform"
                style={{ minHeight: 52, backgroundColor: "#FFCC16", color: "#013144" }}>
                Guardar borrador y salir
              </button>
              <button onClick={navigateToDashboard}
                className="w-full py-3.5 rounded-xl font-bold text-sm text-gray-600 active:scale-95 transition-transform"
                style={{ minHeight: 52, backgroundColor: "#F4F6F8" }}>
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TechWorkProof() {
  return (
    <WorkProofErrorBoundary>
      <TechWorkProofInner />
    </WorkProofErrorBoundary>
  );
}
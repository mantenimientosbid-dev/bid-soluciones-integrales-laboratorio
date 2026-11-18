import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";

const STORAGE_KEY = (orderId) => `workproof_draft_${orderId}`;
const CONSENT_VERSION = "v1.0";

const DEFAULT_CHECKLIST = [
  "¿Se completó el servicio solicitado?",
  "¿Se verificó el funcionamiento correcto?",
  "¿Se limpió el área de trabajo?",
  "¿Se informó al cliente del resultado?",
];

async function dataUrlToFile(dataUrl, filename) {
  if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.includes(",")) return null;
  // Método principal: fetch del dataURL → Blob real con tipo MIME correcto
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    const ext = (blob.type || "image/jpeg").split("/")[1] || "jpg";
    return new File([blob], filename || `upload_${Date.now()}.${ext}`, { type: blob.type });
  } catch {
    // Fallback: decodificación manual base64 → Blob → File
    try {
      const [meta, base64] = dataUrl.split(",");
      const mime = (meta.match(/:(.*?);/) || ["", "application/octet-stream"])[1];
      const binary = atob(base64);
      const arr = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
      const blob = new Blob([arr], { type: mime });
      if (blob.size === 0) return null;
      const ext = (mime || "image/jpeg").split("/")[1] || "jpg";
      return new File([blob], filename || `upload_${Date.now()}.${ext}`, { type: mime });
    } catch {
      return null;
    }
  }
}

async function generateHash(data) {
  try {
    const encoder = new TextEncoder();
    const buf = await crypto.subtle.digest("SHA-256", encoder.encode(data));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return Date.now().toString(36);
  }
}

function getGps() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}

function loadDraft(orderId, technicianId) {
  const defaults = {
    order_id: orderId,
    technician_id: technicianId,
    workProofId: null,
    photos: [],
    checklist: DEFAULT_CHECKLIST.map(q => ({ question: q, answer: null, comment: "", photo_data: null, required: false, id: null })),
    close_note: "",
    voice_note_data: null,
    voice_note_url: null,
    signature_data: null,
    signature_saved: false,
    captured_at: new Date().toISOString(),
    pending_sync: false,
    beforeOnly: false,
  };
  const raw = localStorage.getItem(STORAGE_KEY(orderId));
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      // Merge with defaults to guard against missing fields from older drafts
      const merged = { ...defaults, ...parsed };
      // Ensure arrays exist (guard against corrupted drafts)
      if (!Array.isArray(merged.photos)) merged.photos = [];
      if (!Array.isArray(merged.checklist)) merged.checklist = defaults.checklist;
      return merged;
    } catch { /* fallthrough */ }
  }
  return defaults;
}

export function useWorkProofSync(orderId, technicianId) {
  const [draft, setDraft] = useState(null);
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [syncState, setSyncState] = useState("idle");
  const [error, setError] = useState(null);
  const syncLock = useRef(false);
  const prevOnline = useRef(typeof navigator !== "undefined" ? navigator.onLine : true);

  // Load draft + hidratar con evidencia ya guardada en el backend (foto Antes, checklist, firma)
  // Las entidades hijas de WorkProof son solo-lectura-admin, así que se obtienen vía la función
  // backend getMyWorkProof (service role). Esto cuenta la foto Antes tomada en "Llegué" aunque el
  // localStorage esté vacío (otra sesión / caché limpio / otro dispositivo).
  useEffect(() => {
    if (!orderId) return;
    const local = loadDraft(orderId, technicianId);
    setDraft(local);

    let cancelled = false;
    (async () => {
      try {
        const resp = await base44.functions.invoke("getMyWorkProof", { order_id: orderId });
        const data = resp?.data || {};
        if (cancelled || !data || data.error || !data.hasProof) return;

        setDraft(prev => {
          if (!prev) return prev;
          // Fotos ya guardadas: solo añadimos las que NO estén ya en el borrador local (por id o url)
          const existingPhotoIds = new Set((prev.photos || []).map(p => p.id).filter(Boolean));
          const savedPhotos = (data.photos || []).filter(p => !existingPhotoIds.has(p.id)).map(p => ({
            id: p.id, type: p.type, dataUrl: p.url, url: p.url,
            geo: null, captured_at: p.captured_at || new Date().toISOString(),
          }));
          const mergedPhotos = [...(prev.photos || []), ...savedPhotos];

          // Checklist: fusionar respuestas ya guardadas (por question) si el borrador local no las tiene
          const savedByQuestion = {};
          (data.checklist || []).forEach(c => { if (c.answer) savedByQuestion[c.question] = c; });
          const mergedChecklist = (prev.checklist || []).map(item => {
            if (item.answer || item.id) return item; // el local ya tiene respuesta o ya está enlazado
            const saved = savedByQuestion[item.question];
            if (saved) return { ...item, answer: saved.answer, comment: saved.comment || item.comment, id: saved.id, completed_at: saved.completed_at };
            return item;
          });

          // Firma: si ya existe en el backend, marcar como guardada (no bloquea finalizar)
          const signature_saved = prev.signature_saved || !!data.hasSignature;
          const signature_data = prev.signature_data || data.signatureUrl || null;

          const next = {
            ...prev,
            workProofId: prev.workProofId || data.workProofId || null,
            photos: mergedPhotos,
            checklist: mergedChecklist,
            signature_saved,
            signature_data,
          };
          try { localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(next)); } catch (_) {}
          return next;
        });
      } catch (_) { /* no bloquear si la hidratación falla */ }
    })();

    return () => { cancelled = true; };
  }, [orderId, technicianId]);

  // Persist on change
  const persist = useCallback((next) => {
    setDraft(prev => {
      const merged = { ...prev, ...next };
      localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(merged));
      return merged;
    });
  }, [orderId]);

  // Online/offline listeners
  useEffect(() => {
    const on = () => { setIsOnline(true); };
    const off = () => { setIsOnline(false); };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // Auto-sync: UN intento al montar con draft pendiente, o UN intento al regresar la conexión
  useEffect(() => {
    const justCameOnline = isOnline && !prevOnline.current;
    prevOnline.current = isOnline;
    if (isOnline && draft?.pending_sync && !syncLock.current && (justCameOnline || syncState === "idle")) {
      doSync();
    }
  }, [isOnline, draft?.pending_sync, syncState]);



  // --- Draft mutations ---

  const addPhoto = useCallback((type, dataUrl, geo) => {
    setDraft(prev => {
      if (!prev) return prev;
      const photos = Array.isArray(prev.photos) ? prev.photos : [];
      const photo = { type, dataUrl, geo, captured_at: new Date().toISOString(), id: null };
      const next = { ...prev, photos: [...photos, photo] };
      try {
        localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(next));
      } catch (storageErr) {
        console.error("localStorage lleno o error al guardar:", storageErr);
      }
      return next;
    });
  }, [orderId]);

  const removePhoto = useCallback((idx) => {
    setDraft(prev => {
      const next = { ...prev, photos: prev.photos.filter((_, i) => i !== idx) };
      localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(next));
      return next;
    });
  }, [orderId]);

  const setChecklistAnswer = useCallback((idx, answer) => {
    setDraft(prev => {
      const checklist = prev.checklist.map((item, i) =>
        i === idx ? { ...item, answer, completed_at: answer ? new Date().toISOString() : null } : item
      );
      const next = { ...prev, checklist };
      localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(next));
      return next;
    });
  }, [orderId]);

  const setChecklistComment = useCallback((idx, comment) => {
    setDraft(prev => {
      const checklist = prev.checklist.map((item, i) => i === idx ? { ...item, comment } : item);
      const next = { ...prev, checklist };
      localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(next));
      return next;
    });
  }, [orderId]);

  const setCloseNote = useCallback((note) => persist({ close_note: note }), [persist]);
  const setVoiceNote = useCallback((data) => persist({ voice_note_data: data }), [persist]);
  const setSignature = useCallback((sigData) => persist({ signature_data: sigData, signature_saved: false }), [persist]);

  // --- Sync ---

  const doSync = useCallback(async () => {
    if (!draft || syncLock.current) return;
    if (!navigator.onLine) {
      persist({ pending_sync: true });
      setSyncState("pending");
      return;
    }
    syncLock.current = true;
    setSyncState("syncing");
    setError(null);
    const uploadErrors = [];

    try {
      // 1. Subir fotos NUEVAS (UploadFile es integración, funciona para técnicos; las entidades
      //    WorkProof/WorkProofPhoto se crean en el backend seguro, no aquí).
      const photoPayload = [];
      for (let i = 0; i < draft.photos.length; i++) {
        const ph = draft.photos[i];
        if (ph.id) continue;
        const file = await dataUrlToFile(ph.dataUrl, `foto_${ph.type}_${i}.jpg`);
        if (!file || file.size === 0) { uploadErrors.push(`Foto ${ph.type || ""}: archivo vacío o inválido`); photoPayload.push({ localId: String(i), type: ph.type, url: null, captured_at: ph.captured_at }); continue; }
        try {
          const { file_url } = await base44.integrations.Core.UploadFile({ file });
          photoPayload.push({ localId: String(i), type: ph.type, url: file_url, geo_lat: ph.geo?.lat ?? null, geo_lng: ph.geo?.lng ?? null, captured_at: ph.captured_at });
        } catch (e) {
          uploadErrors.push(`Foto ${ph.type || ""}: ${e.message || String(e)}`);
          photoPayload.push({ localId: String(i), type: ph.type, url: null, error: e.message || String(e), captured_at: ph.captured_at });
        }
      }

      // 2. Nota de voz
      let voice_note_url = draft.voice_note_url || null;
      if (draft.voice_note_data && !voice_note_url) {
        const file = await dataUrlToFile(draft.voice_note_data, "nota_voz.webm");
        if (file && file.size > 0) {
          try { const res = await base44.integrations.Core.UploadFile({ file }); voice_note_url = res.file_url; } catch (e) { uploadErrors.push(`Nota de voz: ${e.message || String(e)}`); }
        }
      }

      // 3. Firma
      let signaturePayload = null;
      if (draft.signature_data && !draft.signature_saved) {
        const file = await dataUrlToFile(draft.signature_data, "firma_cliente.png");
        if (file && file.size > 0) {
          try {
            const { file_url } = await base44.integrations.Core.UploadFile({ file });
            const geo = await getGps();
            const hash = await generateHash(`${draft.signature_name || ""}|${Date.now()}|${draft.order_id}`);
            signaturePayload = {
              url: file_url,
              name: draft.signature_name || "Cliente",
              timestamp: new Date().toISOString(),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Mexico_City",
              device: navigator.userAgent?.slice(0, 120) || "unknown",
              geo_lat: geo?.lat ?? null,
              geo_lng: geo?.lng ?? null,
              hash,
              consent_version: CONSENT_VERSION,
              };
              } catch (e) { uploadErrors.push(`Firma: ${e.message || String(e)}`); }
        }
      }

      // 4. Checklist (con fotos de items si las hay)
      const checklistPayload = [];
      for (let i = 0; i < draft.checklist.length; i++) {
        const item = draft.checklist[i];
        if (!item.answer || item.id) continue;
        let photo_url = item.photo_url || null;
        if (item.photo_data) {
          const file = await dataUrlToFile(item.photo_data, `checklist_${i}.jpg`);
          if (file && file.size > 0) {
            try { const res = await base44.integrations.Core.UploadFile({ file }); photo_url = res.file_url; } catch (e) { uploadErrors.push(`Checklist foto: ${e.message || String(e)}`); }
          }
        }
        checklistPayload.push({ index: i, question: item.question, answer: item.answer, comment: item.comment || "", photo_url, required: item.required || false, completed_at: item.completed_at || new Date().toISOString() });
      }

      // 5. ¿Puede finalizar? Cuenta evidencia YA guardada (foto Antes con id, firma guardada) +
      //    evidencia nueva subida ahora. No exige re-capturar lo ya guardado en WorkProof.
      const newPhotoIndices = draft.photos.map((ph, i) => ph.id ? -1 : i).filter(i => i >= 0);
      const allNewPhotosUploaded = newPhotoIndices.every(i => photoPayload.find(pp => pp.localId === String(i) && pp.url));
      const allChecklistAnswered = draft.checklist.every(c => c.answer);
      const hasAnyPhoto = draft.photos.length > 0; // incluye fotos ya guardadas (con id) + nuevas
      const hasSignature = !!signaturePayload || !!draft.signature_saved;
      const canFinalize = !draft.beforeOnly
        && hasAnyPhoto
        && allNewPhotosUploaded
        && allChecklistAnswered
        && hasSignature;

      // Lista específica de requisitos faltantes (para mensaje claro)
      const missing = [];
      if (draft.beforeOnly) missing.push("Modo 'solo antes' activo (no es cierre)");
      if (!hasAnyPhoto) missing.push("Faltan fotos (Antes o Después)");
      else {
        const hasBefore = draft.photos.some(p => p.type === "BEFORE");
        const hasAfter = draft.photos.some(p => p.type === "AFTER");
        if (!hasBefore) missing.push("Falta la foto Antes");
        if (!hasAfter) missing.push("Falta la foto Después");
      }
      if (!allNewPhotosUploaded) missing.push("Algunas fotos no se subieron");
      if (!allChecklistAnswered) {
        const pending = draft.checklist.filter(c => !c.answer);
        missing.push(`Faltan ${pending.length} ítems del checklist`);
      }
      if (!hasSignature) missing.push("Falta la firma del cliente");

      // 6. Llamar a la FUNCIÓN BACKEND SEGURA (crea WorkProof + hijas con service role tras validar asignación)
      const response = await base44.functions.invoke("saveWorkProofForTechnician", {
        order_id: draft.order_id,
        work_proof_id: draft.workProofId,
        close_note: draft.close_note || "",
        voice_note_url,
        before_only: !!draft.beforeOnly,
        finalize: canFinalize,
        captured_at: draft.captured_at,
        photos: photoPayload.filter(p => p.url),
        checklist: checklistPayload,
        signature: signaturePayload,
      });
      const data = response?.data || {};

      if (data.error) {
        // Error real de autorización/validación: mostrarlo, no silenciar.
        setError(data.error);
        persist({ pending_sync: true });
        setSyncState("pending");
        return;
      }

      // 7. Mapear IDs devueltos al draft
      const nextPhotos = draft.photos.map((ph, i) => {
        const mapped = (data.photoIds || []).find(p => p.localId === String(i));
        return mapped ? { ...ph, id: mapped.id } : ph;
      });
      const nextChecklist = draft.checklist.map((item, i) => {
        const mapped = (data.checklistIds || []).find(c => c.index === i);
        return mapped ? { ...item, id: mapped.id } : item;
      });
      const next = {
        ...draft,
        workProofId: data.workProofId || draft.workProofId,
        photos: nextPhotos,
        checklist: nextChecklist,
        voice_note_url: data.voiceNoteUrl || voice_note_url || draft.voice_note_url,
        signature_saved: !!data.signatureSaved || draft.signature_saved,
      };
      localStorage.setItem(STORAGE_KEY(orderId), JSON.stringify(next));
      setDraft(next);

      // 8. Estado final
      const failed = data.failed || [];
      if (failed.length > 0) {
        setError([...uploadErrors, ...failed].join(" · "));
        persist({ pending_sync: true });
        setSyncState("pending");
      } else if (data.status === "Completed") {
        localStorage.removeItem(STORAGE_KEY(orderId));
        setSyncState("synced");
      } else if (draft.beforeOnly) {
        setSyncState("synced");
      } else {
        // Mensaje específico: prioriza errores de subida/backend; si no los hay, lista qué requisito falta
        const reasons = [...uploadErrors, ...(data.failed || [])];
        const msg = reasons.length
          ? reasons.join(" · ")
          : (missing.length ? `No se pudo finalizar. Falta: ${missing.join(", ")}` : "No se pudo finalizar");
        setError(msg);
        persist({ pending_sync: true });
        setSyncState("pending");
      }
    } catch (e) {
      const msg = e?.response?.data?.error || e?.data?.error || e?.message || "Error al guardar evidencia";
      setError(msg);
      persist({ pending_sync: true });
      setSyncState("pending");
    } finally {
      syncLock.current = false;
    }
  }, [draft, orderId, persist]);

  const captureGps = useCallback(() => getGps(), []);

  return {
    draft, isOnline, syncState, error,
    addPhoto, removePhoto,
    setChecklistAnswer, setChecklistComment,
    setCloseNote, setVoiceNote, setSignature,
    setSignatureName: (name) => persist({ signature_name: name }),
    captureGps, persist,
    sync: doSync,
  };
}
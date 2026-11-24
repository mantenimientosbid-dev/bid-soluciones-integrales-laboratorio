import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Revisión de cambios entre las regiones del editor y el snapshot de la escena.
// Nunca sincroniza sola: muestra la comparación y el usuario elige qué hacer.
export default function SceneSyncDialog({ open, onClose, sessionId, sourceImageId, onApplied }) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const { data: preview, isLoading, refetch } = useQuery({
    queryKey: ["scene-sync", sessionId, sourceImageId, open],
    queryFn: async () => {
      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "sync_preview", session_id: sessionId, source_image_id: sourceImageId,
      });
      return res?.data ?? res;
    },
    enabled: open && !!sessionId,
  });

  const apply = async (mode) => {
    setBusy(mode);
    setError("");
    try {
      const res = await base44.functions.invoke("visualSceneEngine", {
        action: "sync_apply",
        session_id: sessionId,
        source_image_id: sourceImageId,
        mode,
        reason,
        expected_version: preview?.scene?.version,
      });
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);

      queryClient.invalidateQueries({ queryKey: ["visual-scenes", sessionId] });
      queryClient.invalidateQueries({ queryKey: ["scene-elements"] });
      queryClient.invalidateQueries({ queryKey: ["scene-states"] });
      queryClient.invalidateQueries({ queryKey: ["visual-stages"] });
      onApplied?.(data);
      setReason("");
      onClose();
    } catch (e) {
      setError(e?.response?.data?.detail || e?.response?.data?.error || e?.message || "No se pudo sincronizar la escena.");
      refetch();
    } finally {
      setBusy("");
    }
  };

  const summary = preview?.summary || { added: 0, removed: 0, changed: 0 };
  const outdated = preview?.outdated_elements || [];
  const stagesAffected = preview?.stages_affected || [];

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Revisar cambios de la escena</DialogTitle></DialogHeader>

        {isLoading ? (
          <div className="flex items-center gap-2 text-xs text-gray-500 py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> Comparando regiones…
          </div>
        ) : preview?.error ? (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{preview.error}</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[10px] text-gray-500">
              <span className="font-bold text-[#013144]">{preview?.scene?.scene_code}</span>
              <span>versión {preview?.scene?.version} · {preview?.scene?.sync_status}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "Nuevas", value: summary.added, tone: "text-blue-700 bg-blue-50 border-blue-200" },
                { label: "Eliminadas", value: summary.removed, tone: "text-red-700 bg-red-50 border-red-200" },
                { label: "Modificadas", value: summary.changed, tone: "text-amber-800 bg-amber-50 border-amber-200" },
              ].map((item) => (
                <div key={item.label} className={`rounded-lg border px-2 py-1.5 text-center ${item.tone}`}>
                  <p className="text-base font-extrabold leading-none">{item.value}</p>
                  <p className="text-[9px] font-bold uppercase tracking-wide mt-0.5">{item.label}</p>
                </div>
              ))}
            </div>

            {!preview?.changes && (
              <p className="text-[11px] text-green-800 bg-green-50 border border-green-200 rounded-xl p-2.5">
                Las regiones del editor coinciden con la escena. No hay nada que sincronizar.
              </p>
            )}

            {outdated.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                <p className="text-[10px] font-bold text-amber-900 mb-1">Elementos con geometría desactualizada ({outdated.length})</p>
                <ul className="space-y-0.5">
                  {outdated.map((element) => (
                    <li key={element.id} className="text-[10px] text-amber-900">· {element.code} {element.label}</li>
                  ))}
                </ul>
                <p className="text-[9px] text-amber-800 mt-1">
                  No se elimina ninguno: puedes actualizar su geometría o conservarlos como están.
                </p>
              </div>
            )}

            {stagesAffected.length > 0 && (
              <p className="text-[10px] text-gray-600">
                Etapas que quedarían marcadas como desactualizadas: {stagesAffected.join(", ")}. No se borra ninguna imagen.
              </p>
            )}

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1" htmlFor="sync-reason">
                Motivo del cambio (queda en el historial)
              </label>
              <input
                id="sync-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ajusté el área del muro a la medida real"
                className="w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white"
              />
            </div>

            {error && <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">{error}</p>}

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => apply("geometria")}
                disabled={!!busy || !preview?.changes}
                className="w-full py-2.5 rounded-xl text-xs font-bold text-white disabled:opacity-40"
                style={{ backgroundColor: "#013144" }}
              >
                {busy === "geometria" ? "Aplicando…" : "Sincronizar regiones y actualizar geometría"}
              </button>
              <button
                type="button"
                onClick={() => apply("regiones")}
                disabled={!!busy || !preview?.changes}
                className="w-full py-2.5 rounded-xl text-xs font-bold border border-[#013144] text-[#013144] disabled:opacity-40"
              >
                {busy === "regiones" ? "Aplicando…" : "Sincronizar solo las regiones"}
              </button>
              <button
                type="button"
                onClick={() => apply("conservar")}
                disabled={!!busy}
                className="w-full py-2.5 rounded-xl text-xs font-bold border border-gray-200 text-gray-600 disabled:opacity-40"
              >
                {busy === "conservar" ? "Guardando…" : "Conservar los cambios manuales"}
              </button>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-gray-200 p-2">
              <AlertTriangle className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
              <p className="text-[9px] leading-snug text-gray-500">
                Si otra persona cambió la escena mientras revisabas, la sincronización se detiene y te pide comparar de nuevo.
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

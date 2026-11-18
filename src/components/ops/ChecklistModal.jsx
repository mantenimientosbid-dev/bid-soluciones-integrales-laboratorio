import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, ListChecks, Printer, FileCheck2 } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Modal para generar el CHECKLIST DE SERVICIO.
// Dos modos: "blank" (imprimir y llenar a mano) o "filled" (registro de lo hecho).
// Opción extra: imprimir también la orden de trabajo (para llevar a campo).
export default function ChecklistModal({ projectId, project, onClose, onDone, onPdf }) {
  const [mode, setMode] = useState("blank");
  const [includeOT, setIncludeOT] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    try {
      const { base44 } = await import("@/api/base44Client");

      // 1. Generar checklist
      const r = await base44.functions.invoke("generarChecklist", {
        project_id: projectId,
        mode,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onDone?.();
      onPdf?.(d.html, d.file_name);

      // 2. Si marcó incluir OT, generarla también
      if (includeOT) {
        const r2 = await base44.functions.invoke("generarOrdenTrabajo", { project_id: projectId });
        const d2 = r2?.data ?? r2;
        if (!d2?.error) {
          setTimeout(() => onPdf?.(d2.html, d2.file_name), 600);
        }
      }

      onClose?.();
    } catch (e) {
      alert("No se pudo generar el checklist: " + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose?.()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <ListChecks className="w-5 h-5" />
            Checklist de servicio
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className="text-sm text-gray-500">
            Documento escaneable de una página. Reusa los puntos reales del WorkProof y las etapas del proyecto.
          </p>

          {/* Mode selector */}
          <div className="space-y-2">
            <button
              onClick={() => setMode("blank")}
              className={`w-full text-left p-3 rounded-xl border-2 transition-all ${
                mode === "blank" ? "border-yellow-400 bg-yellow-50" : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4" style={{ color: BID_NAVY }} />
                <span className="font-bold text-sm" style={{ color: BID_NAVY }}>En blanco</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Casillas vacías, para imprimir y llenar a mano en campo.
              </p>
            </button>

            <button
              onClick={() => setMode("filled")}
              className={`w-full text-left p-3 rounded-xl border-2 transition-all ${
                mode === "filled" ? "border-yellow-400 bg-yellow-50" : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4" style={{ color: BID_NAVY }} />
                <span className="font-bold text-sm" style={{ color: BID_NAVY }}>Llenado</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Puntos ya marcados según lo registrado en la app, con avance real y firma.
              </p>
            </button>
          </div>

          {/* Include OT option (only for blank mode) */}
          {mode === "blank" && (
            <label className="flex items-center gap-2 cursor-pointer p-3 rounded-lg"
              style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
              <input
                type="checkbox"
                checked={includeOT}
                onChange={(e) => setIncludeOT(e.target.checked)}
                className="w-4 h-4 accent-yellow-500"
              />
              <span className="text-sm font-medium" style={{ color: BID_NAVY }}>
                Imprimir también orden de trabajo (para llevar a campo)
              </span>
            </label>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button onClick={handleGenerate} disabled={loading}
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListChecks className="w-4 h-4" />}
            Generar checklist
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
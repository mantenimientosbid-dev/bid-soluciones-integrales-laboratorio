import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, ClipboardList } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Modal para generar el documento ADMINISTRACIÓN DE PROYECTO (AP).
// Documento INTERNO (admin/arquitecto). El usuario elige la fecha de corte.
export default function AdministracionModal({ projectId, project, onClose, onDone, onPdf }) {
  const today = new Date().toISOString().slice(0, 10);
  const [corteFecha, setCorteFecha] = useState(today);
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    try {
      const { base44 } = await import("@/api/base44Client");
      const r = await base44.functions.invoke("generarAdministracion", {
        project_id: projectId,
        corte_fecha: corteFecha || undefined,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onDone?.();
      onPdf?.(d.html, d.file_name);
      onClose?.();
    } catch (e) {
      alert("No se pudo generar el documento: " + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose?.()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <ClipboardList className="w-5 h-5" />
            Administración de proyecto
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ backgroundColor: "#FBEFD1", border: "1px solid #E6B400" }}>
            <span className="text-xs font-bold" style={{ color: "#C98A00" }}>USO INTERNO</span>
            <span className="text-xs text-gray-600">
              Muestra costos, utilidad y margen. No compartir con el cliente.
            </span>
          </div>

          <p className="text-sm text-gray-500">
            Vista integral del proyecto para toma de decisiones: alcance, economía, riesgos, equipo y próximos pasos.
          </p>

          <div>
            <Label className="text-xs text-gray-500">Corte al</Label>
            <Input type="date" value={corteFecha} onChange={(e) => setCorteFecha(e.target.value)} />
          </div>

          <Button variant="outline" size="sm" className="text-xs" onClick={() => setCorteFecha(today)}>
            Hoy
          </Button>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button onClick={handleGenerate} disabled={loading}
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />}
            Generar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
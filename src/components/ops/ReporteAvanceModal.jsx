import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Loader2, TrendingUp } from "lucide-react";
import { base44 } from "@/api/base44Client";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

export default function ReporteAvanceModal({ projectId, project, onClose, onPdf, onDone }) {
  const today = new Date().toISOString().slice(0, 10);
  const [corteFecha, setCorteFecha] = useState(today);
  const [loading, setLoading] = useState(false);

  async function handleGenerate() {
    setLoading(true);
    try {
      const r = await base44.functions.invoke("generarReporteAvance", {
        project_id: projectId,
        corte_fecha: corteFecha,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onDone?.();
      onPdf?.(d.html, d.file_name);
      onClose?.();
    } catch (e) {
      alert("No se pudo generar el reporte: " + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <TrendingUp className="w-5 h-5" style={{ color: BID_GOLD }} />
            Reporte de avance de obra
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="corte-fecha">Fecha de corte del periodo</Label>
            <Input
              id="corte-fecha"
              type="date"
              value={corteFecha}
              onChange={(e) => setCorteFecha(e.target.value)}
              max={today}
            />
            <p className="text-xs text-gray-400">
              El reporte incluirá el avance, etapas, finanzas y evidencia hasta esta fecha.
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={loading || !corteFecha}
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <TrendingUp className="w-4 h-4 mr-2" />}
            Generar reporte
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
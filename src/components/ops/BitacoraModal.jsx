import React, { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, BookOpen } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Modal para generar la BITÁCORA DE OBRA: el usuario elige el periodo
// (por defecto todo el proyecto) y se invoca la función backend.
export default function BitacoraModal({ projectId, project, onClose, onDone, onPdf }) {
  const today = new Date().toISOString().slice(0, 10);

  const defaultStart = project?.actual_start || project?.start_date || "";
  const defaultEnd = project?.actual_end || project?.end_date || today;

  const [periodoStart, setPeriodoStart] = useState(defaultStart);
  const [periodoEnd, setPeriodoEnd] = useState(defaultEnd);
  const [loading, setLoading] = useState(false);

  const periodoLabel = useMemo(() => {
    const fmt = (s) => {
      if (!s) return "—";
      const [y, m, d] = s.split("-");
      return `${d}/${m}/${y}`;
    };
    return `Del ${fmt(periodoStart)} al ${fmt(periodoEnd)}`;
  }, [periodoStart, periodoEnd]);

  async function handleGenerate() {
    setLoading(true);
    try {
      const { base44 } = await import("@/api/base44Client");
      const r = await base44.functions.invoke("generarBitacora", {
        project_id: projectId,
        periodo_start: periodoStart || undefined,
        periodo_end: periodoEnd || undefined,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onDone?.();
      onPdf?.(d.html, d.file_name);
      onClose?.();
    } catch (e) {
      alert("No se pudo generar la bitácora: " + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose?.()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <BookOpen className="w-5 h-5" />
            Bitácora de obra
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className="text-sm text-gray-500">
            Registro fiel de lo que pasó en la obra. Elige el periodo a cubrir:
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-500">Desde</Label>
              <Input type="date" value={periodoStart} onChange={(e) => setPeriodoStart(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-gray-500">Hasta</Label>
              <Input type="date" value={periodoEnd} onChange={(e) => setPeriodoEnd(e.target.value)} />
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg px-3 py-2">
            <span className="text-xs text-gray-400">Periodo seleccionado:</span>
            <p className="text-sm font-semibold" style={{ color: BID_NAVY }}>{periodoLabel}</p>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="text-xs"
              onClick={() => { setPeriodoStart(defaultStart); setPeriodoEnd(defaultEnd); }}>
              Todo el proyecto
            </Button>
            <Button variant="outline" size="sm" className="text-xs"
              onClick={() => {
                const t = new Date();
                const mon = new Date(t.getFullYear(), t.getMonth(), 1);
                setPeriodoStart(mon.toISOString().slice(0, 10));
                setPeriodoEnd(today);
              }}>
              Este mes
            </Button>
            <Button variant="outline" size="sm" className="text-xs"
              onClick={() => {
                const t = new Date();
                const mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6);
                setPeriodoStart(mon.toISOString().slice(0, 10));
                setPeriodoEnd(today);
              }}>
              Últimos 7 días
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button onClick={handleGenerate} disabled={loading}
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
            Generar bitácora
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
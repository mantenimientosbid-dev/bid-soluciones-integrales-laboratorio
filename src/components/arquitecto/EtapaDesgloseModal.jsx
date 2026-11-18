import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, X, Sparkles, ListChecks, Package, Wrench, CheckCircle2 } from "lucide-react";

const BID_NAVY = "#013144";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

// Desglose de UNA etapa con BIDAI: muestra qué hacer (subtasks), herramientas y
// material específico de esa etapa (con costo real/IA). Permite agregar esos
// materiales a la propuesta general.
export default function EtapaDesgloseModal({ open, onClose, stage, work, transcription, onAddMaterials }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!open) { setData(null); setLoading(false); return; }
    if (stage && !data && !loading) cargar();
  }, [open]); // eslint-disable-line

  async function cargar() {
    setLoading(true);
    try {
      const r = await base44.functions.invoke("bidaiDesglosarEtapa", { stage, work, transcription });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setData(d);
    } catch (e) {
      toast({ title: "Error al desglosar", description: e?.message || String(e), variant: "destructive" });
    } finally { setLoading(false); }
  }

  const mats = data?.materials || [];
  const matsTotal = mats.reduce((s, m) => s + (Number(m.cost) || 0) * (Number(m.quantity) || 1), 0);

  function agregar() {
    onAddMaterials?.(mats);
    toast({ title: "Materiales agregados", description: `${mats.length} material(es) de "${stage?.name}"` });
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-full max-w-lg mx-auto max-h-[90vh] overflow-y-auto rounded-2xl p-0">
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between">
          <DialogHeader className="flex-1">
            <DialogTitle className="text-base font-extrabold flex items-center gap-2" style={{ color: BID_NAVY }}>
              <Sparkles className="w-4 h-4" /> Desglose: {stage?.name}
            </DialogTitle>
          </DialogHeader>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>
        <div className="px-4 py-4 space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} />
              <p className="text-sm text-gray-500">Analizando etapa con BIDAI...</p>
            </div>
          ) : data ? (
            <>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-2 flex items-center gap-1" style={{ color: BID_NAVY }}>
                  <ListChecks className="w-4 h-4" /> Qué hacer en esta etapa
                </p>
                <ol className="space-y-1.5">
                  {data.subtasks.map((s, i) => (
                    <li key={i} className="flex gap-2 text-sm text-gray-700">
                      <span className="font-bold" style={{ color: BID_NAVY }}>{i + 1}.</span>
                      <span>{s}</span>
                    </li>
                  ))}
                  {data.subtasks.length === 0 && <p className="text-sm text-gray-400">Sin pasos.</p>}
                </ol>
              </div>

              {data.tools?.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide mb-2 flex items-center gap-1" style={{ color: BID_NAVY }}>
                    <Wrench className="w-4 h-4" /> Herramientas
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.tools.map((t, i) => (
                      <span key={i} className="text-xs px-2 py-1 rounded-full" style={{ backgroundColor: "#F1F5F9", color: BID_NAVY }}>{t}</span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-bold uppercase tracking-wide mb-2 flex items-center gap-1" style={{ color: BID_NAVY }}>
                  <Package className="w-4 h-4" /> Material específico de esta etapa
                </p>
                <div className="space-y-1.5">
                  {mats.map((m, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 rounded-lg p-2" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold truncate">{m.name}</p>
                        <p className="text-xs text-gray-500">{m.quantity} {m.unit} · {money(m.cost)}</p>
                      </div>
                      <span className="text-xs font-bold" style={{ color: BID_NAVY }}>{money((Number(m.cost) || 0) * (Number(m.quantity) || 1))}</span>
                      {m.source === "historico" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Real</span>}
                      {m.source === "inventario" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>Inv.</span>}
                      {m.source === "estimado_ia" && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full whitespace-nowrap" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}>IA</span>}
                    </div>
                  ))}
                  {mats.length === 0 && <p className="text-sm text-gray-400">Sin materiales.</p>}
                </div>
                {mats.length > 0 && (
                  <p className="text-right text-sm font-bold mt-1" style={{ color: BID_NAVY }}>Subtotal: {money(matsTotal)}</p>
                )}
              </div>

              {mats.length > 0 && (
                <button onClick={agregar}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold"
                  style={{ minHeight: 52, backgroundColor: BID_NAVY, color: "#FFCC16" }}>
                  <CheckCircle2 className="w-5 h-5" /> Agregar estos materiales a la propuesta
                </button>
              )}
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
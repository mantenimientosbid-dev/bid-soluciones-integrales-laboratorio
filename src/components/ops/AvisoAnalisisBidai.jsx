import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/use-toast";
import { Sparkles, Loader2, AlertTriangle } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Aviso "hay un análisis de BIDAI/cotización sin aplicar a este proyecto" con
// botón para aplicarlo. Reusa aplicarAnalisisBidaiProyecto (consolida duplicados
// + materializa OpStage/OpMaterial + reconecta análisis). Si el proyecto abierto
// no era el canonical, el backend lo redirige (onRedirect).
export default function AvisoAnalisisBidai({ projectId, summary, onApplied, onRedirect }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [applying, setApplying] = useState(false);

  async function aplicar() {
    setApplying(true);
    try {
      const r = await base44.functions.invoke("aplicarAnalisisBidaiProyecto", { project_id: projectId });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      const m = d?.materializado || {};
      toast({
        title: "Análisis aplicado",
        description: `${m.stages_created || 0} etapa(s) y ${m.materials_created || 0} material(es) creados.`,
      });
      if (d?.redirected && d?.canonical_project_id && onRedirect) {
        onRedirect(d.canonical_project_id);
      } else {
        qc.invalidateQueries({ queryKey: ["OpProject", projectId] });
        qc.invalidateQueries({ queryKey: ["OpStage", projectId] });
        qc.invalidateQueries({ queryKey: ["OpMaterial", projectId] });
        qc.invalidateQueries({ queryKey: ["arq-project", projectId] });
        qc.invalidateQueries({ queryKey: ["obra-resolver", projectId] });
        onApplied?.();
      }
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setApplying(false); }
  }

  const label = summary?.tipo === "bidai"
    ? `Análisis BIDAI${summary.especialidad ? ` · ${summary.especialidad}` : ""}`
    : `Cotización ${summary?.folio || ""}`;
  const detalle = summary?.tipo === "bidai"
    ? `${summary.stages} etapa(s), ${summary.materials} material(es), ${summary.crew} perfil(es), ${summary.horas}h`
    : `${summary?.stages || 0} etapa(s), ${summary?.materials || 0} material(es), ${summary?.horas || 0}h`;

  return (
    <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center gap-3">
      <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: "#FFF6D6" }}>
        <AlertTriangle className="w-5 h-5" style={{ color: "#946800" }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold" style={{ color: BID_NAVY }}>
          Hay un análisis sin aplicar a este proyecto
        </p>
        <p className="text-xs text-gray-600">
          {label}: {detalle}. Aplica los datos al proyecto para ver etapas, materiales, tiempos y personal.
        </p>
      </div>
      <button onClick={aplicar} disabled={applying}
        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
        style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 44 }}>
        {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
        {applying ? "Aplicando…" : "Aplicar al proyecto"}
      </button>
    </div>
  );
}
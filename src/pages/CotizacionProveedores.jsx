import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useSearchParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Send, Loader2, MessageSquare, ClipboardCheck, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import TabSolicitudes from "@/components/cotizacionprov/TabSolicitudes";
import TabRespuestas from "@/components/cotizacionprov/TabRespuestas";
import TabComparativa from "@/components/cotizacionprov/TabComparativa";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

const TABS = [
  { key: "solicitudes", label: "Solicitudes", icon: MessageSquare },
  { key: "respuestas", label: "Respuestas", icon: ClipboardCheck },
  { key: "comparativa", label: "Comparativa", icon: Table2 },
];

export default function CotizacionProveedores() {
  const [params] = useSearchParams();
  const projectId = params.get("project_id");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState("solicitudes");
  const [generating, setGenerating] = useState(false);

  const { data: project } = useQuery({
    queryKey: ["op-project", projectId],
    queryFn: () => base44.entities.OpProject.get(projectId),
    enabled: !!projectId,
  });
  const { data: solicitudes = [], isLoading } = useQuery({
    queryKey: ["solicitudes-cotizacion", projectId],
    queryFn: () => base44.entities.SolicitudCotizacionProveedor.filter({ project_id: projectId }),
    enabled: !!projectId,
  });
  const { data: materials = [] } = useQuery({
    queryKey: ["op-materials", projectId],
    queryFn: () => base44.entities.OpMaterial.filter({ project_id: projectId }),
    enabled: !!projectId,
  });
  const { data: settings } = useQuery({
    queryKey: ["op-settings"],
    queryFn: () => base44.entities.OpSettings.list().then(r => r?.[0] || {}),
  });
  const modoPrueba = settings?.solicitar_materiales_modo_prueba !== false;

  const refresh = () => qc.invalidateQueries({ queryKey: ["solicitudes-cotizacion", projectId] });

  const sinProveedor = useMemo(() => {
    const cubiertos = new Set();
    solicitudes.forEach(s => (s.materials || []).forEach(m => cubiertos.add(norm(m.material_name))));
    return (materials || [])
      .filter(m => m.material && m.status !== "cancelado" && !cubiertos.has(norm(m.material)))
      .map(m => ({ material_name: m.material, quantity: m.quantity, unit: m.unit || "", estimated_cost: Number(m.cost_estimated) || 0 }));
  }, [solicitudes, materials]);

  const generar = async () => {
    setGenerating(true);
    try {
      const r = await base44.functions.invoke("generarSolicitudesCotizacion", { project_id: projectId, force: true });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      if (d?.skipped) {
        toast({ title: "No se generaron solicitudes", description: d.reason === "no_materials" ? "El proyecto no tiene materiales." : "Monto de materiales debajo del mínimo.", variant: "destructive" });
      } else {
        const msg = d.sinProveedor?.length ? ` · ${d.sinProveedor.length} sin proveedor` : "";
        toast({ title: `${d.created.length} solicitudes generadas`, description: `Correo enviado a cada proveedor${msg}.` });
      }
      refresh();
    } catch (e) {
      toast({ title: "Error", description: e?.message || String(e), variant: "destructive" });
    } finally { setGenerating(false); }
  };

  if (!projectId) {
    return <div className="pt-24 px-4 text-center text-gray-500">Falta el parámetro <code>project_id</code>.</div>;
  }

  const totalEstimado = (materials || []).filter(m => m.status !== "cancelado").reduce((a, m) => a + (Number(m.cost_estimated) || 0) * (Number(m.quantity) || 1), 0);

  return (
    <div className="min-h-screen pt-20 md:pt-4 md:ml-[220px] bg-[#F4F6F8]" style={{ fontFamily: "Montserrat, sans-serif" }}>
      <div className="max-w-5xl mx-auto px-4 py-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-gray-200"><ArrowLeft className="w-5 h-5" style={{ color: BID_NAVY }} /></button>
            <div>
              <h1 className="text-lg font-extrabold" style={{ color: BID_NAVY }}>Cotización con proveedores</h1>
              <p className="text-xs text-gray-500">{project?.title || "Proyecto"} · Materiales estimados: ${totalEstimado.toLocaleString("es-MX")}</p>
            </div>
          </div>
          <Button onClick={generar} disabled={generating} style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {generating ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Send className="w-4 h-4 mr-1" />}
            {generating ? "Generando..." : "Cotizar materiales con proveedores"}
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 overflow-x-auto">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-t-lg text-sm font-semibold whitespace-nowrap"
              style={tab === t.key ? { backgroundColor: "white", color: BID_NAVY, borderBottom: `3px solid ${BID_GOLD}` } : { color: "#64748b" }}>
              <t.icon className="w-4 h-4" /> {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : (
          <>
            {tab === "solicitudes" && <TabSolicitudes solicitudes={solicitudes} sinProveedor={sinProveedor} onRefresh={refresh} modoPrueba={modoPrueba} />}
            {tab === "respuestas" && <TabRespuestas solicitudes={solicitudes} onRefresh={refresh} />}
            {tab === "comparativa" && <TabComparativa solicitudes={solicitudes} onRefresh={refresh} />}
          </>
        )}
      </div>
    </div>
  );
}
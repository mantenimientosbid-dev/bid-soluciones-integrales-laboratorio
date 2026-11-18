import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import VoiceRecorder from "@/components/workproof/VoiceRecorder";
import SignaturePad from "@/components/workproof/SignaturePad";
import EtapaDesgloseModal from "@/components/arquitecto/EtapaDesgloseModal";
import TrabajosDetectadosList from "@/components/arquitecto/TrabajosDetectadosList";
import { useToast } from "@/components/ui/use-toast";
import { formatearFecha } from "@/components/ops/fechaUtils";
import { appUrl } from "@/lib/compartirWhatsApp";
import {
  Loader2, X, Sparkles, Plus, Trash2, ChevronUp, ChevronDown,
  Package, Brain, Users, CheckCircle2, ArrowUp, ArrowDown, FileText, Save, Mic, FileCheck2,
} from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;
const PRIORITIES = [
  { value: "baja", label: "Baja" }, { value: "media", label: "Media" },
  { value: "alta", label: "Alta" }, { value: "urgente", label: "Urgente" },
];

function dataURLtoFile(dataURL, name) {
  const [meta, b64] = dataURL.split(",");
  const mime = (meta.match(/:(.*?);/) || [])[1] || "image/png";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}

// Editor de PROPUESTA BIDAI (etapas, materiales con costo real/IA, personal,
// costos). COMPARTIDO por BidaiModal (cotizador por voz) y TrabajoActualTab
// (reporte de visita en campo). Es EDITABLE; nada se aplica hasta confirmar.
// Dos salidas: "Generar cotización" (borrador) y "Aplicar al proyecto" (crea
// OpStage/OpMaterial + asigna técnicos con firma+historial existente).
export default function BidaiPropuestaEditor({ work, technicians = [], reportId, transcription, initial, onDone }) {
  const { toast } = useToast();
  const [stages, setStages] = useState(initial?.stages || []);
  const [materials, setMaterials] = useState(initial?.materials || []);
  const [crew, setCrew] = useState((initial?.crew || []).map((c) => ({ ...c, picks: [] })));
  const [labor, setLabor] = useState(initial?.labor || 0);
  const [hoursTotal, setHoursTotal] = useState(initial?.hoursTotal || 0);
  const [includeIva, setIncludeIva] = useState(false);
  const [showTransc, setShowTransc] = useState(true);
  const [sig, setSig] = useState(null);
  const [saving, setSaving] = useState(false);
  const [genBusy, setGenBusy] = useState(false);
  const [cotResult, setCotResult] = useState(null);
  const [progress, setProgress] = useState({ done: 0, total: 0, msg: "" });
  const [precioVenta, setPrecioVenta] = useState(0);
  const [precioManual, setPrecioManual] = useState(false);
  const [desgloseStage, setDesgloseStage] = useState(null);
  // Salida 1: Solicitud de aprobación de extra (continuidad de esta obra).
  const [extraOpen, setExtraOpen] = useState(false);
  const [hallazgo, setHallazgo] = useState("");
  const [diasImpacto, setDiasImpacto] = useState(0);
  const [extraBusy, setExtraBusy] = useState(false);
  const [extraResult, setExtraResult] = useState(null);

  const defaultDate = new Date().toISOString().slice(0, 10);
  const hasProject = !!work?.project_id;
  const learningNote = initial?.learningNote;

  const materialsTotal = materials.reduce((s, m) => s + (Number(m.cost) || 0) * (Number(m.quantity) || 1), 0);
  const costoTotal = Math.round((materialsTotal + (Number(labor) || 0)) * 100) / 100;
  // Mantener el precio de venta sincronizado al costo mientras el usuario no lo edite.
  useEffect(() => { if (!precioManual) setPrecioVenta(costoTotal); }, [costoTotal, precioManual]);

  const ganancia = (Number(precioVenta) || 0) - costoTotal;
  const pctGanancia = Number(precioVenta) > 0 ? (ganancia / Number(precioVenta)) * 100 : 0;
  const iva = includeIva ? Math.round((Number(precioVenta) || 0) * 0.16 * 100) / 100 : 0;
  const totalCobrar = Math.round(((Number(precioVenta) || 0) + iva) * 100) / 100;

  const updStage = (i, k, v) => setStages((p) => p.map((s, idx) => (idx === i ? { ...s, [k]: v } : s)));
  const addStage = () => setStages((p) => [...p, { name: "", description: "", duration_days: 1, hours_estimated: 0, priority: "media" }]);
  const delStage = (i) => setStages((p) => p.filter((_, idx) => idx !== i));
  const moveStage = (i, dir) => setStages((p) => { const j = i + dir; if (j < 0 || j >= p.length) return p; const c = [...p]; [c[i], c[j]] = [c[j], c[i]]; return c; });

  const updMat = (i, k, v) => setMaterials((p) => p.map((m, idx) => (idx === i ? { ...m, [k]: v } : m)));
  const addMat = () => setMaterials((p) => [...p, { name: "", quantity: 1, unit: "pieza", cost: 0, source: "estimado_ia", inventory_item_id: "" }]);
  const delMat = (i) => setMaterials((p) => p.filter((_, idx) => idx !== i));
  const addMatsFromDesglose = (mats) => setMaterials((p) => [...p, ...mats.map((m) => ({
    name: m.name, quantity: m.quantity, unit: m.unit, cost: Number(m.cost) || 0,
    source: m.source || "estimado_ia", inventory_item_id: m.inventory_item_id || "",
    last_date: m.last_date || "", supplier: m.supplier || "",
  }))]);

  const techsFor = (specialty) => {
    const actives = technicians.filter((t) => t.active !== false);
    if (!specialty || specialty === "ayudante" || specialty === "mantenimiento_general") return actives;
    const matched = actives.filter((t) => (t.specialties || []).includes(specialty));
    return matched.length ? matched : actives;
  };
  const addPick = (ci) => setCrew((p) => p.map((c, idx) => idx === ci ? { ...c, picks: [...c.picks, { technician_id: "", date: defaultDate, shift: "jornada_completa" }] } : c));
  const updPick = (ci, pi, k, v) => setCrew((p) => p.map((c, idx) => idx === ci ? { ...c, picks: c.picks.map((pk, j) => (j === pi ? { ...pk, [k]: v } : pk)) } : c));
  const delPick = (ci, pi) => setCrew((p) => p.map((c, idx) => idx === ci ? { ...c, picks: c.picks.filter((_, j) => j !== pi) } : c));
  const delCrew = (ci) => setCrew((p) => p.filter((_, idx) => idx !== ci));

  // SALIDA 1 — Solicitar aprobación del extra (continuidad de esta obra).
  // Reusa generarSolicitudExtra: documento AP-, link con token, el cliente autoriza
  // con firma y al hacerlo se crean etapas/materiales en ESTE proyecto y el monto
  // se suma al revenue/saldo. No duplica lógica: arma el payload desde la propuesta
  // editada y lo envía al flujo existente.
  async function solicitarExtra() {
    if (!work?.project_id) { toast({ title: "Sin proyecto", description: "Esta salida es para extras de un proyecto en curso." }); return; }
    if (!hallazgo.trim()) { toast({ title: "Describe el hallazgo", description: "Por qué se necesita este trabajo extra." }); return; }
    if (!stages.filter((s) => s.name).length) { toast({ title: "Agrega al menos una etapa" }); return; }
    setExtraBusy(true);
    try {
      const extraStages = stages.filter((s) => s.name).map((s) => ({
        title: s.name, description: s.description || "", duration_days: Number(s.duration_days) || 1,
      }));
      // Doble ciego: el cliente NO ve costos internos ni margen. Se pasa un único
      // concepto "Trabajo extra" al precio de venta; los materiales detallados
      // quedan en el reporte BIDAI (biblioteca). Al autorizar, este concepto se
      // crea como OpMaterial en el proyecto y el total se suma al revenue/saldo.
      const extraMaterials = [{
        name: "Trabajo extra (materiales + mano de obra)",
        quantity: 1, unit: "servicio", cost: Number(precioVenta) || 0,
      }];
      const r = await base44.functions.invoke("generarSolicitudExtra", {
        project_id: work.project_id,
        hallazgo: hallazgo.trim(),
        stages: extraStages,
        materials: extraMaterials,
        dias_impacto: Number(diasImpacto) || 0,
        iva_rate: includeIva ? 16 : 0,
        bidai_reporte_id: reportId || "",
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setExtraResult(d);
      toast({ title: "Solicitud enviada al cliente", description: `${d.folio} · el cliente autoriza con su firma` });
    } catch (e) {
      toast({ title: "Error al generar solicitud", description: e?.message || String(e), variant: "destructive" });
    } finally { setExtraBusy(false); }
  }

  async function generarCotizacion() {
    if (!reportId) { toast({ title: "Analiza primero" }); return; }
    setGenBusy(true);
    try {
      const cotStages = stages.filter((s) => s.name).map((s) => ({ title: s.name, description: s.description || "", bullets: [] }));
      const r = await base44.functions.invoke("bidaiGenerarCotizacion", {
        report_id: reportId,
        client_name: work?.client_name || work?.work_label || "Cliente",
        client_phone: work?.client_phone || "",
        client_email: work?.client_email || "",
        service_type: work?.service_type || "mantenimiento_general",
        description: stages.map((s) => s.name).join(" · ") || (transcription || "").slice(0, 200),
        ai_intro: "",
        stages: cotStages,
        materials,
        subtotal: Number(precioVenta) || 0,
        include_iva: includeIva,
        lead_id: work?.lead_id || "",
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setCotResult(d);
      toast({ title: "Cotización generada", description: d.folio });
    } catch (e) {
      toast({ title: "Error al generar cotización", description: e?.message || String(e), variant: "destructive" });
    } finally { setGenBusy(false); }
  }

  async function aplicarProyecto() {
    if (!sig) { toast({ title: "Firma requerida", description: "Firma para respaldar las asignaciones." }); return; }
    setSaving(true);
    try {
      const up = await base44.integrations.Core.UploadFile({ file: dataURLtoFile(sig, `firma_bidai_${work.project_id}.png`) });
      const signature_url = up?.file_url;
      if (!signature_url) throw new Error("No se pudo subir la firma");

      const stageTasks = stages.filter((s) => s.name);
      const matTasks = materials.filter((m) => m.name);
      const assignTasks = crew.flatMap((c) => c.picks.filter((p) => p.technician_id && p.date));
      const totalT = stageTasks.length + matTasks.length + assignTasks.length;
      let done = 0;
      setProgress({ done: 0, total: totalT, msg: "Creando etapas..." });

      for (const s of stageTasks) {
        const r = await base44.functions.invoke("arqSaveStage", {
          project_id: work.project_id,
          stage: { name: s.name, status: "programado", duration_days: s.duration_days, hours_estimated: s.hours_estimated, priority: s.priority, notes: s.description || "" },
        });
        const d = r?.data ?? r; if (d?.error) throw new Error(d.error);
        done++; setProgress({ done, total: totalT, msg: "Etapa creada" });
      }
      for (const m of matTasks) {
        const r = await base44.functions.invoke("arqSaveMaterial", {
          project_id: work.project_id,
          material: { material: m.name, quantity: m.quantity, cost_estimated: Number(m.cost) || 0, status: "por_pedir" },
        });
        const d = r?.data ?? r; if (d?.error) throw new Error(d.error);
        done++; setProgress({ done, total: totalT, msg: "Material creado" });
      }
      for (const p of assignTasks) {
        const r = await base44.functions.invoke("arqAssignBider", {
          project_id: work.project_id, technician_id: p.technician_id, date: p.date, shift: p.shift, signature_url,
        });
        const d = r?.data ?? r; if (d?.error) throw new Error(d.error);
        done++; setProgress({ done, total: totalT, msg: "Técnico asignado" });
      }

      toast({ title: "Aplicado al proyecto", description: `${stageTasks.length} etapa(s), ${matTasks.length} material(es), ${assignTasks.length} asignación(es).` });
      onDone?.();
    } catch (e) {
      toast({ title: "Error al aplicar", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(false); }
  }

  return (
    <div className="px-4 sm:px-5 py-4 space-y-5">
      <div className="flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-xl" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>
        <CheckCircle2 className="w-4 h-4" /> Reporte guardado en el trabajo — el admin puede verlo.
      </div>

      {learningNote && (
        <div className="flex items-start gap-2 text-xs font-semibold px-3 py-2 rounded-xl" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}>
          <Brain className="w-4 h-4 shrink-0 mt-0.5" /> <span>{learningNote}</span>
        </div>
      )}

      {transcription ? (
        <div className="rounded-xl border" style={{ borderColor: "#E5E7EB" }}>
          <button onClick={() => setShowTransc((v) => !v)} className="w-full flex items-center justify-between px-3 py-2 text-sm font-semibold" style={{ color: BID_NAVY }}>
            <span className="flex items-center gap-2"><Mic className="w-4 h-4" /> Transcripción</span>
            {showTransc ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showTransc && <p className="px-3 pb-3 text-sm text-gray-600 whitespace-pre-wrap">{transcription}</p>}
        </div>
      ) : null}

      {/* Trabajos detectados (multi-concepto) */}
      {initial?.trabajos?.length > 0 && (
        <TrabajosDetectadosList trabajos={initial.trabajos} />
      )}

      {/* Etapas */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <Label className="text-sm font-bold" style={{ color: BID_NAVY }}>Etapas / procesos</Label>
          <button onClick={addStage} className="flex items-center gap-1 text-xs font-semibold" style={{ color: BID_NAVY }}><Plus className="w-3.5 h-3.5" /> Agregar</button>
        </div>
        <div className="space-y-2">
          {stages.map((s, i) => (
            <div key={i} className="rounded-xl p-2.5 border" style={{ borderColor: "#E5E7EB" }}>
              <div className="flex items-center gap-1.5">
                <Input className="flex-1 rounded-lg text-sm font-semibold" value={s.name} onChange={(e) => updStage(i, "name", e.target.value)} placeholder="Nombre de la etapa" />
                <button onClick={() => moveStage(i, -1)} className="p-1.5 text-gray-400 hover:text-gray-700"><ArrowUp className="w-4 h-4" /></button>
                <button onClick={() => moveStage(i, 1)} className="p-1.5 text-gray-400 hover:text-gray-700"><ArrowDown className="w-4 h-4" /></button>
                <button onClick={() => delStage(i)} className="p-1.5 text-red-500"><Trash2 className="w-4 h-4" /></button>
              </div>
              <Input className="rounded-lg text-sm mt-1.5" value={s.description || ""} onChange={(e) => updStage(i, "description", e.target.value)} placeholder="Descripción" />
              <div className="grid grid-cols-3 gap-2 mt-2">
                <div><Label className="text-[10px] text-gray-400">Días</Label>
                  <Input type="number" className="rounded-lg text-sm" value={s.duration_days} onChange={(e) => updStage(i, "duration_days", Number(e.target.value))} /></div>
                <div><Label className="text-[10px] text-gray-400">Horas</Label>
                  <Input type="number" className="rounded-lg text-sm" value={s.hours_estimated} onChange={(e) => updStage(i, "hours_estimated", Number(e.target.value))} /></div>
                <div><Label className="text-[10px] text-gray-400">Prioridad</Label>
                  <select className={INPUT} value={s.priority} onChange={(e) => updStage(i, "priority", e.target.value)}>
                    {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select></div>
              </div>
              <button onClick={() => setDesgloseStage(s)} className="mt-2 flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>
                <Sparkles className="w-3.5 h-3.5" /> Desglosar esta etapa
              </button>
            </div>
          ))}
          {stages.length === 0 && <p className="text-sm text-gray-400 py-2">Sin etapas detectadas.</p>}
        </div>
      </div>

      {/* Materiales */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <Label className="text-sm font-bold" style={{ color: BID_NAVY }}>Materiales y costos</Label>
          <button onClick={addMat} className="flex items-center gap-1 text-xs font-semibold" style={{ color: BID_NAVY }}><Plus className="w-3.5 h-3.5" /> Agregar</button>
        </div>
        <div className="space-y-2">
          {materials.map((m, i) => (
            <div key={i} className="rounded-xl p-2.5" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
              <div className="flex items-center gap-2">
                <Input className="flex-1 rounded-lg text-sm" value={m.name} onChange={(e) => updMat(i, "name", e.target.value)} placeholder="Material" />
                <button onClick={() => delMat(i)} className="p-1.5 text-red-500"><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <Input type="number" className="rounded-lg text-sm" value={m.quantity} onChange={(e) => updMat(i, "quantity", Number(e.target.value))} placeholder="Cant." />
                <Input className="rounded-lg text-sm" value={m.unit} onChange={(e) => updMat(i, "unit", e.target.value)} placeholder="Unidad" />
                <Input type="number" className="rounded-lg text-sm" value={m.cost} onChange={(e) => updMat(i, "cost", Number(e.target.value))} placeholder="Costo unit." />
              </div>
              <div className="flex justify-between items-center mt-1.5">
                <span className="text-xs text-gray-400">{money((Number(m.cost) || 0) * (Number(m.quantity) || 1))}</span>
                {m.source === "historico"
                  ? <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}><Package className="w-3 h-3" /> Precio real (última compra{m.last_date ? `: ${formatearFecha(m.last_date)}` : ""}{m.supplier ? `, ${m.supplier}` : ""})</span>
                  : m.source === "inventario"
                  ? <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}><Package className="w-3 h-3" /> Inventario (costo real)</span>
                  : <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}><Brain className="w-3 h-3" /> Estimado por IA</span>}
              </div>
            </div>
          ))}
          {materials.length === 0 && <p className="text-sm text-gray-400 py-2">Sin materiales detectados.</p>}
        </div>
      </div>

      {/* Personal */}
      <div>
        <Label className="text-sm font-bold" style={{ color: BID_NAVY }}>Personal sugerido (perfiles)</Label>
        <p className="text-xs text-gray-500 mb-2">La IA propone perfil/especialidad y cantidad. Tú eliges el técnico real — no se asigna nada automáticamente.</p>
        <div className="space-y-2">
          {crew.map((c, ci) => (
            <div key={ci} className="rounded-xl p-2.5 border" style={{ borderColor: "#E5E7EB" }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4" style={{ color: BID_NAVY }} />
                  <span className="text-sm font-semibold">{c.profile_label || c.specialty}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>Sugerido: {c.count}</span>
                </div>
                <button onClick={() => delCrew(ci)} className="p-1.5 text-red-500"><Trash2 className="w-4 h-4" /></button>
              </div>
              {c.picks.length === 0 && (
                <button onClick={() => addPick(ci)} className="mt-2 flex items-center gap-1 text-xs font-semibold" style={{ color: BID_NAVY }}>
                  <Plus className="w-3.5 h-3.5" /> Elegir técnico
                </button>
              )}
              {c.picks.map((pk, pi) => (
                <div key={pi} className="grid grid-cols-12 gap-1.5 mt-2 items-center">
                  <select className={`${INPUT} col-span-5`} value={pk.technician_id} onChange={(e) => updPick(ci, pi, "technician_id", e.target.value)}>
                    <option value="">Técnico...</option>
                    {techsFor(c.specialty).map((t) => <option key={t.id} value={t.id}>{t.name}{t.city ? ` · ${t.city}` : ""}</option>)}
                  </select>
                  <input type="date" className={`${INPUT} col-span-3`} value={pk.date} onChange={(e) => updPick(ci, pi, "date", e.target.value)} />
                  <select className={`${INPUT} col-span-3`} value={pk.shift} onChange={(e) => updPick(ci, pi, "shift", e.target.value)}>
                    <option value="jornada_completa">Jornada</option>
                    <option value="media_jornada">Media</option>
                  </select>
                  <button onClick={() => delPick(ci, pi)} className="col-span-1 p-1 text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              {c.picks.length > 0 && (
                <button onClick={() => addPick(ci)} className="mt-2 flex items-center gap-1 text-xs font-semibold" style={{ color: BID_NAVY }}>
                  <Plus className="w-3.5 h-3.5" /> Agregar otro técnico
                </button>
              )}
            </div>
          ))}
          {crew.length === 0 && <p className="text-sm text-gray-400 py-2">Sin perfiles sugeridos.</p>}
        </div>
      </div>

      {/* Costos y precio de venta */}
      <div className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
        <div className="flex items-center gap-2">
          <Label className="text-xs font-semibold text-gray-600 flex-1">Costo materiales</Label>
          <span className="text-sm font-bold" style={{ color: BID_NAVY }}>{money(materialsTotal)}</span>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Label className="text-xs font-semibold text-gray-600 flex-1">Mano de obra (costo)</Label>
          <Input type="number" className="rounded-lg text-sm font-bold max-w-[140px]" value={labor} onChange={(e) => setLabor(Number(e.target.value))} />
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Label className="text-xs font-semibold text-gray-600 flex-1">Horas totales estimadas</Label>
          <Input type="number" className="rounded-lg text-sm max-w-[140px]" value={hoursTotal} onChange={(e) => setHoursTotal(Number(e.target.value))} />
        </div>
        <div className="mt-2 pt-2 border-t border-gray-200 flex items-center gap-2">
          <Label className="text-xs font-semibold text-gray-700 flex-1">Costo total</Label>
          <span className="text-sm font-extrabold" style={{ color: BID_NAVY }}>{money(costoTotal)}</span>
        </div>

        {/* Precio de venta y ganancia */}
        <div className="mt-2 pt-2 border-t border-gray-200 space-y-2">
          <div className="flex items-center gap-2">
            <Label className="text-xs font-semibold flex-1" style={{ color: BID_NAVY }}>Precio de venta (a cotizar)</Label>
            <Input type="number" className="rounded-lg text-sm font-bold max-w-[140px]" value={precioVenta}
              onChange={(e) => { setPrecioManual(true); setPrecioVenta(Number(e.target.value)); }} />
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-xs font-semibold text-gray-600 flex-1">% de ganancia (utilidad)</Label>
            <span className="text-sm font-bold" style={{ color: ganancia < 0 ? "#E03131" : "#15803D" }}>{pctGanancia.toFixed(1)}%</span>
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-xs font-semibold text-gray-600 flex-1">Ganancia estimada</Label>
            <span className="text-sm font-bold" style={{ color: ganancia < 0 ? "#E03131" : "#15803D" }}>{money(ganancia)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[10, 20, 30, 40, 50].map((pct) => (
              <button key={pct} type="button"
                onClick={() => { setPrecioManual(true); setPrecioVenta(Math.round(costoTotal * (1 + pct / 100))); }}
                className="text-[11px] font-bold px-2 py-1 rounded-full border" style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
                +{pct}%
              </button>
            ))}
            <button type="button" onClick={() => { setPrecioManual(false); setPrecioVenta(costoTotal); }}
              className="text-[11px] font-bold px-2 py-1 rounded-full border border-gray-300 text-gray-500">Igualar al costo</button>
          </div>
        </div>

        <div className="flex items-center gap-3 mt-3 pt-2 border-t border-gray-200">
          <button onClick={() => setIncludeIva((v) => !v)} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${includeIva ? "bg-blue-600" : "bg-gray-300"}`}>
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${includeIva ? "translate-x-6" : "translate-x-1"}`} />
          </button>
          <span className="text-sm font-medium text-gray-700">IVA 16%</span>
          <span className="text-sm font-bold ml-auto" style={{ color: BID_NAVY }}>Total a cobrar: {money(totalCobrar)}</span>
        </div>
      </div>

      {cotResult && (
        <div className="rounded-xl p-3" style={{ backgroundColor: "#DCFCE7", border: "1px solid #86EFAC" }}>
          <p className="text-sm font-bold flex items-center gap-2" style={{ color: "#15803D" }}><FileText className="w-4 h-4" /> Cotización {cotResult.folio} generada</p>
          <div className="flex gap-2 mt-2">
            <Link to={`/cotizacion?token=${encodeURIComponent(cotResult.token || "")}`} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white" style={{ backgroundColor: BID_NAVY }}>Ver cotización</Link>
            <Link to="/mis-cotizaciones" className="text-xs font-bold px-3 py-1.5 rounded-lg border" style={{ borderColor: BID_NAVY, color: BID_NAVY }}>Mis cotizaciones</Link>
          </div>
        </div>
      )}

      {extraResult && (
        <div className="rounded-xl p-3" style={{ backgroundColor: "#DCFCE7", border: "1px solid #86EFAC" }}>
          <p className="text-sm font-bold flex items-center gap-2" style={{ color: "#15803D" }}><FileCheck2 className="w-4 h-4" /> Solicitud {extraResult.folio} enviada al cliente</p>
          <p className="text-xs text-gray-600 mt-1">El cliente autoriza con su firma desde el link. Al autorizar, las etapas/materiales se crean en este proyecto y el monto se suma a su saldo.</p>
          <div className="flex gap-2 mt-2">
            <Link to={`/solicitud-extra?token=${encodeURIComponent(extraResult.token || "")}`} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white" style={{ backgroundColor: BID_NAVY }}>Ver solicitud</Link>
            <button onClick={() => { navigator.clipboard?.writeText(appUrl(`/solicitud-extra?token=${encodeURIComponent(extraResult.token || "")}`)); toast({ title: "Link copiado" }); }} className="text-xs font-bold px-3 py-1.5 rounded-lg border" style={{ borderColor: BID_NAVY, color: BID_NAVY }}>Copiar link</button>
          </div>
        </div>
      )}

      {hasProject ? (
        <div className="space-y-3">
          <div className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
            <p className="text-sm font-bold mb-0.5" style={{ color: BID_NAVY }}>¿Qué quieres hacer con esta propuesta?</p>
            <p className="text-xs text-gray-500">Edita la propuesta arriba y elige el destino. Cada opción usa un flujo distinto — fíjate bien en la diferencia entre 1 y 2.</p>
          </div>

          {/* 1. SOLICITAR APROBACIÓN DEL EXTRA — continuidad de esta obra */}
          <div className="rounded-xl p-3" style={{ border: `2px solid ${BID_GOLD}`, backgroundColor: "#FFFDF5" }}>
            <button onClick={() => setExtraOpen((v) => !v)} className="w-full flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-extrabold" style={{ color: BID_NAVY }}>
                <FileCheck2 className="w-4 h-4" /> 1. Solicitar aprobación del extra
              </span>
              {extraOpen ? <ChevronUp className="w-4 h-4" style={{ color: BID_NAVY }} /> : <ChevronDown className="w-4 h-4" style={{ color: BID_NAVY }} />}
            </button>
            <p className="text-xs text-gray-600 mt-1.5">Es trabajo adicional de este mismo proyecto. El cliente lo autoriza con su firma y el monto se suma a este proyecto y a su saldo.</p>
            {extraOpen && (
              <div className="mt-3 space-y-2">
                <Textarea
                  value={hallazgo}
                  onChange={(e) => setHallazgo(e.target.value)}
                  placeholder="Hallazgo en obra: por qué se necesita este extra (ej: al retirar el azulejo encontramos humedad...)"
                  rows={2}
                  className="rounded-lg text-sm"
                />
                <div className="flex gap-2 items-center">
                  <Input type="number" className="rounded-lg text-sm max-w-[140px]" value={diasImpacto} onChange={(e) => setDiasImpacto(Number(e.target.value))} placeholder="Días de impacto" min="0" />
                  <button onClick={solicitarExtra} disabled={extraBusy}
                    className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-bold disabled:opacity-50"
                    style={{ minHeight: 44, backgroundColor: BID_GOLD, color: BID_NAVY }}>
                    {extraBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileCheck2 className="w-4 h-4" />} Solicitar aprobación
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2. GENERAR COTIZACIÓN APARTE — trabajo nuevo del mismo cliente */}
          <div className="rounded-xl p-3" style={{ border: "1px solid #E5E7EB", backgroundColor: "#F8FAFC" }}>
            <button onClick={generarCotizacion} disabled={genBusy || !!cotResult}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold disabled:opacity-50"
              style={{ minHeight: 44, backgroundColor: "transparent", color: BID_NAVY, border: `1px solid ${BID_NAVY}` }}>
              {genBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} 2. Generar cotización aparte
            </button>
            <p className="text-xs text-gray-600 mt-1.5">Es un trabajo nuevo, independiente de esta obra. Se genera una cotización con folio propio que el cliente acepta por separado. <strong>No afecta el saldo de este proyecto.</strong></p>
          </div>

          {/* 3. APLICAR AL PROYECTO — sin cobrar al cliente */}
          <div className="rounded-xl p-3" style={{ border: "1px solid #E5E7EB" }}>
            <p className="text-sm font-bold" style={{ color: BID_NAVY }}>3. Aplicar al proyecto</p>
            <p className="text-xs text-gray-500 mt-0.5 mb-2">Solo planear el trabajo en este proyecto, sin cobrarle al cliente. Crea etapas (OpStage), material (OpMaterial) y asigna los técnicos elegidos con firma+historial.</p>
            <SignaturePad onConfirm={setSig} title="Firma del responsable de obra" />
            {sig && <p className="text-xs text-green-600 mt-1">✓ Firma capturada</p>}
            <button onClick={aplicarProyecto} disabled={saving || !sig}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold disabled:opacity-50"
              style={{ minHeight: 44, backgroundColor: BID_NAVY, color: BID_GOLD }}>
              {saving ? <><Loader2 className="w-5 h-5 animate-spin" /> {progress.msg || "Aplicando..."} ({progress.done}/{progress.total})</> : <><Save className="w-5 h-5" /> Aplicar al proyecto</>}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <button onClick={generarCotizacion} disabled={genBusy || !!cotResult}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold disabled:opacity-50"
            style={{ minHeight: 52, backgroundColor: BID_GOLD, color: BID_NAVY }}>
            {genBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileText className="w-5 h-5" />} {cotResult ? "Cotización generada" : "Generar cotización"}
          </button>
          <div className="rounded-xl p-3 text-center" style={{ backgroundColor: "#F4F6F8", border: "1px dashed #CBD5E1" }}>
            <p className="text-xs text-gray-500">Este trabajo aún no tiene proyecto en Operaciones. La propuesta queda guardada como reporte; podrás aplicarla cuando se agende y exista el proyecto.</p>
          </div>
        </div>
      )}
      <p className="text-center text-xs text-gray-400 flex items-center justify-center gap-1">
        <Sparkles className="w-3 h-3" /> Propuesta editable — nada se aplica ni envía hasta que tú lo decidas.
      </p>

      {desgloseStage && (
        <EtapaDesgloseModal
          open={!!desgloseStage}
          onClose={() => setDesgloseStage(null)}
          stage={desgloseStage}
          work={work}
          transcription={transcription}
          onAddMaterials={addMatsFromDesglose}
        />
      )}
    </div>
  );
}
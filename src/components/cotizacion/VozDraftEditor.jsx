import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { Mic, Loader2, Plus, Trash2, Download, Mail, MessageCircle, Save, Package, Brain, CheckCircle2, Volume2, Trash, Undo2, AlertTriangle, Tag } from "lucide-react";
import { linkCotizacion } from "@/lib/compartirWhatsApp";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

// Editor de un borrador de cotización por voz. Reusa actualizarCotizacion /
// enviarCotizacionEmail / marcarCotizacionEnviada. No envía nada automáticamente:
// el usuario edita y decide guardar/enviar. AUTOSAVE: guarda el borrador
// automáticamente mientras se edita (no pierde nada si se cierra el modal).
export default function VozDraftEditor({ draft, client, conceptLabel, onSent, onDiscard }) {
  const { toast } = useToast();
  const [materials, setMaterials] = useState([]);
  const [labor, setLabor] = useState(0);
  const [hours, setHours] = useState(0);
  const [stages, setStages] = useState([]);
  const [aiIntro, setAiIntro] = useState("");
  const [description, setDescription] = useState("");
  const [subtotal, setSubtotal] = useState(0);
  const [includeIva, setIncludeIva] = useState(false);
  const [html, setHtml] = useState("");
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [showTransc, setShowTransc] = useState(false);
  const [autoStatus, setAutoStatus] = useState(""); // "" | "guardando" | "guardado"

  const loadedRef = useRef(false);
  const firstSaveRef = useRef(true);

  const conceptos = draft?.voz_conceptos || [];

  useEffect(() => {
    if (!draft) return;
    setMaterials(draft.materials || []);
    setLabor(draft.suggested_labor_cost || 0);
    setHours(draft.estimated_hours || 0);
    setStages(draft.stages || []);
    setAiIntro(draft.ai_intro || "");
    setDescription(draft.service_description || "");
    setSubtotal(draft.subtotal || 0);
    setHtml(draft.html || "");
    loadedRef.current = true;
    firstSaveRef.current = true;
  }, [draft]);

  useEffect(() => {
    const m = materials.reduce((s, x) => s + (Number(x.cost) || 0) * (Number(x.quantity) || 1), 0);
    setSubtotal(Math.round((m + (Number(labor) || 0)) * 100) / 100);
  }, [materials, labor]);

  const updMat = (i, k, v) => setMaterials(p => p.map((m, idx) => idx === i ? { ...m, [k]: v } : m));
  const addMat = () => setMaterials(p => [...p, { name: "", quantity: 1, unit: "pieza", cost: 0, source: "estimado_ia", inventory_item_id: "" }]);
  const delMat = (i) => setMaterials(p => p.filter((_, idx) => idx !== i));
  const updStage = (i, k, v) => setStages(p => p.map((s, idx) => idx === i ? { ...s, [k]: v } : s));
  const updBullet = (si, bi, v) => setStages(p => p.map((s, idx) => idx === si ? { ...s, bullets: (s.bullets || []).map((b, j) => j === bi ? v : b) } : s));
  const addBullet = (si) => setStages(p => p.map((s, idx) => idx === si ? { ...s, bullets: [...(s.bullets || []), ""] } : s));
  const delBullet = (si, bi) => setStages(p => p.map((s, idx) => idx === si ? { ...s, bullets: (s.bullets || []).filter((_, j) => j !== bi) } : s));
  const iva = includeIva ? subtotal * 0.16 : 0;
  const total = subtotal + iva;

  // AUTOSAVE debounced: guarda el borrador mientras se edita. No envía nada.
  useEffect(() => {
    if (!loadedRef.current || !draft?.cotizacion_id) return;
    if (firstSaveRef.current) { firstSaveRef.current = false; return; } // saltar carga inicial
    const t = setTimeout(async () => {
      setAutoStatus("guardando");
      try {
        const r = await base44.functions.invoke("actualizarCotizacion", {
          cotizacion_id: draft.cotizacion_id,
          ai_intro: aiIntro, description, stages, subtotal, include_iva: includeIva,
          service_type: client.service_type, client_name: client.client_name,
          voz_materiales: materials, voz_horas_estimadas: hours, voz_mano_obra: labor,
        });
        const d = r?.data ?? r;
        if (d?.html) setHtml(d.html);
        setAutoStatus("guardado");
      } catch { setAutoStatus(""); }
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materials, labor, hours, stages, aiIntro, description, subtotal, includeIva]);

  async function guardar() {
    setSaving(true);
    try {
      const r = await base44.functions.invoke("actualizarCotizacion", {
        cotizacion_id: draft.cotizacion_id,
        ai_intro: aiIntro, description, stages, subtotal, include_iva: includeIva,
        service_type: client.service_type, client_name: client.client_name,
        voz_materiales: materials, voz_horas_estimadas: hours, voz_mano_obra: labor,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      if (d?.html) setHtml(d.html);
      toast({ title: "Borrador guardado", description: "Puedes seguir editándolo o enviarlo." });
    } catch (e) {
      toast({ title: "Error al guardar", description: e?.message || String(e), variant: "destructive" });
    } finally { setSaving(false); }
  }

  async function enviarEmail() {
    if (!draft?.cotizacion_id) return;
    if (!client.client_email) { toast({ title: "Agrega el email del cliente" }); return; }
    setSending(true);
    try {
      const r = await base44.functions.invoke("enviarCotizacionEmail", { cotizacion_id: draft.cotizacion_id });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      toast({ title: "Correo enviado", description: `A ${client.client_email}. La cotización quedó vigente.` });
      onSent?.();
    } catch (e) {
      toast({ title: "No se pudo enviar", description: e?.message || String(e), variant: "destructive" });
    } finally { setSending(false); }
  }

  // Compartir por WhatsApp = ENVIAR. Abre WhatsApp síncrono (primera línea del
  // tap, preserva user activation en móvil) e INMEDIATAMENTE marca la cotización
  // como activa (borrador -> activa) y avanza el lead. Sin diálogos, sin preguntar:
  // en cuanto se entrega el link al cliente, la cotización deja de ser borrador.
  // No confiamos en el retorno de window.open (en móvil no es confiable).
  function whatsapp() {
    if (!draft?.cotizacion_id) return;
    const phone = (client.client_phone || "").replace(/\D/g, "");
    const link = linkCotizacion(draft?.token);
    const msg = `Hola ${client.client_name} 👋, gracias por tu interés en BID. Aquí está tu cotización ${draft?.folio || ""}. ${link}. Vigencia: 7 días. — Equipo BID`;
    const waUrl = `https://wa.me/52${phone}?text=${encodeURIComponent(msg)}`;
    try { window.open(waUrl, "_blank"); } catch (_) {}
    base44.functions.invoke("marcarCotizacionEnviada", { cotizacion_id: draft.cotizacion_id })
      .then(() => { toast({ title: "Cotización enviada", description: "Quedó vigente y el lead avanzó a Cotizado." }); onSent?.(); })
      .catch(() => { toast({ title: "No se pudo publicar la cotización", description: "Reintenta en un momento.", variant: "destructive" }); });
  }

  // Botón de seguridad: regresar la cotización a borrador si se compartió por error.
  function desmarcarEnviada() {
    if (!draft?.cotizacion_id) return;
    if (!window.confirm("¿Regresar esta cotización a borrador? El link que ya recibió el cliente dejará de funcionar y el lead volverá a Leads.")) return;
    base44.functions.invoke("desmarcarCotizacionEnviada", { cotizacion_id: draft.cotizacion_id })
      .then(() => { toast({ title: "Cotización regresada a borrador", description: "El link público se desactivó." }); onSent?.(); })
      .catch(() => { toast({ title: "No se pudo regresar a borrador", description: "Reintenta en un momento.", variant: "destructive" }); });
  }

  async function descartar() {
    if (!draft?.cotizacion_id) return;
    if (!window.confirm("¿Descartar este borrador? Se cancelará y el lead volverá a estar sin cotización en curso.")) return;
    try {
      await base44.functions.invoke("actualizarCotizacion", { cotizacion_id: draft.cotizacion_id, status: "cancelada" });
      toast({ title: "Borrador descartado" });
      onDiscard?.();
    } catch (e) {
      toast({ title: "No se pudo descartar", description: e?.message || String(e), variant: "destructive" });
    }
  }

  function descargar() {
    const fname = (draft?.file_name || `cotizacion-${draft?.folio || "bid"}`).replace(/\.pdf$/i, "");
    const w = window.open("", "_blank");
    if (!w) { toast({ title: "Bloqueado", description: "Permite pop-ups para descargar" }); return; }
    w.document.open();
    w.document.write(html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},300)}<\/script>`);
    w.document.close();
  }

  if (!draft) return null;

  return (
    <div className="px-4 sm:px-5 py-4 space-y-4">
      {conceptLabel && (
        <div className="rounded-xl px-3 py-2 text-sm font-bold" style={{ backgroundColor: "#FFF3D0", color: BID_NAVY }}>
          <Mic className="w-4 h-4 inline -mt-0.5 mr-1" /> {conceptLabel}
        </div>
      )}

      {/* Conceptos/audios grabados (solo lectura — lo que se grabó en la sesión) */}
      {conceptos.length > 0 && (
        <div className="rounded-xl border" style={{ borderColor: "#E5E7EB" }}>
          <button onClick={() => setShowTransc(v => !v)} className="w-full flex items-center justify-between px-3 py-2 text-sm font-semibold" style={{ color: BID_NAVY }}>
            <span className="flex items-center gap-2"><Volume2 className="w-4 h-4" /> Conceptos grabados ({conceptos.length})</span>
            {showTransc ? <span className="text-xs">ocultar</span> : <span className="text-xs">mostrar</span>}
          </button>
          {showTransc && (
            <div className="px-3 pb-3 space-y-2">
              {conceptos.map((c, i) => (
                <div key={i} className="rounded-lg p-2" style={{ backgroundColor: "#F8FAFC" }}>
                  <p className="text-xs font-bold" style={{ color: BID_NAVY }}>{i + 1}. {c.title || `Concepto ${i + 1}`}</p>
                  <p className="text-xs text-gray-500 mt-0.5 whitespace-pre-wrap">{c.transcription || ""}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Indicador de autosave */}
      {autoStatus === "guardando" && (
        <p className="text-[11px] text-gray-400 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Guardando...</p>
      )}
      {autoStatus === "guardado" && (
        <p className="text-[11px] text-green-600 flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Guardado automáticamente</p>
      )}

      {materials.some(m => m.precio_vencido) && (
        <div className="rounded-xl p-3 text-xs font-semibold flex items-center gap-2" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C", border: "1px solid #FCA5A5" }}>
          <AlertTriangle className="w-4 h-4" /> Hay materiales con precio de proveedor vencido (más de 90 días). Revisa la lista antes de enviar la cotización.
        </div>
      )}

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
                <Input className="flex-1 rounded-lg text-sm" value={m.name} onChange={e => updMat(i, "name", e.target.value)} placeholder="Material" />
                <button onClick={() => delMat(i)} className="p-1.5 text-red-500"><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <Input type="number" className="rounded-lg text-sm" value={m.quantity} onChange={e => updMat(i, "quantity", Number(e.target.value))} placeholder="Cant." />
                <Input className="rounded-lg text-sm" value={m.unit} onChange={e => updMat(i, "unit", e.target.value)} placeholder="Unidad" />
                <Input type="number" className="rounded-lg text-sm" value={m.cost} onChange={e => updMat(i, "cost", Number(e.target.value))} placeholder="Costo unit." />
              </div>
              <div className="flex justify-between items-center mt-1.5">
                <span className="text-xs text-gray-400">{money((Number(m.cost) || 0) * (Number(m.quantity) || 1))}</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {m.source === "historico" && <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}><Package className="w-3 h-3" /> Compra real</span>}
                  {m.source === "lista_proveedor" && <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}><Tag className="w-3 h-3" /> Lista de proveedor{m.supplier ? ` · ${m.supplier}` : ""}</span>}
                  {m.source === "inventario" && <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}><Package className="w-3 h-3" /> Inventario (costo real)</span>}
                  {m.source === "estimado_ia" && <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}><Brain className="w-3 h-3" /> Estimado por IA</span>}
                  {m.precio_vencido && <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }}><AlertTriangle className="w-3 h-3" /> Precio vencido</span>}
                </div>
              </div>
            </div>
          ))}
          {materials.length === 0 && <p className="text-sm text-gray-400 py-2">Sin materiales detectados.</p>}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Label className="text-xs font-semibold text-gray-600 flex-1">Mano de obra ($)</Label>
          <Input type="number" className="rounded-lg text-sm max-w-[140px]" value={labor} onChange={e => setLabor(Number(e.target.value))} />
        </div>
        <div className="flex items-center gap-2 mt-2">
          <Label className="text-xs font-semibold text-gray-600 flex-1">Horas estimadas</Label>
          <Input type="number" className="rounded-lg text-sm max-w-[140px]" value={hours} onChange={e => setHours(Number(e.target.value))} />
        </div>
      </div>

      <div><Label className="text-xs font-semibold text-gray-600">Intro</Label>
        <Textarea className="mt-1 rounded-xl text-sm" rows={3} value={aiIntro} onChange={e => setAiIntro(e.target.value)} /></div>
      <div><Label className="text-xs font-semibold text-gray-600">Descripción</Label>
        <Textarea className="mt-1 rounded-xl text-sm" rows={2} value={description} onChange={e => setDescription(e.target.value)} /></div>

      {/* Etapas */}
      <div>
        <Label className="text-sm font-bold" style={{ color: BID_NAVY }}>Etapas</Label>
        <div className="mt-2 space-y-2">
          {stages.map((s, si) => (
            <div key={si} className="rounded-xl p-2.5 border" style={{ borderColor: "#E5E7EB" }}>
              <Input className="rounded-lg text-sm font-semibold mb-1.5" value={s.title} onChange={e => updStage(si, "title", e.target.value)} placeholder="Título" />
              <Input className="rounded-lg text-sm mb-1.5" value={s.description || ""} onChange={e => updStage(si, "description", e.target.value)} placeholder="Descripción" />
              {(s.bullets || []).map((b, bi) => (
                <div key={bi} className="flex gap-1.5 items-center mt-1">
                  <span style={{ color: BID_NAVY }} className="text-xs">✓</span>
                  <Input className="rounded-lg text-sm flex-1" value={b} onChange={e => updBullet(si, bi, e.target.value)} placeholder={`Bullet ${bi + 1}`} />
                  <button onClick={() => delBullet(si, bi)} className="text-red-500 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              <button onClick={() => addBullet(si)} className="text-xs font-semibold mt-1 flex items-center gap-1" style={{ color: BID_NAVY }}><Plus className="w-3 h-3" /> Bullet</button>
            </div>
          ))}
        </div>
      </div>

      {/* Subtotal + IVA */}
      <div className="rounded-xl p-3" style={{ backgroundColor: "#F8FAFC", border: "1px solid #E5E7EB" }}>
        <div className="flex items-center gap-2">
          <Label className="text-xs font-semibold text-gray-600 flex-1">Subtotal (MXN)</Label>
          <Input type="number" className="rounded-lg text-sm font-bold max-w-[140px]" value={subtotal} onChange={e => setSubtotal(Number(e.target.value))} />
        </div>
        <div className="flex items-center gap-3 mt-2">
          <button onClick={() => setIncludeIva(v => !v)} className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${includeIva ? "bg-blue-600" : "bg-gray-300"}`}>
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${includeIva ? "translate-x-6" : "translate-x-1"}`} />
          </button>
          <span className="text-sm font-medium text-gray-700">IVA 16%</span>
          <span className="text-sm font-bold ml-auto" style={{ color: BID_NAVY }}>Total: {money(total)}</span>
        </div>
      </div>

      {/* Vista previa */}
      <div>
        <Label className="text-xs font-semibold text-gray-600">Vista previa</Label>
        <iframe srcDoc={html} title="preview" className="w-full h-64 mt-1 border rounded-xl bg-white" />
      </div>

      {/* Descartar borrador */}
      {draft?.cotizacion_id && (
        <button onClick={descartar} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-red-600 border border-red-200 hover:bg-red-50 transition-all">
          <Trash className="w-4 h-4" /> Descartar borrador
        </button>
      )}

      {/* Guardar (manual, además del autosave) */}
      <button onClick={guardar} disabled={saving}
        className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold disabled:opacity-50"
        style={{ minHeight: 52, backgroundColor: BID_NAVY, color: BID_GOLD }}>
        {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />} {saving ? "Guardando..." : "Guardar borrador"}
      </button>
      {draft?.cotizacion_id && (
        <div className="grid grid-cols-2 gap-2">
          <button onClick={descargar} className="flex flex-col items-center gap-1 py-2.5 rounded-xl text-xs font-bold text-white" style={{ backgroundColor: BID_NAVY }}>
            <Download className="w-4 h-4" /> PDF
          </button>
          <button onClick={whatsapp} disabled={!client.client_phone} className="flex flex-col items-center gap-1 py-2.5 rounded-xl text-xs font-bold text-green-700 border border-green-300 disabled:opacity-40">
            <MessageCircle className="w-4 h-4" /> WhatsApp
          </button>
          <button onClick={enviarEmail} disabled={sending || !client.client_email} className="flex flex-col items-center gap-1 py-2.5 rounded-xl text-xs font-bold text-blue-700 border border-blue-300 disabled:opacity-40">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />} Email
          </button>
          <button onClick={desmarcarEnviada} className="flex flex-col items-center gap-1 py-2.5 rounded-xl text-xs font-bold text-gray-600 border border-gray-300">
            <Undo2 className="w-4 h-4" /> No enviada
          </button>
        </div>
      )}
      <p className="text-center text-xs text-gray-400 flex items-center justify-center gap-1"><CheckCircle2 className="w-3 h-3" /> Borrador — no se envía hasta que tú lo decidas.</p>


    </div>
  );
}
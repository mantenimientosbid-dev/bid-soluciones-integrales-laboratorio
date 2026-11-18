import React, { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Upload, Loader2, FileText, AlertTriangle, CheckCircle2, Boxes, Layers, FileWarning } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const MAX_UPLOAD_MB = 50;

function mergeCats(existing, incoming) {
  const map = new Map();
  for (const c of existing) map.set(c.nombre, { ...c });
  for (const c of incoming) {
    const n = c.nombre || "Sin categoría";
    if (!map.has(n)) map.set(n, { nombre: n, familias: [], product_count: 0 });
    const m = map.get(n);
    m.familias = [...new Set([...(m.familias || []), ...(c.familias || [])])];
    m.product_count = (Number(m.product_count) || 0) + (Number(c.product_count) || 0);
  }
  return [...map.values()];
}

export default function ImportarFichaTecnicaModal({ open, onOpenChange, presetSupplierId }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef(null);

  const [fase, setFase] = useState("config"); // config | analyzing | block_progress | preview | saving | done
  const [mode, setMode] = useState("existing");
  const [supplierId, setSupplierId] = useState(presetSupplierId || "");
  const [newSupplierName, setNewSupplierName] = useState("");
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState("");
  const [fileTooBig, setFileTooBig] = useState(false);
  const [phase1, setPhase1] = useState(null);
  const [blocksState, setBlocksState] = useState([]);
  const [progress, setProgress] = useState(null);
  const [merged, setMerged] = useState({ categorias: [], familias: [], product_count: 0, categorias_sugeridas: [], marcas: [], productos: [] });
  const [modo, setModo] = useState("categorias");
  const [result, setResult] = useState(null);
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [rangeLoading, setRangeLoading] = useState(false);
  const [rangeProductos, setRangeProductos] = useState([]);

  const { data: suppliers = [] } = useQuery({
    queryKey: ["bidos-suppliers"],
    queryFn: () => base44.entities.Supplier.list("-created_date", 500),
  });

  const reset = () => {
    setFase("config"); setMode("existing"); setSupplierId(presetSupplierId || ""); setNewSupplierName("");
    setFile(null); setFileUrl(""); setFileTooBig(false); setPhase1(null); setBlocksState([]); setProgress(null);
    setMerged({ categorias: [], familias: [], product_count: 0, categorias_sugeridas: [], marcas: [], productos: [] });
    setModo("categorias"); setResult(null); setRangeStart(""); setRangeEnd(""); setRangeLoading(false); setRangeProductos([]);
    if (fileRef.current) fileRef.current.value = "";
  };
  const close = () => { reset(); onOpenChange(false); };

  function onFileChange(e) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setFileTooBig(f && f.size > MAX_UPLOAD_MB * 1024 * 1024);
  }

  // --- Fase 1 ---
  async function analizar() {
    const sid = mode === "existing" ? supplierId : "";
    if (mode === "existing" && !sid) { toast({ title: "Selecciona un proveedor", variant: "destructive" }); return; }
    if (mode === "new" && !newSupplierName.trim()) { toast({ title: "Escribe el nombre del proveedor", variant: "destructive" }); return; }
    if (!file) { toast({ title: "Selecciona un PDF", variant: "destructive" }); return; }
    if (fileTooBig) { toast({ title: `El archivo pesa más de ${MAX_UPLOAD_MB} MB`, description: "Parte el PDF y súbelo por partes.", variant: "destructive" }); return; }
    setFase("analyzing");
    try {
      let sidFinal = sid;
      if (mode === "new") {
        const s = await base44.entities.Supplier.create({ name: newSupplierName.trim(), active: true });
        sidFinal = s.id; setSupplierId(sidFinal);
        qc.invalidateQueries({ queryKey: ["bidos-suppliers"] });
      }
      const up = await base44.integrations.Core.UploadFile({ file });
      const furl = up?.file_url || up?.url || up;
      setFileUrl(furl);
      const r = await base44.functions.invoke("importarFichaTecnica", { file_url: furl, supplier_id: sidFinal });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);

      if (d.status === "ok") {
        setMerged({ categorias: d.categorias || [], familias: d.familias || [], product_count: d.product_count || 0, categorias_sugeridas: d.categorias_sugeridas || [], marcas: d.marcas || [], productos: d.productos || [] });
        setPhase1(d);
        setModo(d.productos?.length ? "materiales" : "categorias");
        setFase("preview");
      } else if (d.status === "too_large") {
        setPhase1(d);
        procesarBloques(d.blocks, d.page_count, furl, sidFinal);
      } else if (d.status === "pdf_load_failed") {
        setPhase1(d);
        setMerged({ categorias: [], familias: [], product_count: 0, categorias_sugeridas: [], marcas: [], productos: [] });
        setFase("preview");
        toast({ title: "No se pudo leer el PDF", description: "Parece escaneado o está dañado. Puedes guardarlo como ficha igual.", variant: "destructive" });
      } else {
        throw new Error("Respuesta inesperada del análisis");
      }
    } catch (e) {
      toast({ title: "Error al analizar", description: e?.message || String(e), variant: "destructive" });
      setFase("config");
    }
  }

  // --- Fase 2: loop de bloques ---
  async function procesarBloques(blocks, pageCount, furl, sid) {
    setFase("block_progress");
    const acc = { categorias: [], familias: [], product_count: 0, categorias_sugeridas: [], marcas: [] };
    const bs = blocks.map(b => ({ ...b, status: "pending" }));
    setBlocksState(bs);
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      setProgress({ text: `Procesando páginas ${b.start}-${b.end} de ${pageCount}…`, i: i + 1, total: blocks.length });
      bs[i] = { ...b, status: "processing" }; setBlocksState([...bs]);
      try {
        const r = await base44.functions.invoke("importarFichaTecnica", { file_url: furl, supplier_id: sid, block_start: b.start, block_end: b.end });
        const d = r?.data ?? r;
        if (d?.status === "block_done") {
          acc.categorias = mergeCats(acc.categorias, d.categorias || []);
          acc.familias = [...new Set([...acc.familias, ...(d.familias || [])])];
          acc.product_count += d.product_count || 0;
          acc.categorias_sugeridas = [...new Set([...acc.categorias_sugeridas, ...(d.categorias_sugeridas || [])])];
          acc.marcas = [...new Set([...acc.marcas, ...(d.marcas || [])])];
          bs[i] = { ...b, status: "done", product_count: d.product_count || 0 };
        } else {
          bs[i] = { ...b, status: "failed", reason: d?.reason || d?.error || "falló" };
        }
      } catch (e) {
        bs[i] = { ...b, status: "failed", reason: e?.message || "error" };
      }
      setBlocksState([...bs]);
    }
    setMerged({ ...acc, productos: [] });
    setModo("categorias");
    setFase("preview");
  }

  // --- Extraer materiales de un rango (para catálogos grandes) ---
  async function extraerRango() {
    const s = parseInt(rangeStart), e = parseInt(rangeEnd);
    if (!s || !e || s > e) { toast({ title: "Rango inválido", variant: "destructive" }); return; }
    setRangeLoading(true);
    try {
      const r = await base44.functions.invoke("importarFichaTecnica", { file_url: fileUrl, supplier_id: supplierId, block_start: s, block_end: e, extract_products: true });
      const d = r?.data ?? r;
      if (d?.status === "block_done") {
        setRangeProductos(d.productos || []);
        if (!d.productos?.length) toast({ title: "Sin productos en ese rango", description: "Intenta otro rango de páginas." });
      } else if (d?.status === "block_failed") {
        toast({ title: "No se pudo procesar ese rango", description: d.reason, variant: "destructive" });
      } else {
        toast({ title: "Error", description: d?.error || "inesperado", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Error al extraer rango", description: e?.message, variant: "destructive" });
    } finally { setRangeLoading(false); }
  }

  // --- Confirmar (guardar) ---
  async function confirmar(modoGuardar) {
    setFase("saving");
    try {
      const sup = suppliers.find(s => s.id === supplierId);
      let productos = [];
      if (modoGuardar === "materiales") {
        productos = rangeProductos.length ? rangeProductos : (merged.productos || []);
        if (productos.length > 200) {
          toast({ title: `Son ${productos.length} materiales`, description: "El máximo es 200. Usa 'solo categorías' o reduce el rango.", variant: "destructive" });
          setFase("preview"); return;
        }
      }
      const categoriasFicha = (merged.categorias || []).map(c => ({ nombre: c.nombre, modelos: [] }));
      const r = await base44.functions.invoke("confirmarFichaTecnica", {
        supplier_id: supplierId, supplier_name: sup?.name || newSupplierName,
        file_url: fileUrl, file_name: file?.name || "",
        modo: modoGuardar, productos, categorias: categoriasFicha,
        categorias_sugeridas: merged.categorias_sugeridas || [], specs_text: "",
      });
      const d = r?.data ?? r;
      if (!d?.ok) {
        toast({ title: "No se pudo guardar", description: d?.message || "Error desconocido", variant: "destructive" });
        setFase("preview"); return;
      }
      setResult({ ...d, modo: modoGuardar });
      qc.invalidateQueries({ queryKey: ["bidos-fichas-tecnicas"] });
      qc.invalidateQueries({ queryKey: ["bidos-materials"] });
      qc.invalidateQueries({ queryKey: ["bidos-proveedor-material"] });
      setFase("done");
    } catch (e) {
      toast({ title: "Error al guardar", description: e?.message || String(e), variant: "destructive" });
      setFase("preview");
    }
  }

  const totalCats = merged.categorias?.length || 0;
  const totalFamilias = merged.familias?.length || 0;
  const tieneProductos = (merged.productos?.length || rangeProductos.length) > 0;
  const productosParaCrear = rangeProductos.length || merged.productos?.length || 0;
  const sobreTope = productosParaCrear > 200;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); else onOpenChange(o); }}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <FileText className="w-5 h-5" /> Subir catálogo de proveedor
          </DialogTitle>
        </DialogHeader>

        {/* CONFIG */}
        {fase === "config" && (
          <div className="space-y-4 py-1">
            <div className="rounded-lg p-3 text-xs text-gray-600" style={{ backgroundColor: "#F1F5F9" }}>
              <p className="font-semibold mb-1" style={{ color: BID_NAVY }}>¿Qué hace esto?</p>
              Extrae las <b>categorías y familias</b> que maneja el proveedor (no cada SKU) para que el cotizador sepa a quién pedirle cotizaciones. El PDF queda guardado como ficha técnica para consulta. <b>Máximo de subida: {MAX_UPLOAD_MB} MB.</b>
            </div>
            <div>
              <Label className="text-xs font-semibold text-gray-600 mb-1 block">Proveedor</Label>
              <div className="flex gap-2 mb-2 text-xs">
                <button onClick={() => setMode("existing")} className={`px-3 py-1 rounded-full font-semibold ${mode === "existing" ? "text-white" : "bg-gray-100 text-gray-600"}`} style={mode === "existing" ? { backgroundColor: BID_NAVY } : {}}>Existente</button>
                <button onClick={() => setMode("new")} className={`px-3 py-1 rounded-full font-semibold ${mode === "new" ? "text-white" : "bg-gray-100 text-gray-600"}`} style={mode === "new" ? { backgroundColor: BID_NAVY } : {}}>Crear nuevo</button>
              </div>
              {mode === "existing" ? (
                <select value={supplierId} onChange={e => setSupplierId(e.target.value)} className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white">
                  <option value="">— Selecciona proveedor —</option>
                  {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              ) : <Input value={newSupplierName} onChange={e => setNewSupplierName(e.target.value)} placeholder="Nombre del proveedor" />}
            </div>
            <div>
              <Label className="text-xs font-semibold text-gray-600 mb-1 block">Catálogo PDF</Label>
              <input ref={fileRef} type="file" accept=".pdf" onChange={onFileChange}
                className="block w-full text-sm text-gray-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:cursor-pointer file:bg-[#013144] file:text-white" />
              {file && <p className="text-xs text-gray-500 mt-1">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</p>}
            </div>
            {fileTooBig && (
              <div className="rounded-xl p-3 text-xs" style={{ backgroundColor: "#FEE2E2", border: "1px solid #FCA5A5", color: "#991B1B" }}>
                <AlertTriangle className="w-4 h-4 inline -mt-0.5 mr-1" />
                Este archivo pesa <b>{(file.size / 1024 / 1024).toFixed(1)} MB</b> y el máximo de subida es <b>{MAX_UPLOAD_MB} MB</b>. Parte el PDF en archivos más chicos (ej. con un divisor de PDF) y súbelos <b>uno por uno</b>; cada parte se acumula al mismo proveedor.
              </div>
            )}
            <Button onClick={analizar} disabled={!file || fileTooBig} className="w-full" style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 48 }}>
              <Upload className="w-5 h-5 mr-2" /> Cargar y analizar catálogo
            </Button>
          </div>
        )}

        {/* ANALYZING */}
        {fase === "analyzing" && (
          <div className="py-10 text-center">
            <Loader2 className="w-10 h-10 mx-auto animate-spin" style={{ color: BID_NAVY }} />
            <p className="text-sm font-semibold mt-3" style={{ color: BID_NAVY }}>Analizando catálogo…</p>
            <p className="text-xs text-gray-500">Subiendo y detectando número de páginas…</p>
          </div>
        )}

        {/* BLOCK PROGRESS */}
        {fase === "block_progress" && phase1 && (
          <div className="space-y-3 py-2">
            <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY, border: "1px solid #C7D2FE" }}>
              <Layers className="w-4 h-4 inline -mt-0.5 mr-1" />
              Catálogo grande: <b>{phase1.page_count} páginas</b> · {phase1.file_size_mb} MB. Procesando en <b>{phase1.blocks?.length}</b> bloques de {phase1.block_pages} páginas. Extrayendo categorías y familias (no cada SKU).
            </div>
            {progress && (
              <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: BID_NAVY }}>
                <Loader2 className="w-4 h-4 animate-spin" /> {progress.text} <span className="text-gray-400">({progress.i}/{progress.total})</span>
              </div>
            )}
            <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
              <div className="h-full transition-all" style={{ width: `${(progress?.i || 0) / (progress?.total || 1) * 100}%`, backgroundColor: BID_NAVY }} />
            </div>
            <div className="max-h-40 overflow-y-auto rounded-xl border" style={{ borderColor: "#E5E7EB" }}>
              {blocksState.map((b, i) => (
                <div key={i} className="px-3 py-1.5 flex items-center gap-2 text-xs border-t" style={{ borderColor: "#F1F5F9" }}>
                  {b.status === "done" ? <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "#15803D" }} />
                    : b.status === "processing" ? <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: BID_NAVY }} />
                    : b.status === "failed" ? <FileWarning className="w-3.5 h-3.5 text-red-500" />
                    : <span className="w-3.5 h-3.5 rounded-full border border-gray-300" />}
                  <span className="text-gray-600">Págs. {b.start}-{b.end}</span>
                  {b.status === "done" && <span className="text-gray-400">· {b.product_count} productos</span>}
                  {b.status === "failed" && <span className="text-red-500">· {b.reason}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PREVIEW */}
        {fase === "preview" && (
          <div className="space-y-4 py-1">
            {phase1?.status === "pdf_load_failed" && (
              <div className="rounded-xl p-3 text-xs" style={{ backgroundColor: "#FEE2E2", border: "1px solid #FCA5A5", color: "#991B1B" }}>
                <AlertTriangle className="w-4 h-4 inline -mt-0.5 mr-1" />
                No se pudo leer el texto del PDF (parece escaneado o está dañado). <b>Aun así puedes guardar el PDF como ficha técnica</b> para consultarlo cuando necesites un código o medida.
              </div>
            )}
            {phase1?.page_count > 0 && (
              <p className="text-xs text-gray-500">{phase1.page_count} páginas · {phase1.file_size_mb} MB</p>
            )}

            {totalCats > 0 && (
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#E0E7FF" }}>
                  <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{totalCats}</p>
                  <p className="text-[11px] text-gray-600 font-medium">Categorías</p>
                </div>
                <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#F1F5F9" }}>
                  <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{totalFamilias}</p>
                  <p className="text-[11px] text-gray-600 font-medium">Familias</p>
                </div>
                <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: merged.product_count > 0 ? "#FEF3C7" : "#F1F5F9" }}>
                  <p className="text-2xl font-extrabold" style={{ color: "#92400E" }}>{merged.product_count}</p>
                  <p className="text-[11px] text-gray-600 font-medium">Productos detectados</p>
                </div>
              </div>
            )}

            {(merged.categorias_sugeridas?.length > 0) && (
              <div className="rounded-xl border p-3" style={{ borderColor: "#FFCC16", backgroundColor: "#FFFBE6" }}>
                <p className="text-xs font-bold mb-1" style={{ color: "#946800" }}>Categorías BID sugeridas (NO asignadas — confírmalas editando el proveedor):</p>
                <div className="flex flex-wrap gap-1">
                  {merged.categorias_sugeridas.map((c, i) => (
                    <span key={i} className="text-[11px] px-2 py-0.5 rounded-full font-semibold" style={{ backgroundColor: "#FDE68A", color: "#92400E" }}>{c}</span>
                  ))}
                </div>
              </div>
            )}

            {totalCats > 0 && (
              <div className="rounded-xl border overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
                <div className="px-3 py-2 text-xs font-bold" style={{ color: BID_NAVY, backgroundColor: "#F8FAFC" }}>Categorías y familias detectadas</div>
                <div className="max-h-44 overflow-y-auto">
                  {merged.categorias.map((c, i) => (
                    <div key={i} className="px-3 py-2 border-t" style={{ borderColor: "#F1F5F9" }}>
                      <p className="text-xs font-bold text-gray-800">{c.nombre} <span className="font-normal text-gray-400">· ~{c.product_count} productos</span></p>
                      {c.familias?.length > 0 && <p className="text-[11px] text-gray-500">{c.familias.join(" · ")}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Productos individuales (solo catálogos chicos o rango extraído) */}
            {merged.productos?.length > 0 && (
              <div className="rounded-xl border overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
                <div className="px-3 py-2 text-xs font-bold flex items-center justify-between" style={{ color: BID_NAVY, backgroundColor: "#F8FAFC" }}>
                  <span>Productos detectados ({merged.productos.length})</span>
                  <span className="text-[10px] font-normal text-gray-500"><span style={{ color: "#B91C1C" }}>baja</span> = revisar</span>
                </div>
                <div className="max-h-40 overflow-y-auto">
                  {merged.productos.slice(0, 60).map((p, i) => (
                    <div key={i} className="px-3 py-1.5 flex items-center gap-2 text-xs border-t" style={{ borderColor: "#F8FAFC" }}>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: p.confidence === "baja" ? "#FEE2E2" : p.confidence === "media" ? "#FEF3C7" : "#DCFCE7", color: p.confidence === "baja" ? "#B91C1C" : p.confidence === "media" ? "#92400E" : "#15803D" }}>{p.confidence || "media"}</span>
                      <span className="font-medium text-gray-800 flex-1 truncate">{p.nombre || "—"}</span>
                      {p.medidas && <span className="text-gray-500 truncate">{p.medidas}</span>}
                      {p.unit && <span className="text-gray-400">· {p.unit}</span>}
                    </div>
                  ))}
                  {merged.productos.length > 60 && <p className="px-3 py-2 text-[11px] text-gray-400">…y {merged.productos.length - 60} más (no se muestran todos).</p>}
                </div>
              </div>
            )}

            {/* Rango para catálogos grandes: extraer materiales de una sección */}
            {phase1?.status === "too_large" && (
              <div className="rounded-xl border p-3" style={{ borderColor: "#E5E7EB" }}>
                <p className="text-xs font-bold mb-1" style={{ color: BID_NAVY }}>¿Necesitas crear materiales de una sección específica?</p>
                <p className="text-[11px] text-gray-500 mb-2">Por defecto solo se crean categorías. Si quieres materiales de ciertas páginas, indica el rango (1-{phase1.page_count}) y extráelos:</p>
                <div className="flex items-center gap-2">
                  <Input type="number" placeholder="Página inicial" value={rangeStart} onChange={e => setRangeStart(e.target.value)} className="max-w-[120px] h-8" />
                  <span className="text-gray-400">–</span>
                  <Input type="number" placeholder="Página final" value={rangeEnd} onChange={e => setRangeEnd(e.target.value)} className="max-w-[120px] h-8" />
                  <Button onClick={extraerRango} disabled={rangeLoading} variant="outline" className="h-8" style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
                    {rangeLoading ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : null} Extraer
                  </Button>
                </div>
                {rangeProductos.length > 0 && (
                  <p className="text-[11px] text-green-700 mt-2">Se detectaron <b>{rangeProductos.length}</b> productos en ese rango. Al confirmar con "Crear materiales" se usarán estos.</p>
                )}
              </div>
            )}

            {/* Acciones */}
            <div className="space-y-2 pt-1">
              <Button onClick={() => confirmar("categorias")} className="w-full" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                <Boxes className="w-4 h-4 mr-2" /> Crear solo categorías (recomendado)
              </Button>
              <Button onClick={() => confirmar("materiales")} disabled={!tieneProductos || sobreTope} variant="outline" className="w-full" style={{ borderColor: tieneProductos && !sobreTope ? BID_NAVY : "#E5E7EB", color: tieneProductos && !sobreTope ? BID_NAVY : "#9CA3AF" }}>
                <Boxes className="w-4 h-4 mr-2" /> {sobreTope ? `Demasiados materiales (${productosParaCrear} > 200)` : `Crear materiales (${productosParaCrear})`}
              </Button>
              <Button onClick={() => confirmar("solo_pdf")} variant="outline" className="w-full" style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
                <FileText className="w-4 h-4 mr-2" /> Solo guardar el PDF como ficha técnica
              </Button>
              {sobreTope && <p className="text-[11px] text-amber-600 text-center">Hay {productosParaCrear} materiales: supera el tope de 200. Usa "solo categorías" o reduce el rango.</p>}
              <Button variant="ghost" onClick={close} className="w-full">Cancelar</Button>
            </div>
          </div>
        )}

        {/* SAVING */}
        {fase === "saving" && (
          <div className="py-10 text-center">
            <Loader2 className="w-10 h-10 mx-auto animate-spin" style={{ color: BID_NAVY }} />
            <p className="text-sm font-semibold mt-3" style={{ color: BID_NAVY }}>Guardando…</p>
          </div>
        )}

        {/* DONE */}
        {fase === "done" && result && (
          <div className="space-y-4 py-6 text-center">
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center" style={{ backgroundColor: "#DCFCE7" }}>
              <CheckCircle2 className="w-9 h-9" style={{ color: "#15803D" }} />
            </div>
            <h3 className="text-lg font-extrabold" style={{ color: BID_NAVY }}>Ficha técnica guardada</h3>
            <p className="text-sm text-gray-600">
              {result.modo === "materiales"
                ? `${result.materiales_creados} materiales nuevos · ${result.vinculos} vínculos proveedor↔material.`
                : result.modo === "categorias"
                  ? "Categorías guardadas como ficha. Sin materiales (no se inunda el sistema)."
                  : "PDF guardado para consulta."}
            </p>
            {(result.categorias_sugeridas || []).length > 0 && (
              <p className="text-xs text-amber-600">Categorías sugeridas (sin asignar): <b>{(result.categorias_sugeridas || []).join(", ")}</b>. Confírmalas editando el proveedor.</p>
            )}
            <p className="text-xs text-gray-400">El cotizador ya puede pedirle a este proveedor cotizaciones de los materiales/categorías que maneja.</p>
            <Button onClick={close} className="w-full max-w-xs mx-auto" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>Cerrar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
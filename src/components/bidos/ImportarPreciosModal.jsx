import React, { useState, useMemo, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Upload, Loader2, ArrowRight, CheckCircle2, AlertTriangle, FileUp, FileText, Image as ImageIcon } from "lucide-react";
import { detectarMapeo, aplicarMapeo, matchMaterial, precioVigenteFromList, esPrecioVencido } from "@/lib/precioProveedorUtils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;
const todayStr = () => new Date().toISOString().slice(0, 10);

const FIELDS = [
  { key: "codigo", label: "Código / SKU" },
  { key: "descripcion", label: "Descripción / Material" },
  { key: "unidad", label: "Unidad" },
  { key: "precio", label: "Precio (costo)" },
  { key: "marca", label: "Marca" },
  { key: "presentacion", label: "Presentación" },
];

export default function ImportarPreciosModal({ open, onOpenChange, presetSupplierId }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef(null);

  const [step, setStep] = useState("config"); // config | mapping | preview | visual | sin_precios | done
  const [mode, setMode] = useState("existing"); // existing | new
  const [supplierId, setSupplierId] = useState(presetSupplierId || "");
  const [newSupplierName, setNewSupplierName] = useState("");
  const [fecha, setFecha] = useState(todayStr());
  const [file, setFile] = useState(null);
  const [fileUrl, setFileUrl] = useState("");
  const [parsing, setParsing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [savingFicha, setSavingFicha] = useState(false);

  const [rawRows, setRawRows] = useState([]);
  const [columns, setColumns] = useState([]);
  const [mapping, setMapping] = useState({ codigo: "", descripcion: "", unidad: "", precio: "", marca: "", presentacion: "" });
  const [visualCategorias, setVisualCategorias] = useState([]);
  const [sugeridas, setSugeridas] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [result, setResult] = useState(null);

  const { data: suppliers = [] } = useQuery({
    queryKey: ["bidos-suppliers"],
    queryFn: () => base44.entities.Supplier.list("-created_date", 500),
  });
  const { data: materials = [] } = useQuery({
    queryKey: ["bidos-materials"],
    queryFn: () => base44.entities.MaterialItem.list("-created_date", 500),
  });
  const { data: precios = [] } = useQuery({
    queryKey: ["bidos-precios-proveedor"],
    queryFn: () => base44.entities.PrecioProveedor.list("-fecha_vigencia", 1000),
  });

  const reset = () => {
    setStep("config"); setMode("existing");
    setSupplierId(presetSupplierId || ""); setNewSupplierName(""); setFecha(todayStr());
    setFile(null); setFileUrl(""); setRawRows([]); setColumns([]); setResult(null);
    setVisualCategorias([]); setSugeridas([]); setMarcas([]);
    setMapping({ codigo: "", descripcion: "", unidad: "", precio: "", marca: "", presentacion: "" });
    if (fileRef.current) fileRef.current.value = "";
  };

  const close = () => { reset(); onOpenChange(false); };

  // Paso 1: subir archivo + parsear
  async function cargarYAnalizar() {
    const sid = mode === "existing" ? supplierId : "";
    if (mode === "existing" && !sid) { toast({ title: "Selecciona un proveedor", variant: "destructive" }); return; }
    if (mode === "new" && !newSupplierName.trim()) { toast({ title: "Escribe el nombre del proveedor", variant: "destructive" }); return; }
    if (!file) { toast({ title: "Selecciona un archivo", variant: "destructive" }); return; }
    if (!fecha) { toast({ title: "Selecciona la fecha de vigencia", variant: "destructive" }); return; }
    setParsing(true);
    try {
      let sidFinal = sid;
      if (mode === "new") {
        const s = await base44.entities.Supplier.create({ name: newSupplierName.trim(), active: true });
        sidFinal = s.id;
        setSupplierId(sidFinal);
        qc.invalidateQueries({ queryKey: ["bidos-suppliers"] });
      }
      const up = await base44.integrations.Core.UploadFile({ file });
      const furl = up?.file_url || up?.url || up;
      setFileUrl(furl);
      const r = await base44.functions.invoke("importarListaPrecios", { file_url: furl, supplier_id: sidFinal });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);

      const m = d.mode || "tabular";
      if (m === "tabular") {
        const rows = d.raw_rows || [];
        if (!rows.length) {
          toast({ title: "No se leyeron filas", description: "Revisa el formato del archivo", variant: "destructive" });
          setParsing(false); return;
        }
        setRawRows(rows);
        setColumns(d.columns || []);
        let mp = detectarMapeo(d.columns || []);
        const rec = d.remembered_mapping?.mapping;
        if (rec) {
          for (const f of Object.keys(mp)) {
            if (rec[f] && (d.columns || []).includes(rec[f])) mp[f] = rec[f];
          }
        }
        setMapping(mp);
        setStep("mapping");
      } else if (m === "visual_pdf") {
        setVisualCategorias(normalizeVisual(d.categorias || []));
        setSugeridas(Array.isArray(d.categorias_sugeridas) ? d.categorias_sugeridas : []);
        setMarcas(Array.isArray(d.marcas) ? d.marcas : []);
        setStep("visual");
      } else { // sin_precios
        setVisualCategorias(normalizeVisual(d.categorias || []));
        setSugeridas(Array.isArray(d.categorias_sugeridas) ? d.categorias_sugeridas : []);
        setMarcas(Array.isArray(d.marcas) ? d.marcas : []);
        setStep("sin_precios");
      }
    } catch (e) {
      toast({ title: "Error al analizar", description: e?.message || String(e), variant: "destructive" });
    } finally { setParsing(false); }
  }

  function normalizeVisual(cats) {
    return (cats || []).map(c => ({
      nombre: c.nombre || "Sin categoría",
      modelos: Array.isArray(c.modelos) ? c.modelos : [],
      presentaciones: (Array.isArray(c.presentaciones) ? c.presentaciones : []).map(p => ({
        tipo: p.tipo || "pieza",
        piezas_por_caja: Number(p.piezas_por_caja) || 1,
        precio: Number(p.precio) || 0,
      })),
      productos: (Array.isArray(c.productos) ? c.productos : []).map(p => ({
        nombre: String(p.nombre || "").trim(),
        codigo: String(p.codigo || "").trim(),
        medidas: String(p.medidas || "").trim(),
        unit: String(p.unit || "").trim(),
        presentacion: String(p.presentacion || "").trim(),
        marca: String(p.marca || "").trim(),
        especificacion: String(p.especificacion || "").trim(),
        confidence: ["alta", "media", "baja"].includes(p.confidence) ? p.confidence : "media",
      })),
      precio_manual: 0,
    }));
  }

  function updatePres(ci, pi, value) {
    setVisualCategorias(prev => prev.map((c, i) => i !== ci ? c : {
      ...c, presentaciones: (c.presentaciones || []).map((p, j) => j !== pi ? p : { ...p, precio: value }),
    }));
  }
  function updatePrecioManual(ci, value) {
    setVisualCategorias(prev => prev.map((c, i) => i !== ci ? c : { ...c, precio_manual: value }));
  }

  // Vista previa tabular: aplicar mapeo + match contra catálogo y precios vigentes
  const preview = useMemo(() => {
    if (step !== "preview" && step !== "mapping") return [];
    const applied = aplicarMapeo(rawRows, mapping);
    return applied.map((row, i) => {
      const mat = matchMaterial(row, materials);
      const isNew = !mat;
      const vigente = precioVigenteFromList(precios, row.descripcion, supplierId);
      const oldPrice = vigente?.price || mat?.cost_unit || 0;
      const ilegible = !row.descripcion || !row.price || row.price <= 0;
      const diff = oldPrice > 0 ? Math.round(((row.price - oldPrice) / oldPrice) * 100) : null;
      return { ...row, idx: i, material_id: mat?.id || "", isNew, oldPrice, diff, ilegible, vencido: vigente ? esPrecioVencido(vigente) : false };
    });
  }, [rawRows, mapping, materials, precios, supplierId, step]);

  const nuevosCount = preview.filter(p => p.isNew && !p.ilegible).length;
  const counts = useMemo(() => ({
    existentes: preview.filter(p => !p.isNew && !p.ilegible).length,
    ilegibles: preview.filter(p => p.ilegible).length,
  }), [preview]);
  // Tabular sin precios: ninguna fila trae precio válido
  const tabularSinPrecios = step === "preview" && preview.length > 0 && preview.every(p => !p.price || p.price <= 0);

  // Confirmar tabular
  async function confirmar() {
    setConfirming(true);
    try {
      const sup = suppliers.find(s => s.id === supplierId);
      const rowsToSave = preview.filter(p => !p.ilegible).map(p => ({
        sku: p.sku, descripcion: p.descripcion, unit: p.unit, price: p.price,
        marca: p.marca, presentacion: p.presentacion, material_id: p.material_id,
      }));
      const r = await base44.functions.invoke("confirmarImportacionPrecios", {
        rows: rowsToSave, supplier_id: supplierId, supplier_name: sup?.name || newSupplierName,
        fecha_vigencia: fecha, mapping, file_name: file?.name || "",
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setResult(d);
      setStep("done");
      qc.invalidateQueries({ queryKey: ["bidos-materials"] });
      qc.invalidateQueries({ queryKey: ["bidos-precios-proveedor"] });
      toast({ title: "Lista importada", description: `${d.saved} precios guardados · ${d.created_new_materials} materiales nuevos.` });
    } catch (e) {
      toast({ title: "Error al importar", description: e?.message || String(e), variant: "destructive" });
    } finally { setConfirming(false); }
  }

  // Confirmar catálogo visual: cada modelo -> una fila con precio por pieza (de la categoría)
  async function confirmarVisual() {
    setConfirming(true);
    try {
      const sup = suppliers.find(s => s.id === supplierId);
      const rows = [];
      for (const cat of visualCategorias) {
        const perPieza = [];
        for (const p of (cat.presentaciones || [])) {
          if (p.precio > 0) perPieza.push(p.precio / (p.piezas_por_caja || 1));
        }
        if (cat.precio_manual > 0) perPieza.push(cat.precio_manual);
        const effPrice = perPieza.length ? Math.min(...perPieza) : 0;
        if (!effPrice) continue;
        const presLabel = (cat.presentaciones || []).map(p => p.tipo).filter(Boolean).join(", ") || "pieza";
        const modelos = (cat.modelos && cat.modelos.length) ? cat.modelos : [{}];
        for (const m of modelos) {
          const name = (m.codigo || `${cat.nombre} ${m.medidas || ""}`.trim() || cat.nombre).trim();
          if (!name) continue;
          rows.push({
            sku: m.codigo || "",
            descripcion: name,
            unit: "pieza",
            price: Math.round(effPrice * 100) / 100,
            marca: cat.nombre,
            presentacion: presLabel,
          });
        }
      }
      if (!rows.length) {
        toast({ title: "Sin precios", description: "Captura al menos un precio por categoría.", variant: "destructive" });
        setConfirming(false); return;
      }
      const r = await base44.functions.invoke("confirmarImportacionPrecios", {
        rows, supplier_id: supplierId, supplier_name: sup?.name || newSupplierName,
        fecha_vigencia: fecha, mapping: null, file_name: file?.name || "",
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      setResult(d);
      setStep("done");
      qc.invalidateQueries({ queryKey: ["bidos-materials"] });
      qc.invalidateQueries({ queryKey: ["bidos-precios-proveedor"] });
      toast({ title: "Catálogo importado", description: `${d.saved} precios guardados · ${d.created_new_materials} materiales nuevos.` });
    } catch (e) {
      toast({ title: "Error al importar", description: e?.message || String(e), variant: "destructive" });
    } finally { setConfirming(false); }
  }

  // Confirmar ficha técnica: guarda ficha + materiales (sin precio) + vínculos proveedor↔material.
  // productosOverride: si viene (path tabular sin precios), usa esa lista; si no, arma desde visualCategorias.
  async function confirmarFicha(productosOverride) {
    setSavingFicha(true);
    try {
      const sup = suppliers.find(s => s.id === supplierId);
      let productos;
      if (Array.isArray(productosOverride)) {
        productos = productosOverride;
      } else {
        productos = [];
        for (const c of visualCategorias) {
          const prods = (c.productos && c.productos.length) ? c.productos
            : (c.modelos || []).map(m => ({ nombre: m.codigo || m.medidas || c.nombre, codigo: m.codigo || "", medidas: m.medidas || "" }));
          for (const p of prods) {
            if (!p.nombre) continue;
            productos.push({
              name: p.nombre, codigo: p.codigo || "", medidas: p.medidas || "",
              unit: p.unit || "pieza", presentacion: p.presentacion || "", marca: p.marca || "",
              especificacion: p.especificacion || "", confidence: p.confidence || "media",
              categoria_sugerida: c.nombre,
            });
          }
        }
      }
      if (!productos.length) {
        toast({ title: "Sin productos detectados", description: "No se extrajeron productos del catálogo.", variant: "destructive" });
        setSavingFicha(false); return;
      }
      const cats = visualCategorias.map(c => ({ nombre: c.nombre, modelos: (c.modelos || []).map(m => ({ codigo: m.codigo || "", medidas: m.medidas || "" })) }));
      const r = await base44.functions.invoke("confirmarFichaTecnica", {
        supplier_id: supplierId, supplier_name: sup?.name || newSupplierName,
        file_url: fileUrl, file_name: file?.name || "",
        productos, categorias: cats, categorias_sugeridas: sugeridas, specs_text: "",
      });
      const d = r?.data ?? r;
      if (!d?.ok) {
        toast({ title: "No se pudo guardar la ficha", description: d?.message || "Error desconocido", variant: "destructive" });
        setSavingFicha(false); return;
      }
      setResult({ ...d, ficha: true });
      qc.invalidateQueries({ queryKey: ["bidos-fichas-tecnicas"] });
      qc.invalidateQueries({ queryKey: ["bidos-materials"] });
      qc.invalidateQueries({ queryKey: ["bidos-proveedor-material"] });
      setStep("done");
      toast({ title: "Ficha técnica guardada", description: `${d.materiales_creados} materiales nuevos · ${d.vinculos} vínculos proveedor↔material.` });
    } catch (e) {
      toast({ title: "Error al guardar ficha", description: e?.message || String(e), variant: "destructive" });
    } finally { setSavingFicha(false); }
  }

  const sampleRows = useMemo(() => aplicarMapeo(rawRows, mapping).slice(0, 3), [rawRows, mapping]);
  const visualModelosTotal = visualCategorias.reduce((a, c) => a + (c.modelos?.length || 0), 0);
  const visualConPrecio = visualCategorias.filter(c => {
    const perPieza = [];
    for (const p of (c.presentaciones || [])) if (p.precio > 0) perPieza.push(p.precio / (p.piezas_por_caja || 1));
    if (c.precio_manual > 0) perPieza.push(c.precio_manual);
    return perPieza.length > 0;
  }).length;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); else onOpenChange(o); }}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <FileUp className="w-5 h-5" /> Importar lista de precios
          </DialogTitle>
        </DialogHeader>

        {/* STEP: CONFIG */}
        {step === "config" && (
          <div className="space-y-4 py-1">
            <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: "#FFF8E6", color: "#946800", border: "1px solid #FFCC16" }}>
              <AlertTriangle className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
              Los precios que cargues son <b>costo</b> (no precio de venta). Solo los ve admin/arquitecto; el bider no los ve. No se sobrescribe el historial.
            </div>
            <div className="rounded-lg p-3 text-xs text-gray-600" style={{ backgroundColor: "#F1F5F9" }}>
              <p className="font-semibold mb-1" style={{ color: BID_NAVY }}>Tipos de archivo que detectamos automáticamente:</p>
              <ul className="space-y-0.5">
                <li>• <b>CSV / Excel</b>: lista tabular con columnas (mapeo manual).</li>
                <li>• <b>PDF visual</b>: catálogo con fotos y precios sueltos (lectura por IA, precio por categoría y presentación).</li>
                <li>• <b>PDF sin precios</b>: se guarda como ficha técnica para consulta de medidas.</li>
              </ul>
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
              ) : (
                <Input value={newSupplierName} onChange={e => setNewSupplierName(e.target.value)} placeholder="Nombre del proveedor" />
              )}
            </div>

            <div>
              <Label className="text-xs font-semibold text-gray-600 mb-1 block">Fecha de vigencia de estos precios</Label>
              <Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="max-w-[200px]" />
            </div>

            <div>
              <Label className="text-xs font-semibold text-gray-600 mb-1 block">Archivo (CSV, Excel o PDF)</Label>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls,.pdf" onChange={e => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-gray-500 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:cursor-pointer file:bg-[#013144] file:text-white" />
              {file && <p className="text-xs text-gray-500 mt-1">{file.name} · {(file.size / 1024).toFixed(0)} KB</p>}
            </div>

            <Button onClick={cargarYAnalizar} disabled={parsing} className="w-full" style={{ backgroundColor: BID_NAVY, color: BID_GOLD, minHeight: 48 }}>
              {parsing ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <Upload className="w-5 h-5 mr-2" />}
              {parsing ? "Analizando..." : "Cargar y analizar"}
            </Button>
          </div>
        )}

        {/* STEP: MAPPING (tabular) */}
        {step === "mapping" && (
          <div className="space-y-4 py-1">
            <p className="text-sm text-gray-600">Detectamos <b>{columns.length}</b> columnas. Asigna cada campo a la columna correcta del archivo (puedes corregir lo que detectamos automáticamente):</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FIELDS.map(f => (
                <div key={f.key}>
                  <Label className="text-xs font-semibold text-gray-600 mb-1 block">{f.label}</Label>
                  <select value={mapping[f.key]} onChange={e => setMapping(m => ({ ...m, [f.key]: e.target.value }))}
                    className="w-full h-9 rounded-md border border-gray-200 px-2 text-sm bg-white">
                    <option value="">— Sin asignar —</option>
                    {columns.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              ))}
            </div>

            {sampleRows.length > 0 && (
              <div className="rounded-xl border overflow-x-auto" style={{ borderColor: "#E5E7EB" }}>
                <div className="px-3 py-2 text-xs font-bold" style={{ color: BID_NAVY, backgroundColor: "#F8FAFC" }}>Vista previa (primeras 3 filas)</div>
                <table className="w-full text-xs">
                  <thead className="bg-gray-50 text-gray-500">
                    <tr>
                      <th className="text-left px-3 py-1.5 font-medium">Código</th>
                      <th className="text-left px-3 py-1.5 font-medium">Descripción</th>
                      <th className="text-left px-3 py-1.5 font-medium">Unidad</th>
                      <th className="text-right px-3 py-1.5 font-medium">Precio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sampleRows.map((r, i) => (
                      <tr key={i} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                        <td className="px-3 py-1.5 text-gray-600">{r.sku || "—"}</td>
                        <td className="px-3 py-1.5 font-medium">{r.descripcion || <span className="text-red-400">vacío</span>}</td>
                        <td className="px-3 py-1.5 text-gray-600">{r.unit || "—"}</td>
                        <td className="px-3 py-1.5 text-right font-bold">{r.price > 0 ? money(r.price) : <span className="text-red-400">?</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("config")} className="flex-1">Volver</Button>
              <Button onClick={() => setStep("preview")} disabled={!mapping.descripcion} className="flex-1" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                Ver vista previa <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
            {!mapping.descripcion && <p className="text-xs text-amber-600 text-center">Asigna al menos <b>descripción</b> para continuar.</p>}
          </div>
        )}

        {/* STEP: PREVIEW (tabular) */}
        {step === "preview" && (
          <div className="space-y-4 py-1">
            {tabularSinPrecios ? (
              <div className="space-y-3">
                <div className="rounded-xl p-4 text-center" style={{ backgroundColor: "#FFF8E6", border: "1px solid #FFCC16" }}>
                  <AlertTriangle className="w-8 h-8 mx-auto mb-2" style={{ color: "#946800" }} />
                  <p className="text-sm font-bold" style={{ color: "#946800" }}>Este archivo no contiene precios</p>
                  <p className="text-xs text-gray-600 mt-1">Parece un catálogo de producto. Se guardarán los materiales que maneja (sin precio) + el archivo.</p>
                </div>
                <Button onClick={() => confirmarFicha(preview.filter(p => p.descripcion).map(p => ({ name: p.descripcion, codigo: p.sku, unit: p.unit || "pieza", marca: p.marca, presentacion: p.presentacion, confidence: "alta", categoria_sugerida: "" })))} disabled={savingFicha} className="w-full" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                  {savingFicha ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <FileText className="w-5 h-5 mr-2" />}
                  {savingFicha ? "Guardando..." : "Guardar como ficha técnica (materiales sin precio)"}
                </Button>
                <Button variant="outline" onClick={() => setStep("mapping")} className="w-full">Volver al mapeo</Button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#DCFCE7" }}>
                    <p className="text-2xl font-extrabold" style={{ color: "#15803D" }}>{nuevosCount}</p>
                    <p className="text-[11px] text-gray-600 font-medium">Materiales nuevos</p>
                  </div>
                  <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#E0E7FF" }}>
                    <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{counts.existentes}</p>
                    <p className="text-[11px] text-gray-600 font-medium">Ya existen</p>
                  </div>
                  <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#FEE2E2" }}>
                    <p className="text-2xl font-extrabold" style={{ color: "#B91C1C" }}>{counts.ilegibles}</p>
                    <p className="text-[11px] text-gray-600 font-medium">Ilegibles</p>
                  </div>
                </div>

                <div className="rounded-xl border overflow-x-auto max-h-[44vh] overflow-y-auto" style={{ borderColor: "#E5E7EB" }}>
                  <table className="w-full text-xs min-w-[760px]">
                    <thead className="bg-gray-50 text-gray-500 sticky top-0">
                      <tr>
                        <th className="text-left px-3 py-2 font-medium">Descripción</th>
                        <th className="text-left px-3 py-2 font-medium">SKU</th>
                        <th className="text-right px-3 py-2 font-medium">Precio anterior</th>
                        <th className="text-right px-3 py-2 font-medium">Precio nuevo</th>
                        <th className="text-right px-3 py-2 font-medium">Diferencia</th>
                        <th className="text-left px-3 py-2 font-medium">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((p) => (
                        <tr key={p.idx} className="border-t" style={{ borderColor: "#F1F5F9", backgroundColor: p.ilegible ? "#FEF2F2" : "white" }}>
                          <td className="px-3 py-2 font-medium text-gray-800">{p.descripcion || <span className="text-red-400">— sin descripción —</span>}</td>
                          <td className="px-3 py-2 text-gray-500">{p.sku || "—"}</td>
                          <td className="px-3 py-2 text-right text-gray-500">{p.oldPrice > 0 ? money(p.oldPrice) : "—"}</td>
                          <td className="px-3 py-2 text-right font-bold" style={{ color: BID_NAVY }}>{p.price > 0 ? money(p.price) : <span className="text-red-400">?</span>}</td>
                          <td className="px-3 py-2 text-right">
                            {p.ilegible ? <span className="text-red-500 font-bold">ilegible</span>
                              : p.diff == null ? <span className="text-gray-400">nuevo</span>
                              : <span className={`font-bold ${p.diff > 15 ? "text-red-600" : p.diff < -5 ? "text-green-600" : "text-gray-500"}`}>{p.diff > 0 ? "+" : ""}{p.diff}%</span>}
                          </td>
                          <td className="px-3 py-2">
                            {p.ilegible ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }}>Corregir</span>
                              : p.isNew ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Nuevo</span>
                              : <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>Existente</span>}
                            {p.vencido && !p.ilegible && <span className="ml-1 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }} title="Precio anterior con >90 días">Vencido</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {counts.ilegibles > 0 && (
                  <p className="text-xs text-amber-600 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> {counts.ilegibles} fila(s) ilegibles (sin descripción o sin precio válido) se omitirán al importar.</p>
                )}

                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setStep("mapping")} className="flex-1">Volver al mapeo</Button>
                  <Button onClick={confirmar} disabled={confirming || preview.every(p => p.ilegible)} className="flex-1" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                    {confirming ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                    {confirming ? "Guardando..." : `Confirmar importación (${preview.filter(p => !p.ilegible).length})`}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {/* STEP: VISUAL (PDF visual con precios por categoría) */}
        {step === "visual" && (
          <div className="space-y-4 py-1">
            <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY, border: "1px solid #C7D2FE" }}>
              <ImageIcon className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
              Detectamos un <b>catálogo visual en PDF</b>. Los precios están por <b>categoría y presentación</b> y se aplican a todos los modelos de cada categoría. Revisa y ajusta los precios antes de confirmar. El costo se normaliza a <b>precio por pieza</b> (el más bajo entre presentaciones).
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#F1F5F9" }}>
                <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{visualCategorias.length}</p>
                <p className="text-[11px] text-gray-600 font-medium">Categorías</p>
              </div>
              <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: "#F1F5F9" }}>
                <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{visualModelosTotal}</p>
                <p className="text-[11px] text-gray-600 font-medium">Modelos</p>
              </div>
              <div className="rounded-lg p-2.5 text-center" style={{ backgroundColor: visualConPrecio ? "#DCFCE7" : "#FEE2E2" }}>
                <p className="text-2xl font-extrabold" style={{ color: visualConPrecio ? "#15803D" : "#B91C1C" }}>{visualConPrecio}</p>
                <p className="text-[11px] text-gray-600 font-medium">Con precio</p>
              </div>
            </div>

            <div className="max-h-[44vh] overflow-y-auto space-y-3 pr-1">
              {visualCategorias.map((cat, ci) => (
                <div key={ci} className="rounded-xl border p-3" style={{ borderColor: "#E5E7EB" }}>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-bold text-sm" style={{ color: BID_NAVY }}>{cat.nombre}</h4>
                    <span className="text-xs text-gray-500">{cat.modelos?.length || 0} modelos</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {(cat.modelos || []).map((m, mi) => (
                      <span key={mi} className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                        {m.codigo || m.medidas || "—"}{m.medidas && m.codigo ? ` · ${m.medidas}` : ""}
                      </span>
                    ))}
                    {!cat.modelos?.length && <span className="text-[11px] text-gray-400">Sin modelos detectados (se creará un material por categoría)</span>}
                  </div>
                  <div className="space-y-2">
                    {(cat.presentaciones || []).map((pres, pi) => (
                      <div key={pi} className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-600 w-40">
                          {pres.tipo || "pieza"}{pres.piezas_por_caja > 1 ? ` (${pres.piezas_por_caja} pza)` : ""}
                        </span>
                        <Input type="number" value={pres.precio || ""} onChange={e => updatePres(ci, pi, Number(e.target.value) || 0)}
                          placeholder="$ costo" className="max-w-[130px] h-8" />
                        <span className="text-xs text-gray-400">
                          {pres.precio > 0 && pres.piezas_por_caja > 1 ? `= ${money(pres.precio / pres.piezas_por_caja)}/pza` : ""}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 pt-1 border-t" style={{ borderColor: "#F1F5F9" }}>
                      <span className="text-xs font-medium text-gray-500 w-40">Precio por pieza (manual)</span>
                      <Input type="number" value={cat.precio_manual || ""} onChange={e => updatePrecioManual(ci, Number(e.target.value) || 0)}
                        placeholder="$ (si no hay presentaciones)" className="max-w-[130px] h-8" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { reset(); }} className="flex-1">Cancelar</Button>
              <Button onClick={confirmarVisual} disabled={confirming || visualConPrecio === 0} className="flex-1" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                {confirming ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                {confirming ? "Guardando..." : `Confirmar importación (${visualConPrecio} categorías con precio)`}
              </Button>
            </div>
            {visualConPrecio === 0 && <p className="text-xs text-amber-600 text-center">Captura al menos un precio en una categoría para continuar.</p>}
          </div>
        )}

        {/* STEP: SIN PRECIOS (catálogo sin costos -> ficha técnica + materiales + vínculos) */}
        {step === "sin_precios" && (
          <div className="space-y-4 py-2">
            <div className="rounded-xl p-4 text-center" style={{ backgroundColor: "#FFF8E6", border: "1px solid #FFCC16" }}>
              <AlertTriangle className="w-8 h-8 mx-auto mb-2" style={{ color: "#946800" }} />
              <p className="text-sm font-bold" style={{ color: "#946800" }}>Este catálogo no contiene precios</p>
              <p className="text-xs text-gray-600 mt-1">Se guardarán los materiales que el proveedor maneja (sin costo) + el PDF para consulta. El cotizador ya podrá pedirle cotizaciones de esos materiales.</p>
            </div>

            {sugeridas.length > 0 && (
              <div className="rounded-xl border p-3" style={{ borderColor: "#FFCC16", backgroundColor: "#FFFBE6" }}>
                <p className="text-xs font-bold mb-1" style={{ color: "#946800" }}>Categorías sugeridas para este proveedor (NO asignadas — revísalas y confírmalas editando el proveedor):</p>
                <div className="flex flex-wrap gap-1">
                  {sugeridas.map((c, i) => (
                    <span key={i} className="text-[11px] px-2 py-0.5 rounded-full font-semibold" style={{ backgroundColor: "#FDE68A", color: "#92400E" }}>{c}</span>
                  ))}
                </div>
              </div>
            )}

            {marcas.length > 0 && (
              <p className="text-xs text-gray-600">Marcas/familias detectadas: <b>{marcas.join(", ")}</b></p>
            )}

            <div className="rounded-xl border overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
              <div className="px-3 py-2 text-xs font-bold flex items-center justify-between" style={{ color: BID_NAVY, backgroundColor: "#F8FAFC" }}>
                <span>Productos detectados ({visualCategorias.reduce((a, c) => a + (c.productos?.length || 0), 0) || visualModelosTotal})</span>
                <span className="text-[10px] font-normal text-gray-500"><span style={{ color: "#B91C1C" }}>baja</span> = revisar antes de guardar</span>
              </div>
              <div className="max-h-[40vh] overflow-y-auto">
                {visualCategorias.map((cat, ci) => {
                  const prods = (cat.productos && cat.productos.length) ? cat.productos
                    : (cat.modelos || []).map(m => ({ nombre: m.codigo || m.medidas || cat.nombre, codigo: m.codigo || "", medidas: m.medidas || "", confidence: "media" }));
                  if (!prods.length) return null;
                  return (
                    <div key={ci} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                      <p className="px-3 py-1.5 text-xs font-bold bg-gray-50" style={{ color: BID_NAVY }}>{cat.nombre} <span className="font-normal text-gray-500">· {prods.length}</span></p>
                      {prods.map((p, pi) => (
                        <div key={pi} className="px-3 py-1.5 flex items-center gap-2 text-xs border-t" style={{ borderColor: "#F8FAFC" }}>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: p.confidence === "baja" ? "#FEE2E2" : p.confidence === "media" ? "#FEF3C7" : "#DCFCE7", color: p.confidence === "baja" ? "#B91C1C" : p.confidence === "media" ? "#92400E" : "#15803D" }}>{p.confidence || "media"}</span>
                          <span className="font-medium text-gray-800 flex-1 truncate">{p.nombre || "—"}</span>
                          {p.medidas && <span className="text-gray-500 truncate">{p.medidas}</span>}
                          {p.unit && <span className="text-gray-400">· {p.unit}</span>}
                          {p.marca && <span className="text-gray-400">· {p.marca}</span>}
                        </div>
                      ))}
                    </div>
                  );
                })}
                {visualCategorias.every(c => !((c.productos && c.productos.length) || (c.modelos && c.modelos.length))) && (
                  <p className="px-3 py-6 text-center text-xs text-gray-400">No se detectaron productos. Puedes guardar la ficha igual (solo PDF) o reintentar con otro archivo.</p>
                )}
              </div>
            </div>

            <div className="rounded-lg p-3 text-xs text-gray-600" style={{ backgroundColor: "#F1F5F9" }}>
              <FileText className="w-3.5 h-3.5 inline -mt-0.5 mr-1" style={{ color: BID_NAVY }} />
              Al confirmar: se guarda el PDF como ficha, se crean los materiales <b>sin precio</b> (costo desconocido) y se vinculan a este proveedor. El cotizador ya podrá enviarle solicitudes de estos materiales.
            </div>

            <Button onClick={() => confirmarFicha()} disabled={savingFicha} className="w-full" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
              {savingFicha ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : <FileText className="w-5 h-5 mr-2" />}
              {savingFicha ? "Guardando..." : "Confirmar y guardar ficha técnica"}
            </Button>
            <Button variant="outline" onClick={close} className="w-full">Cerrar</Button>
          </div>
        )}

        {/* STEP: DONE */}
        {step === "done" && result && (
          <div className="space-y-4 py-6 text-center">
            <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center" style={{ backgroundColor: "#DCFCE7" }}>
              <CheckCircle2 className="w-9 h-9" style={{ color: "#15803D" }} />
            </div>
            <h3 className="text-lg font-extrabold" style={{ color: BID_NAVY }}>{result.ficha ? "Ficha técnica guardada" : "Lista importada"}</h3>
            {result.ficha ? (
              <div className="grid grid-cols-3 gap-2 max-w-md mx-auto">
                <div><p className="text-xl font-extrabold" style={{ color: BID_NAVY }}>{result.materiales_creados}</p><p className="text-xs text-gray-500">Materiales nuevos</p></div>
                <div><p className="text-xl font-extrabold" style={{ color: "#15803D" }}>{result.vinculos}</p><p className="text-xs text-gray-500">Vínculos proveedor</p></div>
                <div><p className="text-xl font-extrabold" style={{ color: "#946800" }}>{(result.categorias_sugeridas || []).length}</p><p className="text-xs text-gray-500">Categorías sugeridas</p></div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 max-w-md mx-auto">
                <div><p className="text-xl font-extrabold" style={{ color: BID_NAVY }}>{result.saved}</p><p className="text-xs text-gray-500">Precios guardados</p></div>
                <div><p className="text-xl font-extrabold" style={{ color: "#15803D" }}>{result.created_new_materials}</p><p className="text-xs text-gray-500">Materiales nuevos</p></div>
                <div><p className="text-xl font-extrabold" style={{ color: "#B91C1C" }}>{result.skipped}</p><p className="text-xs text-gray-500">Omitidos</p></div>
              </div>
            )}
            {result.ficha && (result.categorias_sugeridas || []).length > 0 && (
              <p className="text-xs text-amber-600">Categorías sugeridas (sin asignar): <b>{(result.categorias_sugeridas || []).join(", ")}</b>. Confírmalas editando el proveedor.</p>
            )}
            <p className="text-xs text-gray-400">{result.ficha ? "Los materiales quedaron sin costo conocido. El cotizador ya puede pedirle a este proveedor esos materiales." : "El historial de precios anteriores se conservó. El mapeo se recordó para este proveedor."}</p>
            <Button onClick={close} className="w-full max-w-xs mx-auto" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>Cerrar</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
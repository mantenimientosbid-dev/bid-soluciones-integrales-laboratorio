import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, Mail, MessageCircle, Loader2, X, ImagePlus, FileText, CheckCircle2, Eye, ArrowLeft, Mic, Sparkles, Package, Copy, Undo2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import CotizacionPreview from "./CotizacionPreview";
import CotizacionVozModal from "../cotizacion/CotizacionVozModal";



const SERVICE_TYPES = [
  { value: "plomeria",              label: "Plomeria" },
  { value: "electricidad",          label: "Electricidad" },
  { value: "pintura",               label: "Pintura" },
  { value: "impermeabilizacion",    label: "Impermeabilizacion" },
  { value: "carpinteria",           label: "Carpinteria" },
  { value: "cerrajeria",            label: "Cerrajeria" },
  { value: "mantenimiento_general", label: "Mantenimiento General" },
  { value: "otro",                  label: "Otro" },
];

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

// Dominio CANÓNICO de producción para los links que recibe el cliente.
// Nunca usar window.location.origin (en el preview admin sería base44.app).
const PROD_BASE = "https://solucionesintegralesbid.com.mx";


// Convierte un File a base64 con Promise + async/await obligatorio
async function convertirImagenABase64(file) {
  return new Promise((resolve) => {
    if (!file) { resolve(null); return; }
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

async function comprimirImagen(file, maxWidthPx = 1200, quality = 0.75) {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxWidthPx / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url);
        resolve(new File([blob], file.name, { type: "image/jpeg" }));
      }, "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}


export default function CotizacionModal({ open, lead, onClose, onMoved, draft }) {
  const [form, setForm] = React.useState(null);
  const [photos, setPhotos] = useState([]);
  const [archivosSubidos, setArchivosSubidos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [includeIva, setIncludeIva] = useState(false);
  const [formatType, setFormatType] = useState("cotizacion");
  const [result, setResult] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [vozOpen, setVozOpen] = useState(false);


  const { data: paquetes = [] } = useQuery({
    queryKey: ["paquetes-cotizar"],
    queryFn: () => base44.entities.Paquete.filter({ active: true }, "order_index", 50),
    enabled: open,
  });

  const aplicarPaquete = (pkg) => {
    const itemsText = (pkg.items || []).map(it =>
      `• ${it.service_name}${it.quantity > 1 ? ` x${it.quantity}` : ""}${it.included_note ? ` (${it.included_note})` : ""}`
    ).join("\n");
    const desc = `PAQUETE: ${pkg.name}\n${pkg.description || ""}\n\nIncluye:\n${itemsText}\n\nValor por separado: $${pkg.valor_separado?.toLocaleString()} · Ahorras: $${pkg.ahorro?.toLocaleString()} · Precio paquete: $${pkg.precio_paquete?.toLocaleString()} MXN`;
    setForm(p => ({ ...p, description: desc, subtotal: String(pkg.precio_paquete) }));
  };

  useEffect(() => {
    // CONTINUAR BORRADOR: carga el formulario y el resultado guardado tal como
    // quedaron, listo para seguir editando / enviar. No regenera automáticamente.
    if (draft) {
      setForm({
        client_name: draft.client_name || lead?.client_name || "",
        client_email: draft.client_email || lead?.client_email || "",
        client_phone: draft.client_phone || lead?.client_phone || "",
        quote_date: draft.quote_date || todayString(),
        service_type: draft.service_type || lead?.service_type || "",
        description: draft.description || "",
        subtotal: String(draft.subtotal ?? lead?.estimated_amount ?? ""),
        extra_notes: draft.extra_notes || "",
      });
      setIncludeIva(!!draft.include_iva);
      setFormatType(draft.format_type || "cotizacion");
      setPhotos((draft.photos || []).map((url) => ({ url, base64: null })));
      setArchivosSubidos([]);
      setResult({ folio: draft.folio, token: draft.token, html: draft.html, file_name: draft.file_name, cotizacion_id: draft.id });
      return;
    }
    if (lead) {
      setForm({
        client_name: lead.client_name || "",
        client_email: lead.client_email || "",
        client_phone: lead.client_phone || "",
        quote_date: todayString(),
        service_type: lead.service_type || "",
        description: "",
        subtotal: lead.estimated_amount || "",
        extra_notes: "",
      });
      setPhotos([]);
      setArchivosSubidos([]);
      setResult(null);
    }
  }, [lead, draft]);

  const handleClose = () => {
    setForm(null);
    setPhotos([]);
    setArchivosSubidos([]);
    setResult(null);
    onClose();
  };

  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const fv = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files).slice(0, 4 - photos.length);
    if (!files.length) return;
    setUploading(true);
    const newPhotos = [];
    const newArchivos = [];
    for (const file of files) {
      const compressed = await comprimirImagen(file);
      const base64 = await convertirImagenABase64(compressed);
      const { file_url } = await base44.integrations.Core.UploadFile({ file: compressed });
      newPhotos.push({ url: file_url, base64 });
      newArchivos.push(compressed);
    }
    setPhotos(prev => [...prev, ...newPhotos].slice(0, 4));
    setArchivosSubidos(prev => [...prev, ...newArchivos].slice(0, 4));
    setUploading(false);
  };

  const removePhoto = (idx) => {
    setPhotos(prev => prev.filter((_, i) => i !== idx));
    setArchivosSubidos(prev => prev.filter((_, i) => i !== idx));
  };

  // Helper to get display url from photo entry
  const photoUrl = (p) => typeof p === "string" ? p : p?.url || "";
  const photoBase64 = (p) => typeof p === "string" ? null : p?.base64 || null;

  const handleGenerate = async () => {
    setGenerating(true);
    setResult(null);
    try {
      const response = await base44.functions.invoke("generateCotizacion", {
        lead_id: lead.id,
        folio: lead.folio,
        format_type: formatType,
        client_name: form.client_name,
        client_email: form.client_email,
        client_phone: form.client_phone,
        quote_date: form.quote_date,
        service_type: form.service_type,
        description: form.description,
        photos: photos.map(photoUrl),
        photos_base64: photos.map(photoBase64).filter(Boolean),
        subtotal: Number(form.subtotal) || 0,
        include_iva: includeIva,
        extra_notes: form.extra_notes,
        cotizacion_id: draft?.id || null,
      });
      setResult(response.data);
      onMoved(lead.id);
    } catch (err) {
      alert("Error al generar la cotización: " + (err?.message || err));
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!result?.html) {
      alert("No se pudo generar el PDF: la cotización no tiene contenido (vuelve a generar la cotización).");
      return;
    }
    const fname = (result.file_name || `cotizacion-${result.folio || "bid"}`).replace(/\.pdf$/i, "");
    const htmlContent = result.html +
      `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print();}catch(e){alert('Usa el menú Imprimir → Guardar como PDF');}},300);};<\/script>`;
    let w = null;
    try { w = window.open("", "_blank"); } catch (_) { w = null; }
    if (!w) {
      try {
        const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = fname + ".html";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        alert("Tu navegador bloqueó la ventana emergente. Se descargó un archivo HTML: ábrelo en el navegador y usa 'Imprimir → Guardar como PDF'.");
      } catch (err) {
        alert("No se pudo abrir el PDF: " + (err?.message || err));
      }
      return;
    }
    try {
      w.document.open();
      w.document.write(htmlContent);
      w.document.close();
    } catch (err) {
      w.close();
      alert("No se pudo abrir el PDF: " + (err?.message || err));
    }
  };

  const handleEmail = async () => {
    if (!result?.cotizacion_id) {
      alert("Genera la cotización primero antes de enviar.");
      return;
    }
    if (!form.client_email) {
      alert("Agrega el email del cliente para enviar.");
      return;
    }
    setSendingEmail(true);
    try {
      const res = await base44.functions.invoke("enviarCotizacionEmail", {
        cotizacion_id: result.cotizacion_id,
        app_base_url: PROD_BASE,
      });
      if (res?.data?.error) {
        alert("No se pudo enviar: " + res.data.error);
      } else {
        alert(`Correo enviado a ${form.client_email} desde tu Gmail. La cotización quedó vigente.`);
        onMoved?.(lead?.id);
      }
    } catch (e) {
      alert("No se pudo enviar el email: " + (e?.response?.data?.error || e?.message || e));
    } finally {
      setSendingEmail(false);
    }
  };

  // Compartir por WhatsApp = ENVIAR. Abre WhatsApp síncrono (primera línea del
  // tap, preserva user activation en móvil) e INMEDIATAMENTE marca la cotización
  // como activa y avanza el lead. Sin diálogos. No confiamos en window.open.
  const handleWhatsApp = () => {
    if (!result) return;
    const phone = (form.client_phone || "").replace(/\D/g, "");
    const link = result.token
      ? `${PROD_BASE}/cotizacion?token=${result.token}`
      : `${PROD_BASE}/cotizacion`;
    const svc = SERVICE_TYPES.find(s => s.value === form.service_type)?.label || "el servicio";
    const msg = `Hola ${form.client_name} 👋, gracias por tu interés en BID Soluciones Integrales. Aquí está tu cotización ${result.folio} para ${svc}: ${link}. Vigencia: 7 días. Cualquier duda, con gusto te apoyamos. — Equipo BID`;
    const waUrl = `https://wa.me/52${phone}?text=${encodeURIComponent(msg)}`;
    try { window.open(waUrl, "_blank"); } catch (_) {}
    if (result.cotizacion_id) {
      base44.functions.invoke("marcarCotizacionEnviada", { cotizacion_id: result.cotizacion_id })
        .then(() => onMoved?.(lead?.id))
        .catch(() => { alert("No se pudo publicar la cotización. Reintenta en un momento."); });
    }
  };

  // Botón de seguridad: regresar la cotización a borrador si se compartió por error.
  const desmarcarEnviada = () => {
    if (!result?.cotizacion_id) return;
    if (!window.confirm("¿Regresar esta cotización a borrador? El link que ya recibió el cliente dejará de funcionar y el lead volverá a Leads.")) return;
    base44.functions.invoke("desmarcarCotizacionEnviada", { cotizacion_id: result.cotizacion_id })
      .then(() => { onMoved?.(lead?.id); alert("Cotización regresada a borrador. El link público se desactivó."); })
      .catch(() => { alert("No se pudo regresar a borrador. Reintenta en un momento."); });
  };

  const valid = form && form.client_name && form.service_type && form.description && form.subtotal;

  if (!lead || !form) return null;

  return (
    <>
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-full max-w-2xl mx-auto max-h-[95vh] overflow-y-auto rounded-2xl p-0">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-6 py-4 rounded-t-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-600" />
              Generar Cotizacion
              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{lead.folio}</span>
            </DialogTitle>
          </DialogHeader>
        </div>

        <div className="px-6 py-4 space-y-5">
          {/* Cotizar con BIDAI por voz — pre-llena materiales/costos/tiempos con IA */}
          <button
            type="button"
            onClick={() => setVozOpen(true)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all"
            style={{ backgroundColor: "#FFCC16", color: "#013144", border: "1px solid #013144" }}
          >
            <Mic className="w-4 h-4" /> Cotizar con BIDAI (voz)
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
              <Sparkles className="w-3 h-3 inline -mt-0.5" /> IA
            </span>
          </button>
          <p className="text-xs text-gray-400 -mt-2 text-center">
            Graba una nota de voz describiendo el trabajo y BIDAI pre-llena materiales, costos y tiempos.
          </p>

          {/* Cotizar paquete con un clic */}
          <div className="rounded-xl border p-3" style={{ borderColor: "#E5E7EB" }}>
            <Label className="text-sm font-semibold text-gray-700 flex items-center gap-1.5 mb-2">
              <Package className="w-4 h-4 text-blue-600" /> Cotizar paquete cerrado
            </Label>
            <Select onValueChange={(val) => { const pkg = paquetes.find(p => p.id === val); if (pkg) aplicarPaquete(pkg); }}>
              <SelectTrigger className="rounded-xl w-full"><SelectValue placeholder="Seleccionar paquete..." /></SelectTrigger>
              <SelectContent>
                {paquetes.map(p => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.segmento === "airbnb" ? "🏠" : p.segmento === "casa_nueva" ? "✨" : "🔨"} {p.name} — ${p.precio_paquete?.toLocaleString()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-gray-400 mt-1">Al seleccionar, se llena la descripción y el subtotal con el precio del paquete.</p>
          </div>

          {/* Client info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-semibold text-gray-700">Nombre del cliente <span className="text-red-500">*</span></Label>
              <Input className="mt-1 rounded-xl" value={form.client_name} onChange={f("client_name")} />
            </div>
            <div>
              <Label className="text-sm font-semibold text-gray-700">Email del cliente</Label>
              <Input className="mt-1 rounded-xl" type="email" value={form.client_email} onChange={f("client_email")} placeholder="correo@ejemplo.com" />
            </div>
            <div>
              <Label className="text-sm font-semibold text-gray-700">Telefono</Label>
              <Input className="mt-1 rounded-xl" type="tel" value={form.client_phone} onChange={f("client_phone")} />
            </div>
            <div>
              <Label className="text-sm font-semibold text-gray-700">Fecha de cotizacion</Label>
              <Input className="mt-1 rounded-xl" type="date" value={form.quote_date} onChange={f("quote_date")} />
            </div>
          </div>

          {/* Service */}
          <div>
            <Label className="text-sm font-semibold text-gray-700">Tipo de trabajo <span className="text-red-500">*</span></Label>
            <Select value={form.service_type} onValueChange={fv("service_type")}>
              <SelectTrigger className="mt-1 rounded-xl w-full"><SelectValue placeholder="Seleccionar tipo" /></SelectTrigger>
              <SelectContent>
                {SERVICE_TYPES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Description */}
          <div>
            <Label className="text-sm font-semibold text-gray-700">Descripcion del trabajo <span className="text-red-500">*</span></Label>
            <Textarea
              className="mt-1 rounded-xl"
              rows={4}
              value={form.description}
              onChange={f("description")}
              placeholder="Describe detalladamente que se va a realizar..."
            />
          </div>

          {/* Photos */}
          <div>
            <Label className="text-sm font-semibold text-gray-700">Fotografias (max. 4)</Label>
            <div className="mt-2 flex flex-wrap gap-3">
              {photos.map((p, i) => (
                <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-gray-200">
                  <img src={photoUrl(p)} alt="" className="w-full h-full object-cover" />
                  <button
                    onClick={() => removePhoto(i)}
                    className="absolute top-0.5 right-0.5 bg-black/60 rounded-full p-0.5"
                  >
                    <X className="w-3 h-3 text-white" />
                  </button>
                </div>
              ))}
              {photos.length < 4 && (
                <label className="w-20 h-20 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 cursor-pointer hover:border-blue-400 transition-all bg-gray-50">
                  {uploading ? (
                    <Loader2 className="w-5 h-5 text-gray-400 animate-spin" />
                  ) : (
                    <>
                      <ImagePlus className="w-5 h-5 text-gray-400" />
                      <span className="text-[10px] text-gray-400 mt-1">Subir foto</span>
                    </>
                  )}
                  <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} disabled={uploading} />
                </label>
              )}
            </div>
          </div>

          {/* Subtotal + IVA */}
          <div>
            <Label className="text-sm font-semibold text-gray-700">Subtotal en MXN <span className="text-red-500">*</span></Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-sm">$</span>
              <Input type="number" className="rounded-xl pl-7" value={form.subtotal} onChange={f("subtotal")} placeholder="0" min={0} />
            </div>
            {/* Toggle IVA */}
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIncludeIva(v => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${includeIva ? "bg-blue-600" : "bg-gray-300"}`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${includeIva ? "translate-x-6" : "translate-x-1"}`} />
              </button>
              <span className="text-sm font-medium text-gray-700">Incluir IVA 16%</span>
              {includeIva && form.subtotal > 0 && (
                <span className="text-xs text-gray-500 ml-auto">
                  IVA: <strong>${(Number(form.subtotal) * 0.16).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</strong>
                  {" · "}Total: <strong className="text-gray-800">${(Number(form.subtotal) * 1.16).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Extra notes */}
          <div>
            <Label className="text-sm font-semibold text-gray-700">Notas adicionales</Label>
            <Textarea className="mt-1 rounded-xl" rows={2} value={form.extra_notes} onChange={f("extra_notes")} placeholder="Condiciones especiales, exclusiones, etc." />
          </div>

          {/* Format toggle: Cotización (corta) vs Propuesta (extensa) */}
          <div>
            <Label className="text-sm font-semibold text-gray-700">Formato del documento</Label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFormatType("cotizacion")}
                className={`py-3 rounded-xl text-sm font-bold transition-all border-2 ${formatType === "cotizacion" ? "border-[#013144] bg-[#013144] text-white" : "border-gray-200 text-gray-500 hover:border-gray-300"}`}
              >
                <FileText className="w-4 h-4 inline -mt-0.5 mr-1" /> Cotización
                <span className="block text-[10px] font-normal opacity-70">Corta y directa</span>
              </button>
              <button
                type="button"
                onClick={() => setFormatType("propuesta")}
                className={`py-3 rounded-xl text-sm font-bold transition-all border-2 ${formatType === "propuesta" ? "border-[#013144] bg-[#013144] text-white" : "border-gray-200 text-gray-500 hover:border-gray-300"}`}
              >
                <FileText className="w-4 h-4 inline -mt-0.5 mr-1" /> Propuesta
                <span className="block text-[10px] font-normal opacity-70">Extensa y narrativa</span>
              </button>
            </div>
          </div>

          {/* Generate button */}
          <button
            onClick={handleGenerate}
            disabled={!valid || generating}
            className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40 transition-all flex items-center justify-center gap-2"
            style={{ backgroundColor: "#013144" }}
          >
            {generating ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Generando {formatType === "propuesta" ? "propuesta" : "cotizacion"} con IA...</>
            ) : result ? (
              `Regenerar ${formatType === "propuesta" ? "Propuesta" : "Cotizacion"}`
            ) : (
              `Generar ${formatType === "propuesta" ? "Propuesta" : "Cotizacion"} PDF`
            )}
          </button>

          {/* Result actions */}
          {result && (
            <div className="bg-green-50 border border-green-200 rounded-2xl p-4 space-y-3">
              <p className="text-sm font-bold text-green-800 flex items-center gap-2">
                {formatType === "propuesta" ? "Propuesta" : "Cotizacion"} generada - <span className="font-mono">{result.folio}</span>
              </p>
              <p className="text-xs text-green-600">Borrador guardado. Al enviar por WhatsApp o correo quedará vigente y el lead avanzará a <strong>Cotizados</strong>.</p>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  onClick={() => setPreviewOpen(true)}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-[#013144] border border-[#013144] hover:bg-blue-50 transition-all"
                >
                  <Eye className="w-4 h-4" /> Ver cotización
                </button>
                <button
                  onClick={handleDownload}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white"
                  style={{ backgroundColor: "#013144" }}
                >
                  <Download className="w-4 h-4" /> Descargar PDF
                </button>
                {form.client_email && (
                  <button
                    onClick={handleEmail}
                    disabled={sendingEmail}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-blue-700 border border-blue-300 hover:bg-blue-50 transition-all disabled:opacity-60"
                  >
                    {sendingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    {sendingEmail ? "Enviando..." : "Enviar por Email"}
                  </button>
                )}
                {form.client_phone && (
                  <button
                    onClick={handleWhatsApp}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-green-700 border border-green-300 hover:bg-green-50 transition-all"
                  >
                    <MessageCircle className="w-4 h-4" /> WhatsApp
                  </button>
                )}
                <button
                  onClick={desmarcarEnviada}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-gray-600 border border-gray-300 hover:bg-gray-50 transition-all"
                  title="Regresar la cotización a borrador (el link público se desactiva)"
                >
                  <Undo2 className="w-4 h-4" /> Marcar como no enviada
                </button>
              </div>
            </div>
          )}
        </div>

        {previewOpen && result?.cotizacion_id && (
          <CotizacionPreview
            open={previewOpen}
            cotizacionId={result.cotizacion_id}
            onClose={() => setPreviewOpen(false)}
            onUpdated={(updated) =>
              setResult((prev) => (prev ? { ...prev, html: updated.html, file_name: updated.file_name } : prev))
            }
          />
        )}

        {/* BIDAI por voz — reusa el cotizador por voz, pre-lleno con el lead */}
        <CotizacionVozModal
          open={vozOpen}
          lead={lead}
          onClose={() => setVozOpen(false)}
          onCreated={() => {
            // Refresca el pipeline (la tarjeta avanza a Cotizados) sin cerrar el modal,
            // para que el usuario edite el/los borrador(es) generados por BIDAI.
            onMoved?.(lead?.id);
          }}
        />

        {/* Pie fijo: siempre visible y alcanzable en todos los dispositivos */}
        <div className="sticky bottom-0 z-10 bg-white border-t border-gray-100 px-6 py-3 rounded-b-2xl">
          {result ? (
            <button
              onClick={handleClose}
              className="w-full py-3.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2"
              style={{ backgroundColor: "#013144", minHeight: 52 }}
            >
              <CheckCircle2 className="w-5 h-5" /> Continuar
            </button>
          ) : (
            <button
              onClick={handleClose}
              className="w-full py-3.5 rounded-xl text-sm font-bold text-gray-700 flex items-center justify-center gap-2 border border-gray-300 hover:bg-gray-50 transition-all"
              style={{ minHeight: 52 }}
            >
              <ArrowLeft className="w-5 h-5" /> Volver
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>


    </>
  );
}
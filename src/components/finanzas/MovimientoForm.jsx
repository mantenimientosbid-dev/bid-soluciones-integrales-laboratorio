import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Paperclip, X as XIcon } from "lucide-react";

const TIPOS = [
  { key: "ing", label: "Ingreso" },
  { key: "mat", label: "Material" },
  { key: "mob", label: "Mano de Obra" },
  { key: "gop", label: "Gasto Op." },
];

const CATEGORIAS = {
  ing: ["Plomería", "Electricidad", "Pintura", "Impermeabilización", "Cerrajería", "Carpintería", "Mantenimiento Gral", "Airbnb", "Otro"],
  mat: ["Plomería", "Electricidad", "Pintura", "Impermeabilización", "Cerrajería", "Carpintería", "Herramientas", "Otro"],
  mob: ["Plomería", "Electricidad", "Pintura", "Impermeabilización", "Cerrajería", "Carpintería", "Mantenimiento Gral", "Airbnb", "Otro"],
  gop: ["Gasolina/Transporte", "Marketing/Publicidad", "Herramientas", "Renta/Local", "Suscripciones/Software", "Servicios", "Sueldos Fijos", "Legales/Contabilidad", "Otro"],
};

const today = () => new Date().toISOString().split("T")[0];

const EMPTY = {
  tipo: "ing",
  proyectoId: "",
  fecha: today(),
  monto: "",
  descripcion: "",
  categoria: "",
  notas: "",
  // ing
  forma_pago: "",
  // mat
  proveedor: "",
  cantidad: "",
  // mob
  tecnico: "",
};

export default function MovimientoForm() {
  const qc = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [ticketFile, setTicketFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();

  const { data: proyectos = [] } = useQuery({
    queryKey: ["finanza-proyectos"],
    queryFn: () => base44.entities.FinanzaProyecto.list("-created_date", 100),
  });

  // Reset categoría cuando cambia tipo
  useEffect(() => {
    setForm(f => ({ ...f, categoria: "" }));
  }, [form.tipo]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const mutation = useMutation({
    mutationFn: (data) => base44.entities.FinanzaMovimiento.create(data),
    onSuccess: () => {
      toast.success("Movimiento registrado");
      setForm({ ...EMPTY, fecha: today() });
      qc.invalidateQueries({ queryKey: ["finanza-movimientos"] });
    },
    onError: () => toast.error("Error al guardar"),
  });

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error("El archivo debe ser menor a 10MB"); return; }
    setTicketFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.monto || !form.fecha || !form.descripcion) {
      toast.error("Completa los campos obligatorios");
      return;
    }

    let ticket_url;
    let ticket_nombre;

    if (ticketFile) {
      setUploading(true);
      try {
        let fileToUpload = ticketFile;
        // Si es imagen, convertir a PDF con jsPDF
        if (ticketFile.type.startsWith("image/")) {
          const { jsPDF } = await import("jspdf");
          const imgData = await new Promise((res) => {
            const reader = new FileReader();
            reader.onload = (ev) => res(ev.target.result);
            reader.readAsDataURL(ticketFile);
          });
          const img = new Image();
          await new Promise((res) => { img.onload = res; img.src = imgData; });
          const pdf = new jsPDF({ orientation: img.width > img.height ? "landscape" : "portrait", unit: "px", format: [img.width, img.height] });
          pdf.addImage(imgData, "JPEG", 0, 0, img.width, img.height);
          const pdfBlob = pdf.output("blob");
          fileToUpload = new File([pdfBlob], ticketFile.name.replace(/\.[^.]+$/, "") + ".pdf", { type: "application/pdf" });
        }
        const result = await base44.integrations.Core.UploadFile({ file: fileToUpload });
        ticket_url = result.file_url;
        ticket_nombre = fileToUpload.name;
      } catch (err) {
        toast.error("Error al subir el archivo");
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    const payload = {
      tipo: form.tipo,
      fecha: form.fecha,
      monto: parseFloat(form.monto),
      descripcion: form.descripcion,
      categoria: form.categoria,
      notas: form.notas || undefined,
      proyectoId: form.proyectoId || undefined,
      ...(ticket_url && { ticket_url, ticket_nombre }),
    };
    if (form.tipo === "ing") payload.extra = form.forma_pago;
    if (form.tipo === "mat") payload.extra = [form.proveedor, form.cantidad].filter(Boolean).join(" | ");
    if (form.tipo === "mob") payload.extra = form.tecnico;
    mutation.mutate(payload);
    setTicketFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const inputCls = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30";
  const labelCls = "block text-xs font-semibold text-gray-500 mb-1";

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm p-5 space-y-4">
      <h2 className="font-bold text-gray-800 text-base">Registrar movimiento</h2>

      {/* Tipo tabs */}
      <div className="flex rounded-lg overflow-hidden border border-gray-200 text-sm font-semibold">
        {TIPOS.map(t => (
          <button
            key={t.key}
            type="button"
            onClick={() => set("tipo", t.key)}
            className={`flex-1 py-2 transition-colors ${
              form.tipo === t.key
                ? "bg-[#1E3A8A] text-white"
                : "bg-white text-gray-500 hover:bg-gray-50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Proyecto */}
      <div>
        <label className={labelCls}>Proyecto</label>
        <select className={inputCls} value={form.proyectoId} onChange={e => set("proyectoId", e.target.value)}>
          <option value="">Sin proyecto</option>
          {proyectos.map(p => (
            <option key={p.id} value={p.id}>{p.nombre}</option>
          ))}
        </select>
      </div>

      {/* Fecha + Monto */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Fecha *</label>
          <input type="date" className={inputCls} value={form.fecha} onChange={e => set("fecha", e.target.value)} required />
        </div>
        <div>
          <label className={labelCls}>Monto ($) *</label>
          <input type="number" min="0" step="0.01" className={inputCls} placeholder="0.00" value={form.monto} onChange={e => set("monto", e.target.value)} required />
        </div>
      </div>

      {/* Concepto */}
      <div>
        <label className={labelCls}>Concepto / Descripción *</label>
        <input type="text" className={inputCls} placeholder="Descripción del movimiento" value={form.descripcion} onChange={e => set("descripcion", e.target.value)} required />
      </div>

      {/* Categoría */}
      <div>
        <label className={labelCls}>Categoría</label>
        <select className={inputCls} value={form.categoria} onChange={e => set("categoria", e.target.value)}>
          <option value="">Seleccionar...</option>
          {CATEGORIAS[form.tipo].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {/* Extra según tipo */}
      {form.tipo === "ing" && (
        <div>
          <label className={labelCls}>Forma de pago</label>
          <select className={inputCls} value={form.forma_pago} onChange={e => set("forma_pago", e.target.value)}>
            <option value="">Seleccionar...</option>
            {["Efectivo", "Transferencia", "Tarjeta", "Cheque", "Otro"].map(o => <option key={o}>{o}</option>)}
          </select>
        </div>
      )}
      {form.tipo === "mat" && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Proveedor</label>
            <input type="text" className={inputCls} placeholder="Nombre del proveedor" value={form.proveedor} onChange={e => set("proveedor", e.target.value)} />
          </div>
          <div>
            <label className={labelCls}>Cantidad</label>
            <input type="number" min="0" step="0.01" className={inputCls} placeholder="0" value={form.cantidad} onChange={e => set("cantidad", e.target.value)} />
          </div>
        </div>
      )}
      {form.tipo === "mob" && (
        <div>
          <label className={labelCls}>Técnico / Bider</label>
          <input type="text" className={inputCls} placeholder="Nombre del técnico" value={form.tecnico} onChange={e => set("tecnico", e.target.value)} />
        </div>
      )}

      {/* Notas */}
      <div>
        <label className={labelCls}>Notas (opcional)</label>
        <textarea className={inputCls} rows={2} placeholder="Observaciones..." value={form.notas} onChange={e => set("notas", e.target.value)} />
      </div>

      {/* Ticket / Recibo */}
      <div>
        <label className={labelCls}>Ticket / Recibo (imagen o PDF, máx 10MB)</label>
        <div className="flex items-center gap-2">
          <label className="flex-1 flex items-center gap-2 border border-dashed border-gray-300 rounded-lg px-3 py-2 cursor-pointer hover:border-[#1E3A8A] transition-colors">
            <Paperclip className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="text-sm text-gray-400 truncate">
              {ticketFile ? ticketFile.name : "Adjuntar archivo..."}
            </span>
            <input ref={fileRef} type="file" accept="image/*,.pdf" className="hidden" onChange={handleFileChange} />
          </label>
          {ticketFile && (
            <button type="button" onClick={() => { setTicketFile(null); if (fileRef.current) fileRef.current.value = ""; }} className="text-gray-400 hover:text-red-500">
              <XIcon className="w-4 h-4" />
            </button>
          )}
        </div>
        {ticketFile && ticketFile.type.startsWith("image/") && (
          <p className="text-xs text-gray-400 mt-1">La imagen se convertirá a PDF automáticamente.</p>
        )}
      </div>

      <button
        type="submit"
        disabled={mutation.isPending || uploading}
        className="w-full bg-[#1E3A8A] hover:bg-[#1e2d6e] text-white font-bold py-2.5 rounded-lg text-sm transition-colors disabled:opacity-60"
      >
        {uploading ? "Subiendo archivo..." : mutation.isPending ? "Guardando..." : "REGISTRAR MOVIMIENTO"}
      </button>
    </form>
  );
}
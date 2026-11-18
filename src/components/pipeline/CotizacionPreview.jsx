import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, X, ImagePlus, Save, Plus, Trash2, Eye } from "lucide-react";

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

export default function CotizacionPreview({ open, cotizacionId, onClose, onUpdated }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [data, setData] = useState(null);
  const [html, setHtml] = useState("");

  useEffect(() => {
    if (!open || !cotizacionId) return;
    setLoading(true);
    setData(null);
    base44.entities.Cotizacion.get(cotizacionId)
      .then((rec) => {
        setData(rec);
        setHtml(rec.html || "");
        setLoading(false);
      })
      .catch((e) => {
        alert("No se pudo cargar la cotización: " + (e?.message || e));
        setLoading(false);
      });
  }, [open, cotizacionId]);

  const upd = (k, v) => setData((p) => (p ? { ...p, [k]: v } : p));

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    try {
      const newUrls = [];
      for (const file of files) {
        const compressed = await comprimirImagen(file);
        const { file_url } = await base44.integrations.Core.UploadFile({ file: compressed });
        newUrls.push(file_url);
      }
      setData((p) => ({ ...p, photos: [...(p?.photos || []), ...newUrls] }));
    } catch (err) {
      alert("Error al subir foto: " + (err?.message || err));
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const removePhoto = (idx) =>
    setData((p) => ({ ...p, photos: (p?.photos || []).filter((_, i) => i !== idx) }));

  const updateStage = (i, k, v) =>
    setData((p) => {
      if (!p) return p;
      const stages = [...(p.stages || [])];
      stages[i] = { ...(stages[i] || {}), [k]: v };
      return { ...p, stages };
    });

  const updateBullet = (si, bi, v) =>
    setData((p) => {
      if (!p) return p;
      const stages = [...(p.stages || [])];
      const bullets = [...((stages[si] && stages[si].bullets) || [])];
      bullets[bi] = v;
      stages[si] = { ...stages[si], bullets };
      return { ...p, stages };
    });

  const addBullet = (si) =>
    setData((p) => {
      if (!p) return p;
      const stages = [...(p.stages || [])];
      const bullets = [...((stages[si] && stages[si].bullets) || [])];
      bullets.push("");
      stages[si] = { ...stages[si], bullets };
      return { ...p, stages };
    });

  const removeBullet = (si, bi) =>
    setData((p) => {
      if (!p) return p;
      const stages = [...(p.stages || [])];
      const bullets = ((stages[si] && stages[si].bullets) || []).filter((_, i) => i !== bi);
      stages[si] = { ...stages[si], bullets };
      return { ...p, stages };
    });

  const handleSave = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const res = await base44.functions.invoke("actualizarCotizacion", {
        cotizacion_id: data.id,
        ai_intro: data.ai_intro,
        description: data.description,
        stages: data.stages,
        photos: data.photos,
        subtotal: Number(data.subtotal) || 0,
        include_iva: !!data.include_iva,
        extra_notes: data.extra_notes,
        service_type: data.service_type,
        client_name: data.client_name,
        quote_date: data.quote_date,
      });
      const r = res.data;
      if (r?.html) setHtml(r.html);
      if (onUpdated && r) onUpdated(r);
      alert("Cambios guardados ✓");
    } catch (err) {
      alert("Error al guardar: " + (err?.message || err));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-full max-w-5xl mx-auto max-h-[95vh] overflow-y-auto rounded-2xl p-0">
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-6 py-4 rounded-t-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-extrabold text-gray-900 flex items-center gap-2">
              <Eye className="w-5 h-5 text-blue-600" />
              Ver / Editar Cotización
              {data?.folio && (
                <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">{data.folio}</span>
              )}
            </DialogTitle>
          </DialogHeader>
        </div>

        {loading || !data ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
        ) : (
          <div className="px-4 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Vista previa */}
            <div className="order-2 lg:order-1">
              <Label className="text-sm font-semibold text-gray-700 mb-2 block">Vista previa</Label>
              <iframe
                srcDoc={html}
                title="preview-cotizacion"
                className="w-full h-[520px] lg:h-[640px] border border-gray-200 rounded-xl bg-white"
              />
            </div>

            {/* Editor */}
            <div className="order-1 lg:order-2 space-y-4">
              <div>
                <Label className="text-sm font-semibold text-gray-700">Texto introductorio</Label>
                <Textarea
                  className="mt-1 rounded-xl"
                  rows={4}
                  value={data.ai_intro || ""}
                  onChange={(e) => upd("ai_intro", e.target.value)}
                />
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700">Descripción del trabajo</Label>
                <Textarea
                  className="mt-1 rounded-xl"
                  rows={3}
                  value={data.description || ""}
                  onChange={(e) => upd("description", e.target.value)}
                />
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700">Fotografías</Label>
                <div className="mt-2 flex flex-wrap gap-3">
                  {(data.photos || []).map((p, i) => (
                    <div key={i} className="relative w-16 h-16 rounded-xl overflow-hidden border border-gray-200">
                      <img src={typeof p === "string" ? p : p?.url} alt="" className="w-full h-full object-cover" />
                      <button
                        onClick={() => removePhoto(i)}
                        className="absolute top-0.5 right-0.5 bg-black/60 rounded-full p-0.5"
                      >
                        <X className="w-3 h-3 text-white" />
                      </button>
                    </div>
                  ))}
                  <label className="w-16 h-16 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 cursor-pointer hover:border-blue-400 transition-all bg-gray-50">
                    {uploading ? (
                      <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-gray-400" />
                    )}
                    <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} disabled={uploading} />
                  </label>
                </div>
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700">Monto (MXN)</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-sm">$</span>
                  <Input
                    type="number"
                    className="rounded-xl pl-7"
                    value={data.subtotal || 0}
                    min={0}
                    onChange={(e) => upd("subtotal", Number(e.target.value))}
                  />
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => upd("include_iva", !data.include_iva)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${data.include_iva ? "bg-blue-600" : "bg-gray-300"}`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${data.include_iva ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                  <span className="text-sm font-medium text-gray-700">Incluir IVA 16%</span>
                  {data.include_iva && Number(data.subtotal) > 0 && (
                    <span className="text-xs text-gray-500 ml-auto">
                      Total: <strong className="text-gray-800">${(Number(data.subtotal) * 1.16).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</strong>
                    </span>
                  )}
                </div>
              </div>

              <div>
                <Label className="text-sm font-semibold text-gray-700">Notas adicionales</Label>
                <Textarea
                  className="mt-1 rounded-xl"
                  rows={2}
                  value={data.extra_notes || ""}
                  onChange={(e) => upd("extra_notes", e.target.value)}
                />
              </div>

              <div>
                <Label className="text-sm font-bold text-gray-800">Servicios / Etapas</Label>
                <div className="mt-2 space-y-3">
                  {(data.stages || []).map((s, si) => (
                    <div key={si} className="border border-gray-200 rounded-xl p-3 space-y-2 bg-gray-50">
                      <Input
                        className="rounded-lg font-semibold"
                        value={s.title || ""}
                        onChange={(e) => updateStage(si, "title", e.target.value)}
                        placeholder="Título de la etapa"
                      />
                      <Input
                        className="rounded-lg"
                        value={s.description || ""}
                        onChange={(e) => updateStage(si, "description", e.target.value)}
                        placeholder="Descripción breve"
                      />
                      <div className="space-y-2 pl-2 border-l-2 border-blue-200">
                        {(s.bullets || []).map((b, bi) => (
                          <div key={bi} className="flex gap-2 items-center">
                            <span className="text-blue-500 text-xs">✓</span>
                            <Input
                              className="rounded-lg flex-1"
                              value={b}
                              onChange={(e) => updateBullet(si, bi, e.target.value)}
                              placeholder={`Bullet ${bi + 1}`}
                            />
                            <button
                              onClick={() => removeBullet(si, bi)}
                              className="text-red-500 hover:bg-red-50 p-1 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                        <button
                          onClick={() => addBullet(si)}
                          className="text-xs text-blue-600 font-semibold flex items-center gap-1 hover:underline pl-1"
                        >
                          <Plus className="w-3 h-3" /> Agregar bullet
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Pie fijo */}
        <div className="sticky bottom-0 z-10 bg-white border-t border-gray-100 px-6 py-3 rounded-b-2xl flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl text-sm font-bold text-gray-700 border border-gray-300 hover:bg-gray-50 transition-all"
            style={{ minHeight: 48 }}
          >
            Cerrar
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !data}
            className="flex-1 py-3 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-40 transition-all"
            style={{ backgroundColor: "#013144", minHeight: 48 }}
          >
            {saving ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Guardando...</>
            ) : (
              <><Save className="w-4 h-4" /> Guardar cambios</>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
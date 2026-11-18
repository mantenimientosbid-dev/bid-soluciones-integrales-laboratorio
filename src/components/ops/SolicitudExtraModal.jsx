import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Plus, Trash2, FileCheck2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function money(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}

// Modal para capturar un trabajo extra detectado en obra.
// El arquitecto/RO describe el hallazgo, etapas, materiales con costo y días de impacto.
// Al enviar, se genera la solicitud y se notifica al cliente.
export default function SolicitudExtraModal({ projectId, project, onClose, onPdf, onDone }) {
  const [hallazgo, setHallazgo] = useState("");
  const [stages, setStages] = useState([{ title: "", description: "", duration_days: 1 }]);
  const [materials, setMaterials] = useState([{ name: "", quantity: 1, unit: "pieza", cost: 0 }]);
  const [diasImpacto, setDiasImpacto] = useState(0);
  const [ivaRate, setIvaRate] = useState(16);
  const [loading, setLoading] = useState(false);

  const subtotal = materials.reduce((s, m) => s + Number(m.cost || 0) * Number(m.quantity || 0), 0);
  const iva = Math.round(subtotal * (Number(ivaRate) / 100) * 100) / 100;
  const total = subtotal + iva;

  function updateStage(i, field, val) {
    setStages(prev => prev.map((s, idx) => idx === i ? { ...s, [field]: val } : s));
  }
  function addStage() { setStages(prev => [...prev, { title: "", description: "", duration_days: 1 }]); }
  function removeStage(i) { setStages(prev => prev.filter((_, idx) => idx !== i)); }

  function updateMaterial(i, field, val) {
    setMaterials(prev => prev.map((m, idx) => idx === i ? { ...m, [field]: val } : m));
  }
  function addMaterial() { setMaterials(prev => [...prev, { name: "", quantity: 1, unit: "pieza", cost: 0 }]); }
  function removeMaterial(i) { setMaterials(prev => prev.filter((_, idx) => idx !== i)); }

  async function handleSubmit() {
    if (!hallazgo.trim()) { alert("Describe el hallazgo que motivó el trabajo extra."); return; }
    const validStages = stages.filter(s => s.title.trim());
    if (!validStages.length) { alert("Agrega al menos una etapa del trabajo extra."); return; }
    const validMats = materials.filter(m => m.name.trim());
    setLoading(true);
    try {
      const r = await base44.functions.invoke("generarSolicitudExtra", {
        project_id: projectId,
        hallazgo: hallazgo.trim(),
        stages: validStages,
        materials: validMats,
        dias_impacto: Number(diasImpacto) || 0,
        iva_rate: Number(ivaRate),
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onDone?.();
      onPdf?.(d.html, d.file_name);
      onClose?.();
    } catch (e) {
      alert("No se pudo generar la solicitud: " + (e?.message || e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <FileCheck2 className="w-5 h-5" style={{ color: BID_GOLD }} />
            Solicitud de aprobación de trabajo extra
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* Hallazgo */}
          <div className="space-y-2">
            <Label>Hallazgo en obra (por qué se necesita este extra)</Label>
            <Textarea
              value={hallazgo}
              onChange={(e) => setHallazgo(e.target.value)}
              placeholder="Ej: Al retirar el azulejo del baño encontramos humedad en el muro..."
              rows={3}
            />
          </div>

          {/* Etapas */}
          <div className="space-y-2">
            <Label>Alcance del trabajo extra</Label>
            {stages.map((s, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1 space-y-1.5">
                  <Input
                    value={s.title}
                    onChange={(e) => updateStage(i, "title", e.target.value)}
                    placeholder={`Etapa ${i + 1}: título`}
                  />
                  <div className="flex gap-2">
                    <Input
                      value={s.description}
                      onChange={(e) => updateStage(i, "description", e.target.value)}
                      placeholder="Descripción breve"
                      className="flex-1"
                    />
                    <Input
                      type="number"
                      value={s.duration_days}
                      onChange={(e) => updateStage(i, "duration_days", Number(e.target.value))}
                      className="w-24"
                      min="0"
                    />
                    <span className="text-xs text-gray-400 self-center">días</span>
                  </div>
                </div>
                {stages.length > 1 && (
                  <button onClick={() => removeStage(i)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            <button onClick={addStage} className="text-xs font-semibold flex items-center gap-1" style={{ color: BID_NAVY }}>
              <Plus className="w-3.5 h-3.5" /> Agregar etapa
            </button>
          </div>

          {/* Materiales */}
          <div className="space-y-2">
            <Label>Materiales del extra (con costo para el cliente)</Label>
            {materials.map((m, i) => (
              <div key={i} className="flex gap-2 items-center">
                <Input
                  value={m.name}
                  onChange={(e) => updateMaterial(i, "name", e.target.value)}
                  placeholder="Material"
                  className="flex-1"
                />
                <Input
                  type="number"
                  value={m.quantity}
                  onChange={(e) => updateMaterial(i, "quantity", Number(e.target.value))}
                  className="w-20"
                  min="0"
                />
                <Input
                  value={m.unit}
                  onChange={(e) => updateMaterial(i, "unit", e.target.value)}
                  className="w-20"
                  placeholder="unidad"
                />
                <Input
                  type="number"
                  value={m.cost}
                  onChange={(e) => updateMaterial(i, "cost", Number(e.target.value))}
                  className="w-28"
                  min="0"
                />
                {materials.length > 1 && (
                  <button onClick={() => removeMaterial(i)} className="p-2 text-red-400 hover:bg-red-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            <button onClick={addMaterial} className="text-xs font-semibold flex items-center gap-1" style={{ color: BID_NAVY }}>
              <Plus className="w-3.5 h-3.5" /> Agregar material
            </button>
          </div>

          {/* Resumen */}
          <div className="space-y-3">
            <div className="flex gap-3 items-end">
              <div className="space-y-1">
                <Label>IVA (%)</Label>
                <select
                  value={ivaRate}
                  onChange={(e) => setIvaRate(Number(e.target.value))}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-sm"
                >
                  <option value={16}>16%</option>
                  <option value={0}>0%</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Impacto en tiempo (días)</Label>
                <Input
                  type="number"
                  value={diasImpacto}
                  onChange={(e) => setDiasImpacto(Number(e.target.value))}
                  className="w-28"
                  min="0"
                />
              </div>
            </div>

            <div className="rounded-xl p-4" style={{ background: BID_NAVY }}>
              <div className="flex justify-between text-sm text-white/80">
                <span>Subtotal</span><span>{money(subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm text-white/80">
                <span>IVA ({ivaRate}%)</span><span>{money(iva)}</span>
              </div>
              <div className="flex justify-between font-bold mt-2 pt-2 border-t border-white/20">
                <span style={{ color: BID_GOLD }}>Total del extra</span>
                <span style={{ background: BID_GOLD, color: BID_NAVY, padding: "2px 10px", borderRadius: 4 }}>{money(total)}</span>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Cancelar</Button>
          <Button
            onClick={handleSubmit}
            disabled={loading}
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}
          >
            {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileCheck2 className="w-4 h-4 mr-2" />}
            Solicitar aprobación al cliente
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
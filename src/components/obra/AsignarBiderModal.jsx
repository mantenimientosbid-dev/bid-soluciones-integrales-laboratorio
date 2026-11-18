import React, { useState } from "react";
import { X, Loader2, ClipboardList } from "lucide-react";
import SignaturePad from "@/components/workproof/SignaturePad";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function dataURLtoFile(dataurl, filename) {
  const arr = dataurl.split(",");
  const mime = arr[0].match(/:(.*?);/)[1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8 = new Uint8Array(n);
  while (n--) u8[n] = bstr.charCodeAt(n);
  return new File([u8], filename, { type: mime });
}

export default function AsignarBiderModal({ job, technicians, onDone, onClose }) {
  const [selected, setSelected] = useState("");
  const [shift, setShift] = useState(job?.shift || "jornada_completa");
  const [sig, setSig] = useState(null);
  const [saving, setSaving] = useState(false);
  const [assigned, setAssigned] = useState(false);
  const [genOT, setGenOT] = useState(false);
  const { toast } = useToast();
  const selectedTech = technicians.find(t => t.id === selected) || null;
  const dayPay = selectedTech
    ? (shift === "media_jornada"
        ? (selectedTech.tarifa_medio_dia || selectedTech.base_rate || 0)
        : (selectedTech.tarifa_dia_completo || selectedTech.base_rate || 0))
    : 0;

  const confirm = async () => {
    if (!selected) {
      toast({ title: "Selecciona un bider", description: "Elige un técnico de la lista." });
      return;
    }
    if (!sig) {
      toast({ title: "Firma requerida", description: "Firma para respaldar la decisión." });
      return;
    }
    setSaving(true);
    try {
      const up = await base44.integrations.Core.UploadFile({
        file: dataURLtoFile(sig, `firma_${job.folio || job.order_id}.png`),
      });
      const file_url = up?.file_url;
      if (!file_url) throw new Error("No se pudo subir la firma");
      const r = await base44.functions.invoke("asignarBider", {
        order_id: job.order_id,
        technician_id: selected,
        signature_url: file_url,
        shift,
      });
      const res = r?.data ?? r;
      if (res?.error) throw new Error(res.error);
      toast({
        title: res?.action === "reasignar" ? "Bider reasignado" : "Bider asignado",
        description: `${res?.technician || ""} → ${job.folio || job.client_name}. El bider fue notificado.`,
      });
      setAssigned(true);
      onDone();
    } catch (e) {
      toast({ title: "Error al asignar", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const generarOT = async () => {
    setGenOT(true);
    try {
      const r = await base44.functions.invoke("generarOrdenTrabajo", { order_id: job.order_id });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      const w = window.open("", "_blank");
      if (w) {
        const fname = (d.file_name || "orden-trabajo").replace(/\.pdf$/i, "");
        w.document.open();
        w.document.write(d.html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},400)}<\/script>`);
        w.document.close();
      }
    } catch (e) {
      toast({ title: "Error al generar OT", description: e?.message || String(e), variant: "destructive" });
    } finally { setGenOT(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-3 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">{assigned ? "Bider asignado" : `Asignar bider · ${job.folio || job.client_name}`}</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="text-sm text-gray-600 grid grid-cols-2 gap-2">
            <p><span className="text-gray-400">Cliente:</span> <span className="font-semibold">{job.client_name}</span></p>
            <p><span className="text-gray-400">Servicio:</span> {job.service || "—"}</p>
            <p className="col-span-2"><span className="text-gray-400">Dirección:</span> {job.service_address || "—"}</p>
            <p><span className="text-gray-400">Fecha:</span> {job.service_date || "—"} {job.service_time || ""}</p>
          </div>

          <div>
            <p className="text-sm font-bold text-gray-800 mb-2">Elige un bider</p>
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {technicians.length === 0 && (
                <p className="text-sm text-gray-400">No hay técnicos activos.</p>
              )}
              {technicians.map(t => (
                <label
                  key={t.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${selected === t.id ? "border-[#013144] bg-blue-50" : "border-gray-200 hover:bg-gray-50"}`}
                >
                  <input type="radio" name="bider" value={t.id} checked={selected === t.id} onChange={() => setSelected(t.id)} className="accent-[#013144]" />
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">{t.name}</p>
                    <p className="text-xs text-gray-400">{t.city || ""} · {t.specialties?.join(", ") || "General"}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Jornada del día (define el pago del bider; doble ciego: no ve precio al cliente) */}
          <div>
            <p className="text-sm font-bold text-gray-800 mb-2">Jornada del día</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setShift("jornada_completa")}
                className={`rounded-xl p-3 text-sm font-bold border-2 transition-all ${shift === "jornada_completa" ? "border-[#013144] bg-blue-50" : "border-gray-200"}`}
                style={{ color: "#013144" }}>
                Día completo (9 h)
              </button>
              <button type="button" onClick={() => setShift("media_jornada")}
                className={`rounded-xl p-3 text-sm font-bold border-2 transition-all ${shift === "media_jornada" ? "border-[#013144] bg-blue-50" : "border-gray-200"}`}
                style={{ color: "#013144" }}>
                Medio día (5 h)
              </button>
            </div>
            {selectedTech && (
              <p className="text-xs mt-2" style={{ color: "#013144" }}>
                Lo que le toca por el día: <b>${dayPay.toLocaleString("es-MX")} MXN</b>
                <span className="text-gray-400"> (pago del día, no por trabajo)</span>
              </p>
            )}
          </div>

          <div>
            <p className="text-sm font-bold text-gray-800 mb-2">Firma de respaldo</p>
            <SignaturePad onConfirm={setSig} title="Firma de quien asigna" />
            {sig && <p className="text-xs text-green-600 mt-1">✓ Firma capturada</p>}
          </div>

          {!assigned ? (
            <button
              onClick={confirm}
              disabled={saving}
              className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}
            >
              {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
              {saving ? "Asignando..." : "Confirmar asignación"}
            </button>
          ) : (
            <button
              onClick={generarOT}
              disabled={genOT}
              className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50 border-2"
              style={{ borderColor: BID_NAVY, color: BID_NAVY }}
            >
              {genOT ? <Loader2 className="w-5 h-5 animate-spin" /> : <ClipboardList className="w-5 h-5" />}
              {genOT ? "Generando..." : "Generar orden de trabajo"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
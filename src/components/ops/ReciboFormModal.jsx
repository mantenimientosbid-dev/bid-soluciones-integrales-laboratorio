import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, Save } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const INPUT = "w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-yellow-300";

// Modal para generar un RECIBO DE PAGO desde el proyecto.
export default function ReciboFormModal({ projectId, project, onClose, onDone, onPdf }) {
  const [form, setForm] = useState({
    payment_concept: "Anticipo 50%",
    amount: project?.budget_labor ? Number(project.budget_labor) : "",
    iva_rate: 0,
    payment_method: "Transferencia",
    status: "pagado",
    saldo_pendiente: 0,
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function generar() {
    if (!form.amount || Number(form.amount) <= 0) { alert("Ingresa el monto"); return; }
    setSaving(true);
    try {
      const r = await base44.functions.invoke("generarRecibo", {
        project_id: projectId,
        payment_concept: form.payment_concept,
        amount: Number(form.amount),
        iva_rate: Number(form.iva_rate),
        payment_method: form.payment_method,
        status: form.status,
        saldo_pendiente: Number(form.saldo_pendiente) || 0,
        notes: form.notes,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      onDone?.();
      onPdf?.(d.html, d.file_name);
      onClose?.();
    } catch (e) {
      alert("No se pudo generar el recibo: " + (e?.message || e));
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="font-bold" style={{ color: BID_NAVY }}>Generar recibo de pago</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100"><X className="w-5 h-5 text-gray-400" /></button>
        </div>
        <div className="px-5 py-4 space-y-3 max-h-[70vh] overflow-auto">
          <Field label="Concepto">
            <select className={INPUT} value={form.payment_concept} onChange={(e) => set("payment_concept", e.target.value)}>
              <option>Anticipo 50%</option>
              <option>Saldo final</option>
              <option>Abono</option>
              <option>Pago total</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Monto (MXN)">
              <input type="number" className={INPUT} value={form.amount} onChange={(e) => set("amount", e.target.value)} />
            </Field>
            <Field label="IVA (%)">
              <select className={INPUT} value={form.iva_rate} onChange={(e) => set("iva_rate", Number(e.target.value))}>
                <option value={0}>0% (servicios)</option>
                <option value={16}>16% (obra)</option>
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Forma de pago">
              <select className={INPUT} value={form.payment_method} onChange={(e) => set("payment_method", e.target.value)}>
                <option>Transferencia</option>
                <option>Efectivo</option>
                <option>Tarjeta</option>
                <option>Depósito</option>
              </select>
            </Field>
            <Field label="Estado">
              <select className={INPUT} value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="pagado">Pagado</option>
                <option value="parcial">Parcial (con saldo)</option>
              </select>
            </Field>
          </div>
          {form.status === "parcial" && (
            <Field label="Saldo pendiente (MXN)">
              <input type="number" className={INPUT} value={form.saldo_pendiente} onChange={(e) => set("saldo_pendiente", e.target.value)} />
            </Field>
          )}
          <Field label="Notas">
            <textarea className={INPUT} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Referencia, observaciones..." />
          </Field>
        </div>
        <div className="px-5 py-4 border-t border-gray-100 flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-gray-500 border border-gray-200">Cancelar</button>
          <button onClick={generar} disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold disabled:opacity-50"
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Generar
          </button>
        </div>
      </div>
    </div>
  );
}

const Field = ({ label, children }) => (
  <div>
    <label className="block text-xs font-semibold text-gray-500 mb-1">{label}</label>
    {children}
  </div>
);
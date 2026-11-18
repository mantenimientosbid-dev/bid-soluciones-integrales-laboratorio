import React, { useState } from "react";
import { CreditCard, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from "@/api/base44Client";

// Modal para que el admin registre un pago por transferencia/SPEI/efectivo.
// Usa la misma fuente de verdad (entidad Pago) → derivarEstadoPago actualiza la orden/cotización.
export default function RegistrarPagoTransferModal({ order, onClose, onDone }) {
  const [concepto, setConcepto] = useState("pago_total");
  const [monto, setMonto] = useState(order?.total_price ? String(order.total_price) : "");
  const [metodo, setMetodo] = useState("transferencia");
  const [referencia, setReferencia] = useState("");
  const [notas, setNotas] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!order) return null;

  const submit = async () => {
    setError("");
    const montoNum = Number(monto);
    if (!montoNum || montoNum <= 0) { setError("Ingresa un monto válido."); return; }
    if (!order.client_email) { setError("La orden no tiene email de cliente."); return; }
    setSaving(true);
    try {
      await base44.functions.invoke("registrarPagoAdmin", {
        order_id: order.id || "",
        cotizacion_id: order.cotizacion_id || "",
        client_email: order.client_email,
        concepto,
        monto: montoNum,
        metodo,
        referencia: referencia || undefined,
        notas: notas || undefined,
      });
      onDone?.();
      onClose?.();
    } catch (e) {
      setError(e?.message || "No se pudo registrar el pago.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!order} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="w-4 h-4" style={{ color: "#013144" }} />
            Registrar pago (transferencia)
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-1">
          <div className="text-xs text-gray-500 bg-gray-50 rounded-xl p-2.5">
            <span className="font-semibold text-gray-700">{order.client_name || "—"}</span>
            {order.total_price ? ` · $${Number(order.total_price).toLocaleString("es-MX")} MXN` : ""}
          </div>

          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Concepto</Label>
            <Select value={concepto} onValueChange={setConcepto}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pago_total">Pago total</SelectItem>
                <SelectItem value="anticipo">Anticipo (50%)</SelectItem>
                <SelectItem value="saldo">Saldo final</SelectItem>
                <SelectItem value="abono">Abono parcial</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Monto (MXN)</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-sm">$</span>
              <Input type="number" className="rounded-xl pl-7" value={monto} onChange={e => setMonto(e.target.value)} min={0} placeholder="0" />
            </div>
          </div>

          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Método</Label>
            <Select value={metodo} onValueChange={setMetodo}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="transferencia">Transferencia / SPEI</SelectItem>
                <SelectItem value="efectivo">Efectivo</SelectItem>
                <SelectItem value="otro">Otro</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Referencia (opcional)</Label>
            <Input className="rounded-xl" value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="Clave de rastreo, folio, etc." />
          </div>

          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Notas (opcional)</Label>
            <Input className="rounded-xl" value={notas} onChange={e => setNotas(e.target.value)} placeholder="Comentario interno" />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            onClick={submit}
            disabled={saving}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40 flex items-center justify-center gap-2"
            style={{ backgroundColor: "#013144" }}
          >
            {saving ? "Registrando..." : (<><CheckCircle2 className="w-4 h-4" /> Confirmar pago</>)}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
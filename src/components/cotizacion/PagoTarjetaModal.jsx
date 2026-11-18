import React, { useState } from "react";
import { X, CheckCircle2, Loader2 } from "lucide-react";
import StripePaymentForm from "../StripePaymentForm";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}

// Modal reutilizable para pagar anticipo o saldo con tarjeta.
// REUSA StripePaymentForm + createPaymentIntent (mismo mecanismo que BookService).
// El monto lo calcula el servidor (createPaymentIntent ignora el amount del navegador
// cuando recibe cotizacion_id + concepto=anticipo/saldo).
export default function PagoTarjetaModal({
  cotizacion_id,
  concepto, // "anticipo" | "saldo"
  amountDisplay, // solo para mostrar (el real lo calcula el servidor)
  order_id,
  clientEmail,
  folio,
  onClose,
  onSuccess,
}) {
  const [done, setDone] = useState(false);

  const conceptoLabel = concepto === "anticipo" ? "Anticipo (50%)" : "Saldo restante";

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center overflow-auto p-3">
      <div className="bg-white w-full max-w-md rounded-2xl mt-4 mb-4 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 rounded-t-2xl" style={{ background: BID_NAVY }}>
          <h3 className="text-white font-bold text-sm">
            Pagar {conceptoLabel.toLowerCase()} con tarjeta
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {done ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center" style={{ background: "#DCFCE7" }}>
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
            <h4 className="font-extrabold" style={{ color: BID_NAVY }}>¡Pago procesado!</h4>
            <p className="text-sm text-gray-500">
              Tu {conceptoLabel.toLowerCase()} de <strong>{formatMXN(amountDisplay)} MXN</strong>
              {folio ? ` (cotización ${folio})` : ""} se procesó correctamente.
              {" "}La confirmación puede tardar unos segundos en reflejarse.
            </p>
            <button
              onClick={() => { if (onSuccess) onSuccess(); if (onClose) onClose(); }}
              className="w-full py-3 rounded-xl text-sm font-bold"
              style={{ background: BID_NAVY, color: BID_GOLD, minHeight: 48 }}
            >
              Listo
            </button>
          </div>
        ) : (
          <div className="p-5">
            <div className="rounded-xl p-3 mb-4" style={{ background: "#EAF1F6" }}>
              <p className="text-xs text-gray-500">{conceptoLabel}</p>
              <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>
                {formatMXN(amountDisplay)} <span className="text-base">MXN</span>
              </p>
              {folio && <p className="text-xs text-gray-400 mt-1">Cotización {folio}</p>}
            </div>
            <StripePaymentForm
              totalPrice={amountDisplay}
              selectedServices={[]}
              concepto={concepto}
              cotizacion_id={cotizacion_id}
              order_id={order_id}
              clientEmail={clientEmail}
              hideDiscount
              onSuccess={() => setDone(true)}
              onBack={onClose}
            />
          </div>
        )}
      </div>
    </div>
  );
}
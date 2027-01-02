import React, { useState, useEffect } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Shield, Loader2, Tag, Check, X } from "lucide-react";
import { base44 } from "@/api/base44Client";

// ─── Discount Code Section ───────────────────────────────────────────────────
function DiscountCodeInput({ orderAmount, onDiscountApplied }) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [applied, setApplied] = useState(null);

  const handleApply = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    const res = await base44.functions.invoke("validateDiscountCode", {
      code: code.trim(),
      order_amount: orderAmount,
    });
    const data = res.data;
    if (data.valid) {
      setApplied(data);
      onDiscountApplied({ ...data, code: code.trim().toUpperCase() });
    } else {
      setError(data.error || "Código inválido");
    }
    setLoading(false);
  };

  const handleRemove = () => {
    setApplied(null);
    setCode("");
    setError(null);
    onDiscountApplied(null);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-4">
      <p className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
        <Tag className="w-4 h-4 text-[#1E3A8A]" /> Código de descuento
      </p>
      {applied ? (
        <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-green-600" />
            <div>
              <p className="text-sm font-bold text-green-700">{applied.description}</p>
              <p className="text-xs text-green-600">
                Ahorras ${applied.discount_amount.toLocaleString()} MXN
              </p>
            </div>
          </div>
          <button onClick={handleRemove} className="p-1 hover:bg-green-100 rounded-lg">
            <X className="w-4 h-4 text-green-600" />
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Input
            placeholder="CÓDIGO"
            value={code}
            onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(null); }}
            onKeyDown={(e) => e.key === "Enter" && handleApply()}
            className="h-11 rounded-xl flex-1 font-mono tracking-widest text-sm"
          />
          <Button
            type="button"
            onClick={handleApply}
            disabled={loading || !code.trim()}
            className="h-11 px-5 bg-[#1E3A8A] hover:bg-[#1E2A5A] text-white rounded-xl"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Aplicar"}
          </Button>
        </div>
      )}
      {error && (
        <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
          <X className="w-3 h-3" /> {error}
        </p>
      )}
    </div>
  );
}

// ─── Free Order Confirm ──────────────────────────────────────────────────────
function FreeOrderConfirm({ onSuccess, onBack, loading, setLoading, discountCode }) {
  const handleConfirm = () => {
    setLoading(true);
    // No payment needed — create order directly with a free intent ID.
    // Pasamos discountCode (con .code) para que el backend sepa si es cupón de prueba.
    onSuccess("free_" + Date.now(), discountCode);
  };

  return (
    <div className="bg-white rounded-2xl border border-green-200 p-5 mb-4 text-center">
      <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
        <Check className="w-7 h-7 text-green-600" />
      </div>
      <p className="font-bold text-[#0A1628] text-lg mb-1">¡100% de descuento aplicado!</p>
      <p className="text-sm text-gray-500 mb-5">No se requiere tarjeta para este pedido.</p>
      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onBack} disabled={loading} className="flex-1 h-12 rounded-2xl">Atrás</Button>
        <Button type="button" onClick={handleConfirm} disabled={loading} className="flex-[2] h-12 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-semibold">
          {loading ? <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Procesando...</span> : "Confirmar pedido gratis"}
        </Button>
      </div>
    </div>
  );
}

// ─── Checkout Form ────────────────────────────────────────────────────────────
function CheckoutForm({ totalPrice, discountCode, onSuccess, onBack }) {
  const stripe = useStripe();
  const elements = useElements();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const discountAmount = discountCode?.discount_amount || 0;
  const finalPrice = Math.max(0, totalPrice - discountAmount);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setLoading(true);
    setError(null);

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setError(submitError.message);
      setLoading(false);
      return;
    }

    const { error: confirmError, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
    });

    if (confirmError) {
      setError(confirmError.message);
      setLoading(false);
    } else if (paymentIntent && paymentIntent.status === "succeeded") {
      onSuccess(paymentIntent.id, discountCode);
    } else {
      setError("Pago no completado. Intenta de nuevo.");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-4">
        <PaymentElement options={{ layout: "tabs" }} />
      </div>

      {discountCode && (
        <div className="bg-[#EFF4FF] border border-[#1E3A8A]/20 rounded-xl px-4 py-3 mb-4 flex justify-between text-sm">
          <span className="text-[#1E3A8A] font-medium">Total con descuento</span>
          <div className="text-right">
            <span className="line-through text-gray-400 text-xs mr-2">${totalPrice.toLocaleString()} MXN</span>
            <span className="font-bold text-[#1E3A8A]">${finalPrice.toLocaleString()} MXN</span>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">
          {error}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-gray-500 mb-6">
        <Shield className="w-4 h-4 text-green-500 flex-shrink-0" />
        <span>Pago seguro con cifrado SSL. Garantía de satisfacción en todos nuestros servicios.</span>
      </div>

      <div className="flex gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={loading}
          className="h-13 rounded-2xl flex-1"
        >
          Atrás
        </Button>
        <Button
          type="submit"
          disabled={!stripe || loading}
          className="h-13 bg-[#1E3A8A] hover:bg-[#1E2A5A] text-white rounded-2xl font-semibold flex-[2]"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Procesando...
            </span>
          ) : (
            `Pagar $${finalPrice.toLocaleString()} MXN`
          )}
        </Button>
      </div>
    </form>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────
export default function StripePaymentForm({ totalPrice, selectedServices, onSuccess, onBack, concepto, cotizacion_id, order_id, clientEmail, hideDiscount = false }) {
  const [stripePromise, setStripePromise] = useState(null);
  const [clientSecret, setClientSecret] = useState(null);
  const [loadingIntent, setLoadingIntent] = useState(true);
  const [intentError, setIntentError] = useState(null);
  const [discountCode, setDiscountCode] = useState(null);
  const [intentAttempt, setIntentAttempt] = useState(0);
  const [initializedRequest, setInitializedRequest] = useState(null);
  const paymentRequest = JSON.stringify({
    amount: totalPrice,
    services: selectedServices?.map(s => ({ id: s.id, name: s.name })) || [],
    concepto: concepto || "pago_total",
    cotizacion_id: cotizacion_id || "",
    order_id: order_id || "",
    client_email: clientEmail || "",
  });

  useEffect(() => {
    let active = true;
    const initPayment = async () => {
      setLoadingIntent(true);
      setIntentError(null);
      setClientSecret(null);
      setDiscountCode(null);
      try {
        const res = await base44.functions.invoke("createPaymentIntent", JSON.parse(paymentRequest));
        if (!active) return;
        const { clientSecret, publishableKey, error } = res?.data || {};
        const stripeKey = publishableKey || import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
        if (error || !clientSecret || !stripeKey) {
          setIntentError(error || "No se pudo preparar el pago. Vuelve a intentarlo.");
          return;
        }
        setStripePromise(loadStripe(stripeKey));
        setClientSecret(clientSecret);
      } catch {
        if (active) setIntentError("No pudimos conectar con el servicio de pago. Revisa tu conexión y vuelve a intentarlo.");
      } finally {
        if (active) {
          setInitializedRequest(paymentRequest);
          setLoadingIntent(false);
        }
      }
    };

    initPayment();
    return () => { active = false; };
  }, [paymentRequest, intentAttempt]);

  if (loadingIntent || initializedRequest !== paymentRequest) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-3">
        <Loader2 aria-hidden="true" className="w-8 h-8 animate-spin text-[#1E3A8A]" />
        <p role="status" className="text-sm text-gray-500">Preparando pago seguro...</p>
        <Button type="button" variant="outline" onClick={onBack} disabled={Boolean(discountCode)}>Volver</Button>
      </div>
    );
  }

  if (intentError) {
    return (
      <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-5 mb-4">
        <p className="font-semibold mb-1">Error al inicializar el pago</p>
        <p className="text-sm">{intentError}</p>
        <div className="flex flex-wrap gap-3 mt-4">
          <Button type="button" variant="outline" onClick={onBack}>Volver</Button>
          <Button type="button" onClick={() => setIntentAttempt(attempt => attempt + 1)}>Reintentar pago</Button>
        </div>
      </div>
    );
  }

  const discountAmount = discountCode?.discount_amount || 0;
  const finalPrice = Math.max(0, totalPrice - discountAmount);

  // If 100% discount — skip Stripe entirely
  if (discountCode && finalPrice === 0) {
    return (
      <>
        {!hideDiscount && <DiscountCodeInput orderAmount={totalPrice} onDiscountApplied={setDiscountCode} />}
        <FreeOrderConfirm onSuccess={onSuccess} onBack={onBack} loading={loadingIntent} setLoading={setLoadingIntent} discountCode={discountCode} />
      </>
    );
  }

  return (
    <Elements
      key={clientSecret}
      stripe={stripePromise}
      options={{
        clientSecret,
        appearance: {
          theme: "stripe",
          variables: {
            colorPrimary: "#1E3A8A",
            borderRadius: "12px",
            fontFamily: "Montserrat, sans-serif",
          },
        },
      }}
    >
      {!hideDiscount && (
        <DiscountCodeInput
          orderAmount={totalPrice}
          onDiscountApplied={setDiscountCode}
        />
      )}
      <CheckoutForm
        totalPrice={totalPrice}
        discountCode={discountCode}
        onSuccess={onSuccess}
        onBack={onBack}
      />
    </Elements>
  );
}

import React, { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import BookService from "@/pages/BookService";
import StripePaymentForm from "@/components/StripePaymentForm";

const api = vi.hoisted(() => ({ createOrder: vi.fn(), createPayment: vi.fn(), me: vi.fn() }));
vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: {
      me: () => api.me(),
      updateMe: async () => ({}),
    },
    entities: Object.fromEntries(["Service", "ServiceCategory", "Property", "Paquete"].map(name => [name, { filter: async () => [] }])),
    functions: { invoke: (name, payload) => {
      if (name === "crearOrdenPendientePago") return api.createOrder(payload);
      if (name === "createPaymentIntent") return api.createPayment(payload);
      if (name === "getMapsConfig") return Promise.resolve({ data: { apiKey: null } });
      throw new Error(`Unexpected function: ${name}`);
    } },
  },
}));
// Only Stripe's remote iframe/SDK are replaced; the booking page and payment form run together.
vi.mock("@stripe/stripe-js", () => ({ loadStripe: async () => ({}) }));
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }) => children,
  PaymentElement: () => <div aria-label="Tarjeta" />,
  useStripe: () => ({}),
  useElements: () => ({}),
}));

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const paymentResult = { data: { clientSecret: "pi_test_secret", publishableKey: "pk_test_mock", paymentIntentId: "pi_test", amount: 450 } };
const orderResult = id => ({ data: { order_id: id, payment_status: "pendiente" } });
const payButton = () => screen.queryByRole("button", { name: /^Pagar \$/ });
const goBack = () => fireEvent.click(screen.getByRole("button", { name: /^(Atrás|Editar datos)$/ }));
const continueBooking = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

async function openBooking() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  let view;
  await act(async () => {
    view = render(<StrictMode><QueryClientProvider client={client}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><BookService /></MemoryRouter>
    </QueryClientProvider></StrictMode>);
  });
  return view;
}

async function openCheckout() {
  const view = await openBooking();
  continueBooking();
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: "2099-12-20" } });
  fireEvent.click(screen.getByRole("button", { name: "10:00" }));
  fireEvent.change(screen.getByPlaceholderText("Escribe tu dirección completa"), { target: { value: "Calle Uno 10, Querétaro" } });
  continueBooking();
  return view;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.me.mockReset().mockResolvedValue({ id: "client-1", email: "client@example.test", phone: "4421234567", whatsapp: "4421234567" });
  api.createOrder.mockReset().mockResolvedValue(orderResult("order-1"));
  api.createPayment.mockReset().mockResolvedValue(paymentResult);
  window.history.replaceState({}, "", "/BookService?homescan=1");
  sessionStorage.clear();
  sessionStorage.setItem("homescan_cart", JSON.stringify([{
    id: "service-1", name: "Instalar cortinero", client_price: 450, internal_tokens: 2, estimated_duration_minutes: 60,
  }]));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("booking → payment", () => {
  it.each([true, false])("requires a service before advancing, authenticated=%s", async authenticated => {
    window.history.replaceState({}, "", "/BookService");
    sessionStorage.clear();
    if (!authenticated) api.me.mockRejectedValue(new Error("Not authenticated"));
    await openBooking();
    const next = screen.getByRole("button", { name: "Continuar" });
    expect(next.disabled).toBe(true);
    fireEvent.click(next);
    expect(screen.getByRole("link", { name: "Elegir un servicio" }).getAttribute("href")).toBe("/ServiceCatalog");
    expect(screen.queryByText("Total a pagar")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Fecha y dirección" })).toBeNull();
    expect(sessionStorage.getItem("booking_cart")).toBeNull();
    expect(api.createOrder).not.toHaveBeenCalled();
    expect(api.createPayment).not.toHaveBeenCalled();
  });

  it("waits for the order before requesting a payment, including in Strict Mode", async () => {
    const order = deferred();
    api.createOrder.mockReturnValue(order.promise);
    await openCheckout();
    expect(api.createOrder).toHaveBeenCalledTimes(1);
    expect(api.createPayment).not.toHaveBeenCalled();
    expect(payButton()).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
    await act(async () => order.resolve(orderResult("order-ready")));
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createPayment.mock.calls.every(([p]) => p.order_id === "order-ready")).toBe(true);
  });

  it("blocks payment after an order error and allows an explicit retry", async () => {
    api.createOrder.mockRejectedValueOnce(new Error("Network unavailable"));
    await openCheckout();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(api.createPayment).not.toHaveBeenCalled();
    expect(payButton()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Reintentar/ }));
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createOrder).toHaveBeenCalledTimes(2);
    expect(api.createPayment.mock.calls.every(([p]) => p.order_id === "order-1")).toBe(true);
  });

  it.each([{}, { order_id: "   " }, { order_id: 42 }])("rejects an invalid order response: %j", async data => {
    api.createOrder.mockResolvedValue({ data });
    await openCheckout();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(api.createPayment).not.toHaveBeenCalled();
  });

  it("reuses the order when going back without changing the booking", async () => {
    await openCheckout();
    await waitFor(() => expect(payButton()).not.toBeNull());
    goBack();
    continueBooking();
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createOrder).toHaveBeenCalledTimes(1);
    expect(api.createPayment.mock.calls.every(([p]) => p.order_id === "order-1")).toBe(true);
  });

  it("creates a matching order when address, schedule or notes change at the same price", async () => {
    api.createOrder.mockResolvedValueOnce(orderResult("old-order")).mockResolvedValueOnce(orderResult("edited-order"));
    await openCheckout();
    await waitFor(() => expect(payButton()).not.toBeNull());
    goBack();
    fireEvent.change(screen.getByPlaceholderText("Escribe tu dirección completa"), { target: { value: "Calle Dos 20, Querétaro" } });
    fireEvent.click(screen.getByRole("button", { name: "12:00" }));
    fireEvent.change(screen.getByPlaceholderText("Indicaciones adicionales para el técnico..."), { target: { value: "Segundo piso" } });
    continueBooking();
    await waitFor(() => expect(api.createPayment).toHaveBeenLastCalledWith(expect.objectContaining({ order_id: "edited-order", amount: 450 })));
    expect(api.createOrder).toHaveBeenLastCalledWith(expect.objectContaining({ service_address: "Calle Dos 20, Querétaro", service_time: "12:00", notes: "Segundo piso" }));
  });

  it("ignores a delayed response for the booking that the customer has edited", async () => {
    const oldOrder = deferred(), newOrder = deferred();
    api.createOrder.mockReturnValueOnce(oldOrder.promise).mockReturnValueOnce(newOrder.promise);
    await openCheckout();
    goBack();
    fireEvent.change(screen.getByPlaceholderText("Indicaciones adicionales para el técnico..."), { target: { value: "Entrada nueva" } });
    continueBooking();
    await act(async () => oldOrder.resolve(orderResult("old-order")));
    expect(api.createPayment).not.toHaveBeenCalled();
    await act(async () => newOrder.resolve(orderResult("current-order")));
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createPayment.mock.calls.every(([p]) => p.order_id === "current-order")).toBe(true);
  });

  it("reuses an in-flight order when returning without edits", async () => {
    const order = deferred();
    api.createOrder.mockReturnValue(order.promise);
    await openCheckout();
    goBack();
    continueBooking();
    expect(api.createOrder).toHaveBeenCalledTimes(1);
    await act(async () => order.resolve(orderResult("same-order")));
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createPayment.mock.calls.every(([p]) => p.order_id === "same-order")).toBe(true);
  });
});

describe("payment initialization", () => {
  it("shows a recoverable error when the payment service rejects the request", async () => {
    api.createPayment.mockRejectedValueOnce(new Error("Network unavailable"));
    render(<StripePaymentForm totalPrice={450} selectedServices={[]} order_id="order-1" onBack={() => {}} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(payButton()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Reintentar/ }));
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createPayment).toHaveBeenCalledTimes(2);
  });

  it("ignores a late payment response after changing orders at the same price", async () => {
    const oldPayment = deferred(), newPayment = deferred();
    api.createPayment.mockReturnValueOnce(oldPayment.promise).mockReturnValueOnce(newPayment.promise);
    const view = render(<StripePaymentForm totalPrice={450} selectedServices={[]} order_id="old-order" onBack={() => {}} />);
    view.rerender(<StripePaymentForm totalPrice={450} selectedServices={[]} order_id="new-order" onBack={() => {}} />);
    expect(api.createPayment).toHaveBeenLastCalledWith(expect.objectContaining({ order_id: "new-order" }));
    await act(async () => oldPayment.resolve(paymentResult));
    expect(payButton()).toBeNull();
    await act(async () => newPayment.resolve(paymentResult));
    await waitFor(() => expect(payButton()).not.toBeNull());
  });

  it("keeps quotation deposits working without a directly supplied order ID", async () => {
    render(<StripePaymentForm totalPrice={225} selectedServices={[]} cotizacion_id="quote-1" concepto="anticipo" hideDiscount onBack={() => {}} />);
    await waitFor(() => expect(payButton()).not.toBeNull());
    expect(api.createPayment).toHaveBeenCalledWith(expect.objectContaining({ cotizacion_id: "quote-1", concepto: "anticipo", amount: 225 }));
  });
});

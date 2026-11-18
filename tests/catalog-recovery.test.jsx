import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ServiceCatalog from "@/pages/ServiceCatalog";

const api = vi.hoisted(() => ({ services: vi.fn() }));
vi.mock("@/api/base44Client", () => ({
  base44: { entities: {
    Service: { filter: () => api.services() },
    ServiceCategory: { list: async () => [{ id: "cat-1", name: "Instalaciones" }] },
  } },
}));

const service = { id: "service-1", name: "Instalar cortinero", category_name: "Instalaciones", client_price: 450, estimated_duration_minutes: 60 };
function openCatalog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><ServiceCatalog /></MemoryRouter>
  </QueryClientProvider>);
}

beforeEach(() => {
  api.services.mockReset().mockResolvedValue([service]);
  window.history.replaceState({}, "", "/ServiceCatalog");
});
afterEach(() => cleanup());

describe("catalog recovery", () => {
  it("does not present a loading catalog as zero results", () => {
    api.services.mockReturnValue(new Promise(() => {}));
    openCatalog();
    expect(screen.getByRole("status").textContent).toContain("Cargando servicios");
    expect(screen.queryByText("0 servicios encontrados")).toBeNull();
  });

  it("distinguishes a failed request and recovers through retry", async () => {
    api.services.mockRejectedValueOnce(new Error("Network unavailable"));
    openCatalog();
    expect((await screen.findByRole("alert")).textContent).toContain("No pudimos cargar los servicios");
    expect(screen.queryByText("No se encontraron servicios")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByRole("heading", { name: service.name })).toBeTruthy();
    expect(api.services).toHaveBeenCalledTimes(2);
  });

  it("explains an empty catalog and offers a reload", async () => {
    api.services.mockResolvedValueOnce([]);
    openCatalog();
    expect(await screen.findByRole("heading", { name: "Aún no hay servicios disponibles" })).toBeTruthy();
    expect(screen.queryByText("Intenta con otra búsqueda o categoría")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Volver a cargar" }));
    expect(await screen.findByRole("heading", { name: service.name })).toBeTruthy();
  });

  it.each(["search", "category"])("clears a %s filter that has no matches", async mode => {
    if (mode === "category") window.history.replaceState({}, "", "/ServiceCatalog?category=Plomeria");
    openCatalog();
    if (mode === "search") {
      await screen.findByRole("heading", { name: service.name });
      fireEvent.change(screen.getByRole("textbox", { name: "Buscar servicio" }), { target: { value: "impermeabilizar" } });
    }
    expect(await screen.findByRole("heading", { name: "No se encontraron servicios" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver todos los servicios" }));
    expect(await screen.findByRole("heading", { name: service.name })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Buscar servicio" }).value).toBe("");
  });
});

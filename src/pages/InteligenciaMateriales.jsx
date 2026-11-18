import React, { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import AdminSidebar from "@/components/AdminSidebar";
import { Loader2, Search, TrendingUp, TrendingDown, Minus, Package, Building2, Calendar, Tag } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import { esPrecioVencido } from "@/lib/precioProveedorUtils";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

function StatCard({ label, value, sub, color }) {
  return (
    <div className="bg-white rounded-xl p-4 border" style={{ borderColor: "#E5E7EB" }}>
      <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-extrabold mt-1" style={{ color: color || BID_NAVY }}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

function TrendBadge({ trend }) {
  if (trend === "subio") return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }}><TrendingUp className="w-3.5 h-3.5" /> Subió</span>;
  if (trend === "bajo") return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}><TrendingDown className="w-3.5 h-3.5" /> Bajó</span>;
  return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold" style={{ backgroundColor: "#F1F5F9", color: "#475569" }}><Minus className="w-3.5 h-3.5" /> Estable</span>;
}

function OrigenBadge({ source }) {
  if (source === "compra") return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Compra real</span>;
  if (source === "op_material") return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>Proyecto</span>;
  if (source === "lista_proveedor") return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY }}>Lista proveedor</span>;
  return <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#F1F5F9", color: "#64748B" }}>{source}</span>;
}

export default function InteligenciaMateriales() {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const [debounced, setDebounced] = useState("");
  const [showSugg, setShowSugg] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const h = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setShowSugg(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const { data: sugg = [] } = useQuery({
    queryKey: ["mat-intel-sugg", debounced],
    queryFn: () => base44.functions.invoke("getMaterialInteligencia", { query: debounced }),
    enabled: !!debounced && !selected,
  });
  const suggestions = (sugg?.data ?? sugg)?.suggestions || [];

  const { data: fichaRaw, isLoading } = useQuery({
    queryKey: ["mat-intel", selected],
    queryFn: () => base44.functions.invoke("getMaterialInteligencia", { material_name: selected }),
    enabled: !!selected,
  });
  const ficha = (fichaRaw?.data ?? fichaRaw) || null;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 p-4 sm:p-6 overflow-auto">
        <div className="mb-5">
          <h1 className="text-2xl font-extrabold flex items-center gap-2" style={{ color: BID_NAVY }}>
            <Package className="w-6 h-6" /> Inteligencia de Materiales
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Historial real de compras por material, comparativa de proveedores y tendencia. Reusa Compras, Inventario y OpMaterial.
          </p>
        </div>

        {/* Buscador */}
        <div className="relative max-w-xl mb-5" ref={boxRef}>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setSelected(""); setShowSugg(true); }}
              onFocus={() => setShowSugg(true)}
              placeholder="Busca un material por nombre..."
              className="w-full pl-9 pr-3 py-3 rounded-xl border bg-white text-sm outline-none focus:ring-2 focus:ring-yellow-300"
              style={{ borderColor: "#E5E7EB" }}
            />
          </div>
          {showSugg && suggestions.length > 0 && (
            <div className="absolute z-20 mt-1 w-full bg-white rounded-xl border shadow-lg max-h-72 overflow-y-auto" style={{ borderColor: "#E5E7EB" }}>
              {suggestions.map((s) => (
                <button
                  key={s.name}
                  onClick={() => { setSelected(s.name); setQ(s.name); setShowSugg(false); }}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 border-b last:border-0"
                  style={{ borderColor: "#F1F5F9" }}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {!selected && (
          <div className="bg-white rounded-xl p-10 text-center text-gray-400 border" style={{ borderColor: "#E5E7EB" }}>
            <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
            Busca un material para ver su historial de compras, comparativa de proveedores y tendencia.
          </div>
        )}

        {selected && isLoading && (
          <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} /></div>
        )}

        {selected && ficha && !isLoading && (
          <div className="space-y-5">
            {ficha.error ? (
              <div className="bg-white rounded-xl p-6 text-red-500 border" style={{ borderColor: "#E5E7EB" }}>{ficha.error}</div>
            ) : (
              <>
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-lg font-extrabold" style={{ color: BID_NAVY }}>{ficha.material_name}</h2>
                  {ficha.stats && <TrendBadge trend={ficha.trend} />}
                  {ficha.inventory && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: "#FFF3D0", color: "#946800" }}>
                      <Package className="w-3 h-3" /> En inventario · {money(ficha.inventory.cost_unit)} / {ficha.inventory.unit || "pza"}
                    </span>
                  )}
                </div>

                {/* Stats */}
                {ficha.stats ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <StatCard label="Último precio" value={money(ficha.stats.last)}
                      sub={ficha.stats.last_date ? `${formatearFecha(ficha.stats.last_date)} · ${ficha.stats.last_supplier || "—"}` : ""} color="#15803D" />
                    <StatCard label="Promedio" value={money(ficha.stats.avg)} sub={`${ficha.stats.count} compras`} />
                    <StatCard label="Mínimo" value={money(ficha.stats.min)} />
                    <StatCard label="Máximo" value={money(ficha.stats.max)} />
                  </div>
                ) : (
                  <div className="bg-white rounded-xl p-6 text-center text-gray-400 border" style={{ borderColor: "#E5E7EB" }}>
                    Sin historial de compras registrado. {ficha.inventory ? "Se muestra el costo de inventario." : "BIDAI estimará el precio."}
                  </div>
                )}

                {/* Proveedores */}
                {ficha.suppliers && ficha.suppliers.length > 0 && (
                  <div className="bg-white rounded-xl border" style={{ borderColor: "#E5E7EB" }}>
                    <div className="px-4 py-3 border-b" style={{ borderColor: "#E5E7EB" }}>
                      <p className="text-sm font-bold flex items-center gap-2" style={{ color: BID_NAVY }}>
                        <Building2 className="w-4 h-4" /> Comparativa de proveedores
                      </p>
                      {ficha.mostFrequent && <p className="text-xs text-gray-400 mt-0.5">Más frecuente: <b>{ficha.mostFrequent}</b>{ficha.cheapest && ficha.cheapest !== ficha.mostFrequent ? ` · más barato: ${ficha.cheapest}` : ""}</p>}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-gray-400 text-left" style={{ backgroundColor: "#F8FAFC" }}>
                            <th className="px-4 py-2 font-medium">Proveedor</th>
                            <th className="px-4 py-2 font-medium text-right">Compras</th>
                            <th className="px-4 py-2 font-medium text-right">Último precio</th>
                            <th className="px-4 py-2 font-medium text-right">Promedio</th>
                            <th className="px-4 py-2 font-medium text-right">Última fecha</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ficha.suppliers.map((s) => (
                            <tr key={s.supplier} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                              <td className="px-4 py-2.5 font-semibold" style={{ color: BID_NAVY }}>
                                {s.supplier}
                                {s.supplier === ficha.cheapest && <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Más barato</span>}
                              </td>
                              <td className="px-4 py-2.5 text-right">{s.count}</td>
                              <td className="px-4 py-2.5 text-right font-bold">{money(s.last_price)}</td>
                              <td className="px-4 py-2.5 text-right text-gray-600">{money(s.avg)}</td>
                              <td className="px-4 py-2.5 text-right text-gray-500">{s.last_date ? formatearFecha(s.last_date) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Precios de proveedor (listas importadas) */}
                {ficha.precios_proveedor && ficha.precios_proveedor.length > 0 && (
                  <div className="bg-white rounded-xl border" style={{ borderColor: "#E5E7EB" }}>
                    <div className="px-4 py-3 border-b" style={{ borderColor: "#E5E7EB" }}>
                      <p className="text-sm font-bold flex items-center gap-2" style={{ color: BID_NAVY }}>
                        <Tag className="w-4 h-4" /> Precios de proveedor (listas importadas)
                      </p>
                      {ficha.proveedor_mas_barato && <p className="text-xs text-gray-400 mt-0.5">Más barato: <b>{ficha.proveedor_mas_barato.supplier_name}</b> · {money(ficha.proveedor_mas_barato.price)}</p>}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-gray-400 text-left" style={{ backgroundColor: "#F8FAFC" }}>
                            <th className="px-4 py-2 font-medium">Proveedor</th>
                            <th className="px-4 py-2 font-medium text-right">Precio</th>
                            <th className="px-4 py-2 font-medium">Vigencia</th>
                            <th className="px-4 py-2 font-medium">Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ficha.precios_proveedor.map((p, i) => {
                            const esBarato = ficha.proveedor_mas_barato && p.supplier_id === ficha.proveedor_mas_barato.supplier_id && p.price === ficha.proveedor_mas_barato.price;
                            return (
                              <tr key={i} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                                <td className="px-4 py-2.5 font-semibold" style={{ color: BID_NAVY }}>
                                  {p.supplier_name || "—"}
                                  {esBarato && <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Más barato</span>}
                                </td>
                                <td className="px-4 py-2.5 text-right font-bold" style={{ color: "#15803D" }}>{money(p.price)}</td>
                                <td className="px-4 py-2.5 text-gray-600">{p.fecha_vigencia ? formatearFecha(p.fecha_vigencia) : "—"}</td>
                                <td className="px-4 py-2.5">
                                  {p.is_vigente ? (esPrecioVencido(p) ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }}>Vencido</span> : <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>Vigente</span>) : <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#F1F5F9", color: "#64748B" }}>Histórico</span>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Historial */}
                {ficha.entries && ficha.entries.length > 0 && (
                  <div className="bg-white rounded-xl border" style={{ borderColor: "#E5E7EB" }}>
                    <div className="px-4 py-3 border-b" style={{ borderColor: "#E5E7EB" }}>
                      <p className="text-sm font-bold flex items-center gap-2" style={{ color: BID_NAVY }}>
                        <Calendar className="w-4 h-4" /> Historial de compras
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-gray-400 text-left" style={{ backgroundColor: "#F8FAFC" }}>
                            <th className="px-4 py-2 font-medium">Fecha</th>
                            <th className="px-4 py-2 font-medium">Proveedor</th>
                            <th className="px-4 py-2 font-medium text-right">Precio unit.</th>
                            <th className="px-4 py-2 font-medium text-right">Cantidad</th>
                            <th className="px-4 py-2 font-medium">Proyecto</th>
                            <th className="px-4 py-2 font-medium">Origen</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ficha.entries.map((e, i) => (
                            <tr key={i} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                              <td className="px-4 py-2.5 text-gray-600">{e.date ? formatearFecha(e.date) : "—"}</td>
                              <td className="px-4 py-2.5 font-medium">{e.supplier || "—"}</td>
                              <td className="px-4 py-2.5 text-right font-bold" style={{ color: "#15803D" }}>{money(e.price)}</td>
                              <td className="px-4 py-2.5 text-right text-gray-600">{e.quantity}</td>
                              <td className="px-4 py-2.5 text-gray-600 truncate max-w-[180px]">{e.project || "—"}</td>
                              <td className="px-4 py-2.5"><OrigenBadge source={e.source} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <p className="text-xs text-gray-400 flex items-center gap-1">
                  <Package className="w-3 h-3" /> Precios <b className="text-green-600 mx-1">reales</b> (histórico/inventario) vs <b className="text-amber-600 mx-1">estimados por IA</b> se distinguen siempre en BIDAI.
                </p>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
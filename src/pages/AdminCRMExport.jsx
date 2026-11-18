import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Search, Download, MessageCircle } from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";

// ── Score calculation ─────────────────────────────────────────────────────────
function calcScore(client) {
  let score = 0;
  const days = client.days_since_last_order;

  // Recencia 30pts
  if (days < 7) score += 30;
  else if (days < 30) score += 20;
  else if (days < 90) score += 10;

  // Frecuencia 25pts
  const orders = client.total_orders;
  if (orders >= 5) score += 25;
  else if (orders >= 3) score += 15;
  else if (orders >= 2) score += 8;
  else if (orders >= 1) score += 3;

  // Gasto 25pts
  const spent = client.total_spent;
  if (spent > 3000) score += 25;
  else if (spent > 1500) score += 15;
  else if (spent > 600) score += 8;
  else if (spent > 0) score += 3;

  // WhatsApp 10pts
  if (client.client_whatsapp) score += 10;

  // Rating 10pts
  if (client.has_rating) score += 10;

  return Math.min(score, 100);
}

function getTemp(score, total_orders) {
  if (total_orders >= 3) return { label: "Recurrente", emoji: "⭐", bg: "#FEF9C3", color: "#92400E", col: "recurrente" };
  if (score >= 70) return { label: "Caliente", emoji: "🔴", bg: "#FEE2E2", color: "#DC2626", col: "caliente" };
  if (score >= 40) return { label: "Tibio", emoji: "🟡", bg: "#FEF9C3", color: "#92400E", col: "tibio" };
  return { label: "Frío", emoji: "🔵", bg: "#DBEAFE", color: "#1D4ED8", col: "frio" };
}

// ── CSV Export ────────────────────────────────────────────────────────────────
function exportCSV(clients) {
  const headers = ["Nombre","Email","Teléfono","WhatsApp","Órdenes","Total Gastado","Última Orden","Días sin comprar","Score","Temperatura"];
  const rows = clients.map(c => [
    c.client_name || "", c.client_email || "", c.client_phone || "",
    c.client_whatsapp || "", c.total_orders || 0, c.total_spent || 0,
    c.last_order_date || "", c.days_since_last_order < 9999 ? c.days_since_last_order : "—",
    c.score || 0, c?.temp?.label || "Frío"
  ]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "crm_clientes.csv"; a.click();
  URL.revokeObjectURL(url);
}

// ── Client Card ───────────────────────────────────────────────────────────────
function ClientCard({ client }) {
  const { temp, score } = client;
  return (
    <div className="bg-white rounded-xl p-4 space-y-2 shadow-sm border border-gray-100 hover:shadow-md transition-all">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-gray-900 text-sm truncate">{client.client_name || "Sin nombre"}</p>
          <p className="text-xs text-gray-400 truncate">{client.client_email}</p>
        </div>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full shrink-0"
          style={{ backgroundColor: temp.bg, color: temp.color }}>
          {temp.emoji} {temp.label}
        </span>
      </div>
      <div className="text-xs text-gray-500 flex gap-3">
        <span>{client.total_orders} orden{client.total_orders !== 1 ? "es" : ""}</span>
        <span>•</span>
        <span>{client.last_order_date}</span>
      </div>
      <div className="flex items-center justify-between">
        <p className="text-sm font-extrabold" style={{ color: "#013144" }}>
          ${(client.total_spent || 0).toLocaleString()} MXN
        </p>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
          Score {score}
        </span>
      </div>
      {client.client_whatsapp && (
        <a
          href={`https://wa.me/${client.client_whatsapp.replace(/\D/g, "")}`}
          target="_blank" rel="noreferrer"
          className="flex items-center gap-1.5 text-xs font-semibold text-white px-3 py-1.5 rounded-lg w-full justify-center"
          style={{ backgroundColor: "#25D366" }}>
          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
        </a>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
const COLS = [
  { key: "recurrente", label: "Recurrente", emoji: "⭐", bg: "#FEF9C3", color: "#92400E" },
  { key: "caliente",   label: "Caliente",   emoji: "🔴", bg: "#FEE2E2", color: "#DC2626" },
  { key: "tibio",      label: "Tibio",      emoji: "🟡", bg: "#FFFBEB", color: "#B45309" },
  { key: "frio",       label: "Frío",       emoji: "🔵", bg: "#EFF6FF", color: "#1D4ED8" },
];

export default function AdminCRMExport() {
  const [search, setSearch] = useState("");

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["all-orders-crm"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 500),
  });

  // Build client map
  const clients = useMemo(() => {
    const today = new Date();
    const map = {};

    orders.forEach(o => {
      const email = o.client_email;
      if (!email) return;
      if (!map[email]) {
        map[email] = {
          client_email: email,
          client_name: null,
          client_phone: null,
          client_whatsapp: null,
          total_orders: 0,
          total_spent: 0,
          last_order_date: null,
          last_order_time: null,
          has_rating: false,
        };
      }
      const c = map[email];
      c.total_orders += 1;
      c.total_spent += o.total_price || 0;
      if (o.client_rating != null) c.has_rating = true;

      // Track most recent order for name/phone
      const oDate = o.service_date || "";
      if (!c.last_order_date || oDate > c.last_order_date) {
        c.last_order_date = oDate;
        c.client_name = o.client_name || c.client_name;
        c.client_phone = o.client_phone || c.client_phone;
        c.client_whatsapp = o.client_whatsapp || c.client_whatsapp;
      }
    });

    return Object.values(map).filter(Boolean).map(c => {
      const lastDate = c.last_order_date ? new Date(c.last_order_date + "T12:00:00") : null;
      const days_since = lastDate && !isNaN(lastDate)
        ? Math.floor((today - lastDate) / (1000 * 60 * 60 * 24))
        : 9999;
      const score = calcScore({ ...c, days_since_last_order: days_since });
      const temp = getTemp(score, c.total_orders) || { label: "Frío", emoji: "🔵", bg: "#EFF6FF", color: "#1D4ED8", col: "frio" };
      return { ...c, days_since_last_order: days_since, score, temp };
    }).sort((a, b) => b.score - a.score);
  }, [orders]);

  // Kanban columns
  const byCol = useMemo(() => {
    const map = { recurrente: [], caliente: [], tibio: [], frio: [] };
    clients.forEach(c => map[c.temp.col]?.push(c));
    return map;
  }, [clients]);

  // Table filtered
  const filtered = useMemo(() => {
    if (!search) return clients;
    const q = search.toLowerCase();
    return clients.filter(c =>
      c.client_name?.toLowerCase().includes(q) ||
      c.client_email?.toLowerCase().includes(q)
    );
  }, [clients, search]);

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-4 md:px-6 pt-4 md:pt-7 pb-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">CRM Clientes BID</h1>
            {!isLoading && (
              <p className="text-sm text-gray-400 mt-0.5">{clients.length} clientes únicos</p>
            )}
          </div>
          <button
            onClick={() => exportCSV(clients)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white"
            style={{ backgroundColor: "#013144" }}>
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
        </div>

        {isLoading ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">Cargando órdenes...</div>
        ) : (
          <div className="px-3 md:px-6 pb-8 space-y-8">
            {/* Kanban */}
            <div className="flex flex-col gap-4 md:flex-row md:overflow-x-auto pb-2">
              {COLS.map(col => {
                const colClients = byCol[col.key] || [];
                return (
                  <div key={col.key} className="w-full md:shrink-0 md:w-72 flex flex-col gap-3">
                    {/* Column header */}
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl font-bold text-sm"
                      style={{ backgroundColor: col.bg, color: col.color }}>
                      <span>{col.emoji}</span>
                      <span>{col.label}</span>
                      <span className="ml-auto font-bold text-xs bg-white/60 px-2 py-0.5 rounded-full">
                        {colClients.length}
                      </span>
                    </div>
                    {/* Cards */}
                    <div className="space-y-3 md:max-h-[60vh] md:overflow-y-auto pr-1">
                      {colClients.length === 0 && (
                        <p className="text-xs text-gray-400 text-center py-4">Sin clientes</p>
                      )}
                      {colClients.map(c => <ClientCard key={c.client_email} client={c} />)}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Table */}
            <div>
              <div className="flex items-center gap-3 mb-3">
                <h2 className="font-bold text-gray-800">Todos los clientes</h2>
                <div className="relative ml-auto">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Buscar nombre o email..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-yellow-400/50 w-64"
                  />
                </div>
              </div>

              <div className="bg-white rounded-xl overflow-hidden"
                style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 border-b border-gray-100 text-xs text-gray-400 uppercase tracking-wide">
                      <tr>
                        <th className="text-left px-4 py-3">Cliente</th>
                        <th className="text-left px-4 py-3">Contacto</th>
                        <th className="text-left px-4 py-3">Órdenes</th>
                        <th className="text-left px-4 py-3">Total gastado</th>
                        <th className="text-left px-4 py-3">Última orden</th>
                        <th className="text-left px-4 py-3">Días inactivo</th>
                        <th className="text-left px-4 py-3">Score</th>
                        <th className="text-left px-4 py-3">Temp.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.length === 0 && (
                        <tr><td colSpan={8} className="text-center py-10 text-gray-400">Sin resultados</td></tr>
                      )}
                      {filtered.map(c => (
                        <tr key={c.client_email} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-gray-900">{c.client_name || "—"}</p>
                            <p className="text-xs text-gray-400">{c.client_email}</p>
                          </td>
                          <td className="px-4 py-3">
                            {c.client_whatsapp ? (
                              <a href={`https://wa.me/${c.client_whatsapp.replace(/\D/g, "")}`}
                                target="_blank" rel="noreferrer"
                                className="flex items-center gap-1 text-xs font-semibold text-green-600">
                                <MessageCircle className="w-3.5 h-3.5" /> WA
                              </a>
                            ) : (
                              <span className="text-xs text-gray-300">{c.client_phone || "—"}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold text-gray-800">{c.total_orders}</td>
                          <td className="px-4 py-3 font-bold" style={{ color: "#013144" }}>
                            ${(c.total_spent || 0).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-gray-500">{c.last_order_date || "—"}</td>
                          <td className="px-4 py-3 text-gray-500">
                            {c.days_since_last_order < 9999 ? `${c.days_since_last_order}d` : "—"}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-bold text-gray-800">{c.score}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: c.temp.bg, color: c.temp.color }}>
                              {c.temp.emoji} {c.temp.label}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
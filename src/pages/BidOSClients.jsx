import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Users, Plus, Search, Pencil, Trash2, Download, MessageCircle } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import BidCrudModal from "@/components/bidos/BidCrudModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FIELDS = [
  { key: "full_name", label: "Nombre completo", full: true },
  { key: "email", label: "Email" },
  { key: "phone", label: "Teléfono" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "client_type", label: "Tipo", type: "select", options: ["residencial", "comercial"], default: "residencial" },
  { key: "city_name", label: "Ciudad" },
  { key: "address", label: "Dirección", full: true },
  { key: "source", label: "Origen" },
  { key: "notes", label: "Notas", type: "textarea", full: true },
];

// ── Scoring (calculado desde ServiceOrder, igual que el CRM) ───────────────────
function calcScore(m, daysSince, hasWhatsApp) {
  let score = 0;
  if (daysSince < 7) score += 30;
  else if (daysSince < 30) score += 20;
  else if (daysSince < 90) score += 10;

  if (m.total_orders >= 5) score += 25;
  else if (m.total_orders >= 3) score += 15;
  else if (m.total_orders >= 2) score += 8;
  else if (m.total_orders >= 1) score += 3;

  if (m.total_spent > 3000) score += 25;
  else if (m.total_spent > 1500) score += 15;
  else if (m.total_spent > 600) score += 8;
  else if (m.total_spent > 0) score += 3;

  if (hasWhatsApp) score += 10;
  if (m.has_rating) score += 10;
  return Math.min(score, 100);
}

function getTemp(score, totalOrders) {
  if (totalOrders === 0) return { label: "Nuevo", emoji: "🆕", bg: "#F3F4F6", color: "#6B7280", col: "nuevo" };
  if (totalOrders >= 3) return { label: "Recurrente", emoji: "⭐", bg: "#FEF9C3", color: "#92400E", col: "recurrente" };
  if (score >= 70) return { label: "Caliente", emoji: "🔴", bg: "#FEE2E2", color: "#DC2626", col: "caliente" };
  if (score >= 40) return { label: "Tibio", emoji: "🟡", bg: "#FEF9C3", color: "#92400E", col: "tibio" };
  return { label: "Frío", emoji: "🔵", bg: "#DBEAFE", color: "#1D4ED8", col: "frio" };
}

const TEMP_FILTERS = [
  { key: "all",         label: "Todos",       emoji: "📋" },
  { key: "recurrente",  label: "Recurrente",  emoji: "⭐", bg: "#FEF9C3", color: "#92400E" },
  { key: "caliente",    label: "Caliente",    emoji: "🔴", bg: "#FEE2E2", color: "#DC2626" },
  { key: "tibio",       label: "Tibio",       emoji: "🟡", bg: "#FEF9C3", color: "#92400E" },
  { key: "frio",        label: "Frío",        emoji: "🔵", bg: "#DBEAFE", color: "#1D4ED8" },
  { key: "nuevo",       label: "Nuevo",       emoji: "🆕", bg: "#F3F4F6", color: "#6B7280" },
];

function exportCSV(clients) {
  const headers = ["Nombre","Email","Teléfono","WhatsApp","Ciudad","Tipo","Órdenes","Total Gastado","Última Orden","Días inactivo","Score","Temperatura"];
  const rows = clients.map(c => [
    c.full_name || "", c.email || "", c.phone || "", c.whatsapp || "",
    c.city_name || "", c.client_type || "",
    c.total_orders || 0, c.total_spent || 0, c.last_order_date || "",
    c.days_since_last_order < 9999 ? c.days_since_last_order : "—",
    c.score || 0, c.temp?.label || "Nuevo",
  ]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "clientes_crm.csv"; a.click();
  URL.revokeObjectURL(url);
}

export default function BidOSClients() {
  const qc = useQueryClient();
  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["bidos-clients"],
    queryFn: () => base44.entities.Client.list("-created_date", 500),
  });
  const { data: orders = [] } = useQuery({
    queryKey: ["all-orders-crm"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 500),
  });

  const [search, setSearch] = useState("");
  const [tempFilter, setTempFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  // Build metrics map from ServiceOrder by email
  const metricsMap = useMemo(() => {
    const map = {};
    orders.forEach(o => {
      const email = o.client_email;
      if (!email) return;
      if (!map[email]) map[email] = { total_orders: 0, total_spent: 0, last_order_date: null, has_rating: false };
      const m = map[email];
      m.total_orders += 1;
      m.total_spent += o.total_price || 0;
      if (o.client_rating != null) m.has_rating = true;
      const oDate = o.service_date || "";
      if (!m.last_order_date || oDate > m.last_order_date) m.last_order_date = oDate;
    });
    return map;
  }, [orders]);

  // Enrich clients with calculated metrics
  const enriched = useMemo(() => {
    const today = new Date();
    return clients.map(c => {
      const m = metricsMap[c.email] || { total_orders: 0, total_spent: 0, last_order_date: null, has_rating: false };
      const lastDate = m.last_order_date ? new Date(m.last_order_date + "T12:00:00") : null;
      const daysSince = lastDate && !isNaN(lastDate) ? Math.floor((today - lastDate) / (1000 * 60 * 60 * 24)) : 9999;
      const score = m.total_orders > 0 ? calcScore(m, daysSince, !!c.whatsapp) : 0;
      const temp = getTemp(score, m.total_orders);
      return { ...c, total_orders: m.total_orders, total_spent: m.total_spent, last_order_date: m.last_order_date, days_since_last_order: daysSince, score, temp };
    });
  }, [clients, metricsMap]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return enriched.filter(c => {
      const matchSearch = !search || c.full_name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q) || c.phone?.includes(q);
      const matchTemp = tempFilter === "all" || c.temp.col === tempFilter;
      return matchSearch && matchTemp;
    });
  }, [enriched, search, tempFilter]);

  const openNew = () => { setEditing(null); setForm({}); setModalOpen(true); };
  const openEdit = (c) => { setEditing(c); setForm(c); setModalOpen(true); };

  const save = async () => {
    setSaving(true);
    try {
      if (editing) await base44.entities.Client.update(editing.id, form);
      else await base44.entities.Client.create(form);
      qc.invalidateQueries({ queryKey: ["bidos-clients"] });
      setModalOpen(false);
    } finally { setSaving(false); }
  };

  const remove = async (c) => {
    if (!confirm(`¿Eliminar a ${c.full_name || c.email}?`)) return;
    await base44.entities.Client.delete(c.id);
    qc.invalidateQueries({ queryKey: ["bidos-clients"] });
  };

  return (
    <BidOSPage title="Clientes" subtitle={`${clients.length} clientes · ${enriched.filter(c => c.total_orders > 0).length} con órdenes`} icon={Users}
      action={
        <div className="flex items-center gap-2">
          <Button onClick={() => exportCSV(filtered)} variant="outline" className="border-gray-300"
            style={{ color: "#013144" }}>
            <Download className="w-4 h-4 mr-1" /> Exportar CSV
          </Button>
          <Button onClick={openNew} style={{ backgroundColor: "#013144", color: "white" }}>
            <Plus className="w-4 h-4 mr-1" /> Nuevo
          </Button>
        </div>
      }>
      {/* Toolbar: temperature filter + search */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {TEMP_FILTERS.map(tf => {
            const active = tempFilter === tf.key;
            return (
              <button key={tf.key} onClick={() => setTempFilter(tf.key)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                style={{
                  backgroundColor: active ? (tf.bg || "#FFCC16") : "white",
                  color: active ? (tf.color || "#013144") : "#6B7280",
                  border: `1px solid ${active ? (tf.color || "#013144") : "#E5E7EB"}`,
                }}>
                <span>{tf.emoji}</span>
                {tf.label}
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-black/5">
                  {tf.key === "all" ? enriched.length : enriched.filter(c => c.temp.col === tf.key).length}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative max-w-xs w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar nombre, email o teléfono..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[1050px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Cliente</th>
              <th className="text-left px-4 py-3 font-semibold">Ciudad</th>
              <th className="text-left px-4 py-3 font-semibold">Tipo</th>
              <th className="text-center px-4 py-3 font-semibold">Órdenes</th>
              <th className="text-right px-4 py-3 font-semibold">Gastado</th>
              <th className="text-left px-4 py-3 font-semibold">Última orden</th>
              <th className="text-center px-4 py-3 font-semibold">Días</th>
              <th className="text-center px-4 py-3 font-semibold">Score</th>
              <th className="text-center px-4 py-3 font-semibold">Temp.</th>
              <th className="text-right px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(c => (
              <tr key={c.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3">
                  <p className="font-semibold text-gray-900">{c.full_name || "—"}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <span>{c.email}</span>
                    {c.whatsapp ? (
                      <a href={`https://wa.me/${c.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"
                        className="flex items-center gap-0.5 text-green-600">
                        <MessageCircle className="w-3 h-3" /> WA
                      </a>
                    ) : c.phone ? (
                      <span>{c.phone}</span>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3 text-gray-600">{c.city_name || "—"}</td>
                <td className="px-4 py-3">
                  <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">{c.client_type || "—"}</span>
                </td>
                <td className="px-4 py-3 text-center font-bold text-gray-800">{c.total_orders || 0}</td>
                <td className="px-4 py-3 text-right font-bold" style={{ color: "#013144" }}>
                  ${(c.total_spent || 0).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-gray-500">{c.last_order_date || "—"}</td>
                <td className="px-4 py-3 text-center text-gray-500">
                  {c.days_since_last_order < 9999 ? `${c.days_since_last_order}d` : "—"}
                </td>
                <td className="px-4 py-3 text-center">
                  {c.total_orders > 0
                    ? <span className="font-bold text-gray-800">{c.score}</span>
                    : <span className="text-gray-300">—</span>}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
                    style={{ backgroundColor: c.temp.bg, color: c.temp.color }}>
                    {c.temp.emoji} {c.temp.label}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-gray-200"><Pencil className="w-4 h-4 text-gray-600" /></button>
                  <button onClick={() => remove(c)} className="p-1.5 rounded hover:bg-red-50"><Trash2 className="w-4 h-4 text-red-500" /></button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin clientes"}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <BidCrudModal open={modalOpen} onOpenChange={setModalOpen} title={editing ? "Editar cliente" : "Nuevo cliente"}
        fields={FIELDS} values={form} onChange={setForm} onSave={save} saving={saving} />
    </BidOSPage>
  );
}
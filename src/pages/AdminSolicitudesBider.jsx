import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import ApplicationDetail from "@/components/admin/ApplicationDetail";
import { UserCheck, Loader2, Inbox, Search } from "lucide-react";

const STATUS_TABS = [
  { value: "recibida", label: "Recibidas", color: "#013144" },
  { value: "en_revision", label: "En revisión", color: "#0EA5E9" },
  { value: "en_prueba", label: "En prueba", color: "#F59E0B" },
  { value: "aprobado", label: "Aprobadas", color: "#16a34a" },
  { value: "rechazado", label: "Rechazadas", color: "#dc2626" },
  { value: "todos", label: "Todos", color: "#6B7280" },
];
const STATUS_LABELS = {
  recibida: "Recibida", en_revision: "En revisión", en_prueba: "En prueba",
  aprobado: "Aprobado", rechazado: "Rechazado",
};
const STATUS_COLORS = {
  recibida: "#013144", en_revision: "#0EA5E9", en_prueba: "#F59E0B",
  aprobado: "#16a34a", rechazado: "#dc2626",
};

export default function AdminSolicitudesBider() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("recibida");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await base44.entities.BiderApplication.list("-created_date", 200);
      setApps(data || []);
    } catch (e) { /* ignore */ }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const filtered = apps.filter(a =>
    (tab === "todos" || a.status === tab) &&
    (!search || (a.full_name + " " + a.email + " " + (a.work_zone || "")).toLowerCase().includes(search.toLowerCase()))
  );

  const counts = STATUS_TABS.reduce((acc, t) => {
    acc[t.value] = t.value === "todos" ? apps.length : apps.filter(a => a.status === t.value).length;
    return acc;
  }, {});

  const handleRefresh = async () => {
    await load();
    if (selected) {
      try {
        const updated = await base44.entities.BiderApplication.get(selected.id);
        if (updated) setSelected(updated);
      } catch (e) { /* ignore */ }
    }
  };

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        <div className="p-4 sm:p-6 max-w-6xl mx-auto w-full">
          {/* Header */}
          <div className="mb-5">
            <h1 className="text-2xl font-bold flex items-center gap-2" style={{ color: "#013144" }}>
              <UserCheck className="w-6 h-6" /> Solicitudes de Bider
            </h1>
            <p className="text-sm text-gray-500 mt-1">Revisa y aprueba a los técnicos que se registran</p>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
            {STATUS_TABS.map(t => {
              const active = tab === t.value;
              return (
                <button key={t.value} onClick={() => setTab(t.value)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all shrink-0"
                  style={{
                    backgroundColor: active ? t.color : "white",
                    color: active ? "white" : "#374151",
                    border: `1px solid ${active ? t.color : "#e5e7eb"}`,
                  }}>
                  {t.label}
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-xs font-bold"
                    style={{ backgroundColor: active ? "rgba(255,255,255,0.25)" : "#f3f4f6" }}>
                    {counts[t.value] || 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative mb-4">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nombre, email o zona..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#013144]/20" />
          </div>

          {/* List */}
          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin" style={{ color: "#013144" }} />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20 text-gray-400">
              <Inbox className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>No hay solicitudes en este estado.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filtered.map(a => (
                <button key={a.id} onClick={() => setSelected(a)}
                  className="text-left bg-white rounded-xl p-4 border-l-4 shadow-sm hover:shadow-md transition-all"
                  style={{ borderLeftColor: STATUS_COLORS[a.status] || "#e5e7eb" }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-800 truncate">{a.full_name}</p>
                      <p className="text-xs text-gray-500 truncate">{a.email}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold text-white shrink-0"
                      style={{ backgroundColor: STATUS_COLORS[a.status] || "#6B7280" }}>
                      {STATUS_LABELS[a.status] || a.status}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-gray-500">
                    {a.work_zone && <span>{a.work_zone}</span>}
                    {a.phone && <span>· {a.phone}</span>}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {a.created_date ? new Date(a.created_date).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }) : ""}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <ApplicationDetail application={selected} onClose={() => setSelected(null)} onRefresh={handleRefresh} />
      )}
    </div>
  );
}
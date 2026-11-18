import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";

// ── Helpers ───────────────────────────────────────────────────────────────────
const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const HOURS = ["08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00"];

function getMondayOfWeek() {
  const d = new Date();
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return d;
}

function getDateForDay(mondayDate, dayIndex) {
  const d = new Date(mondayDate);
  d.setDate(d.getDate() + dayIndex);
  return d.toISOString().slice(0, 10);
}

function priceColor(price) {
  if (price > 800) return "#15803D";
  if (price >= 400) return "#B45309";
  return "#9CA3AF";
}

// ── Inline editable cell ──────────────────────────────────────────────────────
function EditableCell({ value, onSave, prefix = "", suffix = "", color }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(value ?? "");

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        value={val}
        onChange={e => setVal(e.target.value)}
        onBlur={() => { setEditing(false); onSave(Number(val)); }}
        onKeyDown={e => { if (e.key === "Enter") { setEditing(false); onSave(Number(val)); } if (e.key === "Escape") setEditing(false); }}
        className="w-20 border border-blue-300 rounded px-1 py-0.5 text-sm focus:outline-none"
      />
    );
  }
  return (
    <span
      onClick={() => { setVal(value ?? ""); setEditing(true); }}
      className="cursor-pointer underline-offset-2 hover:underline text-sm font-semibold"
      style={{ color }}>
      {prefix}{(value ?? "—")}{suffix}
    </span>
  );
}

// ── SECTION 1: Tarifas ────────────────────────────────────────────────────────
function TarifasSection() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState(null);
  const [edits, setEdits] = useState({}); // { [id]: { client_price, internal_tokens } }

  const { data: services = [] } = useQuery({
    queryKey: ["admin-coord-services"],
    queryFn: () => base44.entities.Service.list("name", 300),
  });

  const categories = useMemo(() => {
    return [...new Set(services.filter(s => s.active).map(s => s.category_name).filter(Boolean))].sort();
  }, [services]);

  const tab = activeTab || categories[0] || "";

  const filtered = useMemo(() =>
    services.filter(s => s.active && s.category_name === tab),
    [services, tab]);

  const saveMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Service.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-coord-services"] }),
  });

  const updateEdit = (id, field, val) => {
    setEdits(prev => ({ ...prev, [id]: { ...prev[id], [field]: val } }));
  };

  const getVal = (svc, field) => edits[svc.id]?.[field] !== undefined ? edits[svc.id][field] : svc[field];

  const saveRow = (svc) => {
    const data = {};
    if (edits[svc.id]?.client_price !== undefined) data.client_price = edits[svc.id].client_price;
    if (edits[svc.id]?.internal_tokens !== undefined) data.internal_tokens = edits[svc.id].internal_tokens;
    saveMutation.mutate({ id: svc.id, data });
    setEdits(prev => { const n = { ...prev }; delete n[svc.id]; return n; });
  };

  const toggleActive = (svc) => {
    saveMutation.mutate({ id: svc.id, data: { active: !svc.active } });
  };

  return (
    <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="font-bold text-gray-900">Tarifas de Servicios</h2>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 pt-3 overflow-x-auto pb-1">
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveTab(cat)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all"
            style={tab === cat
              ? { backgroundColor: "#013144", color: "#FFCC16" }
              : { backgroundColor: "#F3F4F6", color: "#6B7280" }}>
            {cat}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-y border-gray-100 text-xs text-gray-400 uppercase tracking-wide">
            <tr>
              <th className="text-left px-4 py-2.5">Servicio</th>
              <th className="text-left px-4 py-2.5">Categoría</th>
              <th className="text-left px-4 py-2.5">Precio</th>
              <th className="text-left px-4 py-2.5">Tokens</th>
              <th className="text-left px-4 py-2.5">Duración</th>
              <th className="text-left px-4 py-2.5">Estado</th>
              <th className="px-4 py-2.5"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="text-center py-8 text-gray-400 text-sm">Sin servicios en esta categoría</td></tr>
            )}
            {filtered.map(svc => {
              const price = getVal(svc, "client_price");
              const tokens = getVal(svc, "internal_tokens");
              const hasEdit = edits[svc.id] !== undefined;
              return (
                <tr key={svc.id} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-medium text-gray-900 max-w-xs">
                    <p className="truncate">{svc.name}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">{svc.category_name}</td>
                  <td className="px-4 py-3">
                    <EditableCell
                      value={price}
                      onSave={v => updateEdit(svc.id, "client_price", v)}
                      prefix="$"
                      color={priceColor(price)}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditableCell
                      value={tokens}
                      onSave={v => updateEdit(svc.id, "internal_tokens", v)}
                      color="#6366F1"
                    />
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {svc.estimated_duration_minutes ? `${svc.estimated_duration_minutes} min` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => toggleActive(svc)}
                      className="text-xs font-semibold px-2 py-0.5 rounded-full"
                      style={svc.active
                        ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                        : { backgroundColor: "#F3F4F6", color: "#9CA3AF" }}>
                      {svc.active ? "Activo" : "Inactivo"}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    {hasEdit && (
                      <button
                        onClick={() => saveRow(svc)}
                        disabled={saveMutation.isPending}
                        className="flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-lg text-white"
                        style={{ backgroundColor: "#013144" }}>
                        <Save className="w-3 h-3" /> Guardar
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── SECTION 2: Horarios ───────────────────────────────────────────────────────
function HorariosSection({ orders }) {
  const monday = useMemo(() => getMondayOfWeek(), []);
  const LS_KEY = "bid_schedule_grid";

  const [grid, setGrid] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || "{}"); } catch { return {}; }
  });

  const toggle = (dayIdx, hour) => {
    const key = `${dayIdx}_${hour}`;
    setGrid(prev => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  };

  // Count orders per day+hour
  const orderCounts = useMemo(() => {
    const counts = {};
    orders.forEach(o => {
      if (!o.service_date || !o.service_time) return;
      const hour = o.service_time.slice(0, 5); // "HH:MM"
      // find which day index
      for (let i = 0; i < 7; i++) {
        if (getDateForDay(monday, i) === o.service_date && HOURS.includes(hour)) {
          const key = `${i}_${hour}`;
          counts[key] = (counts[key] || 0) + 1;
        }
      }
    });
    return counts;
  }, [orders, monday]);

  return (
    <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="font-bold text-gray-900">Horarios de Cobertura Esta Semana</h2>
        <p className="text-xs text-gray-400 mt-0.5">Haz click en cada celda para marcar disponibilidad</p>
      </div>
      <div className="overflow-x-auto p-4">
        <table className="text-xs border-collapse min-w-full">
          <thead>
            <tr>
              <th className="text-left pr-3 py-1.5 text-gray-400 font-semibold w-24">Día</th>
              {HOURS.map(h => (
                <th key={h} className="px-1 py-1.5 text-gray-400 font-medium text-center w-16">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day, dayIdx) => (
              <tr key={day}>
                <td className="pr-3 py-1 text-gray-600 font-semibold whitespace-nowrap">{day}</td>
                {HOURS.map(hour => {
                  const key = `${dayIdx}_${hour}`;
                  const available = grid[key] !== false; // default available
                  const count = orderCounts[key] || 0;
                  return (
                    <td key={hour} className="px-0.5 py-0.5">
                      <button
                        onClick={() => toggle(dayIdx, hour)}
                        className="w-14 h-8 rounded flex items-center justify-center text-xs font-bold transition-all relative"
                        style={{
                          backgroundColor: available ? "#E8F5E9" : "#FFEBEE",
                          border: count > 0 ? "2px solid #FFCC16" : "1px solid transparent",
                          color: available ? "#15803D" : "#DC2626",
                        }}>
                        {count > 0 ? (
                          <span className="px-1 py-0.5 rounded text-[10px] font-bold"
                            style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
                            {count}
                          </span>
                        ) : (
                          <span>{available ? "✓" : "✗"}</span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded inline-block" style={{ backgroundColor: "#E8F5E9", border: "1px solid #ccc" }} /> Disponible</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded inline-block" style={{ backgroundColor: "#FFEBEE", border: "1px solid #ccc" }} /> No disponible</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 rounded inline-block" style={{ backgroundColor: "#FFCC16" }} /> Con órdenes</span>
        </div>
      </div>
    </div>
  );
}

// ── SECTION 3: Zonas ─────────────────────────────────────────────────────────
function ZonasSection({ orders }) {
  const LS_KEY = "bid_zones_active";
  const [zonesActive, setZonesActive] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || "{}"); } catch { return {}; }
  });

  const cityData = useMemo(() => {
    const counts = {};
    orders.forEach(o => {
      if (!o.city) return;
      counts[o.city] = (counts[o.city] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [orders]);

  const topCity = cityData[0]?.[0];

  const toggle = (city) => {
    setZonesActive(prev => {
      const next = { ...prev, [city]: prev[city] === false ? true : false };
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="font-bold text-gray-900">Zonas de Cobertura</h2>
      </div>
      <div className="divide-y divide-gray-50">
        {cityData.length === 0 && (
          <p className="px-5 py-6 text-center text-sm text-gray-400">Sin datos de ciudad en órdenes</p>
        )}
        {cityData.map(([city, count]) => {
          const active = zonesActive[city] !== false;
          return (
            <div key={city} className="px-5 py-3 flex items-center gap-3">
              <button
                onClick={() => toggle(city)}
                className="text-xs font-semibold px-2 py-0.5 rounded-full shrink-0"
                style={active
                  ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                  : { backgroundColor: "#F3F4F6", color: "#9CA3AF" }}>
                {active ? "Activa" : "Inactiva"}
              </button>
              <p className="font-semibold text-gray-800 flex-1">{city}</p>
              {city === topCity && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: "#FEF9C3", color: "#92400E" }}>
                  🏆 Top Ciudad
                </span>
              )}
              <span className="text-sm font-bold text-gray-500">{count} órdenes</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AdminTechMap() {
  const { data: orders = [] } = useQuery({
    queryKey: ["orders-coord"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 500),
  });

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        <div className="px-6 pt-7 pb-4">
          <h1 className="text-2xl font-extrabold text-gray-900">⚙️ Coordinación</h1>
          <p className="text-sm text-gray-400 mt-0.5">Tarifas, horarios y zonas de cobertura</p>
        </div>
        <div className="px-6 pb-8 space-y-6">
          <TarifasSection />
          <HorariosSection orders={orders} />
          <ZonasSection orders={orders} />
        </div>
      </div>
    </div>
  );
}
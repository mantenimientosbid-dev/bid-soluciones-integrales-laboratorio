import React, { useMemo } from "react";
import AdminSidebar from "../components/AdminSidebar";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from "recharts";

// ─── Status colors ────────────────────────────────────────────────────────────
const STATUS_COLORS = {
  solicitado:        "#9CA3AF",
  confirmado:        "#FBBF24",
  completado:        "#10B981",
  cancelado:         "#EF4444",
  en_proceso:        "#F97316",
  tecnico_en_camino: "#3B82F6",
};
const STATUS_LABELS = {
  solicitado:        "Solicitado",
  confirmado:        "Confirmado",
  completado:        "Completado",
  cancelado:         "Cancelado",
  en_proceso:        "En servicio",
  tecnico_en_camino: "En camino",
};

// ─── Panel wrapper ────────────────────────────────────────────────────────────
function Panel({ title, children }) {
  return (
    <div className="bg-white rounded-xl overflow-hidden"
      style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="font-bold text-gray-800 text-sm">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────
function Empty({ msg = "Sin datos aún" }) {
  return (
    <div className="flex items-center justify-center h-40 text-gray-400 text-sm">{msg}</div>
  );
}

// ─── Custom Pie label ─────────────────────────────────────────────────────────
function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, percent }) {
  if (percent < 0.05) return null;
  const RADIAN = Math.PI / 180;
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={700}>
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function AdminAnalytics({ embedded }) {
  const { data: orders = [] } = useQuery({
    queryKey: ["admin-analytics-orders"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 1000),
  });

  // Panel 1 — Pie by status
  const byStatus = useMemo(() => {
    const map = {};
    orders.forEach(o => { if (o.status) map[o.status] = (map[o.status] || 0) + 1; });
    return Object.entries(map).map(([key, value]) => ({
      name: STATUS_LABELS[key] || key,
      value,
      color: STATUS_COLORS[key] || "#9CA3AF",
    }));
  }, [orders]);

  // Panel 2 — CRM Funnel
  const funnelData = useMemo(() => {
    const emailMap = {};
    orders.forEach(o => {
      if (!o.client_email) return;
      emailMap[o.client_email] = (emailMap[o.client_email] || 0) + 1;
    });
    const clients = Object.values(emailMap);
    const total        = clients.length;
    const twoPlus      = clients.filter(c => c >= 2).length;
    const threePlus    = clients.filter(c => c >= 3).length;
    const recurrentes  = clients.filter(c => c >= 4).length;
    return [
      { label: "Total clientes", value: total, color: "#013144" },
      { label: "2+ pedidos",     value: twoPlus, color: "#3B82F6" },
      { label: "3+ pedidos",     value: threePlus, color: "#8B5CF6" },
      { label: "Recurrentes",    value: recurrentes, color: "#10B981" },
    ];
  }, [orders]);

  // Panel 3 — Acquisition source (payment_method as proxy if no source field)
  const sourceData = useMemo(() => {
    const map = {};
    orders.forEach(o => {
      const src = o.payment_method || "No especificado";
      map[src] = (map[src] || 0) + 1;
    });
    return Object.entries(map)
      .map(([name, value]) => ({ name: name === "tarjeta" ? "Tarjeta" : name === "apple_pay" ? "Apple Pay" : name === "google_pay" ? "Google Pay" : name, value }))
      .sort((a, b) => b.value - a.value);
  }, [orders]);

  // Panel 4 — KPIs
  const kpis = useMemo(() => {
    const total       = orders.length;
    const completados = orders.filter(o => o.status === "completado").length;
    const cancelados  = orders.filter(o => o.status === "cancelado").length;
    const conversion  = total > 0 ? ((completados / total) * 100).toFixed(1) : "0.0";
    // Leads sin contactar: clientes con solo 1 orden
    const emailMap = {};
    orders.forEach(o => { if (o.client_email) emailMap[o.client_email] = (emailMap[o.client_email] || 0) + 1; });
    const sinSeguimiento = Object.values(emailMap).filter(c => c === 1).length;
    return { total, completados, cancelados, conversion, sinSeguimiento };
  }, [orders]);

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      {!embedded && <AdminSidebar />}

      <div className={embedded ? "flex-1 flex flex-col min-w-0" : "flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0"}>
        {/* Header */}
        <div className="px-6 pt-6 pb-5">
          <h1 className="text-2xl font-extrabold text-gray-900">Analytics</h1>
          <p className="text-sm text-gray-400 mt-0.5">Visión general de rendimiento de la plataforma</p>
        </div>

        {/* 2x2 Grid */}
        <div className="px-6 pb-8 grid grid-cols-1 xl:grid-cols-2 gap-5">

          {/* Panel 1 — Pedidos por status */}
          <Panel title="Pedidos por status">
            {byStatus.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={byStatus}
                    dataKey="value"
                    nameKey="name"
                    cx="50%" cy="50%"
                    innerRadius={50}
                    outerRadius={85}
                    labelLine={false}
                    label={<PieLabel />}
                  >
                    {byStatus.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(v, n) => [v, n]}
                    contentStyle={{ borderRadius: 8, border: "none", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    formatter={(value) => <span style={{ fontSize: 11, color: "#6B7280" }}>{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Panel>

          {/* Panel 2 — Funnel CRM */}
          <Panel title="Funnel CRM">
            {funnelData[0].value === 0 ? <Empty msg="Sin leads aún" /> : (
              <div className="space-y-3">
                {funnelData.map((item, i) => (
                  <div key={item.label} className="flex items-center gap-3">
                    <div className="text-xs text-gray-400 w-28 shrink-0">{item.label}</div>
                    <div className="flex-1 bg-gray-100 rounded-full h-6 overflow-hidden">
                      <div
                        className="h-full rounded-full flex items-center justify-end pr-2 transition-all duration-500"
                        style={{
                          width: funnelData[0].value > 0 ? `${Math.max(4, (item.value / funnelData[0].value) * 100)}%` : "4%",
                          backgroundColor: item.color,
                        }}
                      >
                        <span className="text-white text-xs font-bold">{item.value}</span>
                      </div>
                    </div>
                    <div className="text-xs text-gray-400 w-10 text-right shrink-0">
                      {funnelData[0].value > 0 ? `${((item.value / funnelData[0].value) * 100).toFixed(0)}%` : "0%"}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {/* Panel 3 — Fuentes de leads */}
          <Panel title="Fuentes de leads (método de pago)">
            {sourceData.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={sourceData} barSize={28} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F4" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#374151" }} axisLine={false} tickLine={false} width={90} />
                  <Tooltip contentStyle={{ borderRadius: 8, border: "none", boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }} />
                  <Bar dataKey="value" name="Pedidos" fill="#013144" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Panel>

          {/* Panel 4 — KPIs clave */}
          <Panel title="KPIs clave">
            <div className="space-y-4">
              {[
                {
                  label: "Tasa de conversión lead → pedido",
                  value: `${kpis.conversion}%`,
                  note: `${kpis.completados} completados / ${kpis.total} total`,
                  dot: "#10B981",
                },
                {
                  label: "Pedidos completados",
                  value: `${kpis.completados}`,
                  note: `de ${kpis.total} en total`,
                  dot: "#3B82F6",
                },
                {
                  label: "Pedidos cancelados",
                  value: `${kpis.cancelados}`,
                  note: `${kpis.total > 0 ? ((kpis.cancelados / kpis.total) * 100).toFixed(1) : 0}% del total`,
                  dot: "#EF4444",
                },
                {
                  label: "Leads nuevos sin contactar",
                  value: `${kpis.sinSeguimiento}`,
                  note: "clientes con 1 sola orden",
                  dot: "#F59E0B",
                },
              ].map(({ label, value, note, dot }) => (
                <div key={label} className="flex items-center gap-4 p-3 rounded-xl bg-gray-50">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: dot }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-500">{label}</p>
                    <p className="text-xs text-gray-400">{note}</p>
                  </div>
                  <p className="text-xl font-extrabold text-gray-900 shrink-0">{value}</p>
                </div>
              ))}
            </div>
          </Panel>

        </div>
      </div>
    </div>
  );
}
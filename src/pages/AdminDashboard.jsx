import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid
} from "recharts";
import { ClipboardList, RefreshCw, TrendingUp, TrendingDown, DollarSign, GitBranch } from "lucide-react";
import AdminSidebar from "../components/AdminSidebar";

// ─── helpers ─────────────────────────────────────────────────────────────────
const fmt = n => (n ?? 0).toLocaleString("es-MX");

function getDateRange(period) {
  const now = new Date();
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = ymd(now);
  if (period === "today") return { from: today, to: today };
  if (period === "week") {
    const mon = new Date(now);
    mon.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return { from: ymd(mon), to: today };
  }
  if (period === "month") return { from: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`, to: today };
  if (period === "prev_month") {
    const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: ymd(pm), to: ymd(last) };
  }
  return { from: today, to: today };
}

const STATUS_CFG = {
  solicitado:        { label: "Solicitado",  bg: "#E5E7EB", color: "#374151" },
  confirmado:        { label: "Confirmado",  bg: "#FEF9C3", color: "#92400E" },
  tecnico_en_camino: { label: "En camino",   bg: "#EDE9FE", color: "#6D28D9" },
  en_proceso:        { label: "En servicio", bg: "#FED7AA", color: "#C2410C" },
  completado:        { label: "Completado",  bg: "#DCFCE7", color: "#15803D" },
  cancelado:         { label: "Cancelado",   bg: "#FEE2E2", color: "#DC2626" },
};

function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] || STATUS_CFG.solicitado;
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  );
}

// ─── KPI card ────────────────────────────────────────────────────────────────
function KpiCard({ emoji, label, value, sub, subColor, accent }) {
  return (
    <div className="bg-white rounded-xl p-3.5 md:p-4 flex flex-col gap-1"
      style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)", borderLeft: accent ? `4px solid ${accent}` : undefined }}>
      <span style={{ fontSize: 20 }}>{emoji}</span>
      <p className="text-[10px] md:text-xs font-semibold uppercase tracking-wide text-gray-400 mt-0.5">{label}</p>
      <p className="text-xl md:text-2xl font-extrabold text-gray-900 leading-tight">{value}</p>
      {sub && <p className="text-[10px] md:text-xs mt-0.5" style={{ color: subColor || "#9CA3AF" }}>{sub}</p>}
    </div>
  );
}

const PERIODS = [
  { key: "today",      label: "Hoy" },
  { key: "week",       label: "Semana" },
  { key: "month",      label: "Mes" },
  { key: "prev_month", label: "Mes ant." },
];

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function AdminDashboard({ embedded }) {
  const [period, setPeriod] = useState("month");
  const [lastUpdated, setLastUpdated] = useState(0);
  const today = new Date().toISOString().split("T")[0];

  useEffect(() => {
    setLastUpdated(0);
    const interval = setInterval(() => setLastUpdated(s => s + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const { data: orders = [] } = useQuery({
    queryKey: ["admin-dash-orders"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 500),
    refetchInterval: 30000,
  });

  const { data: technicians = [] } = useQuery({
    queryKey: ["admin-dash-techs"],
    queryFn: () => base44.entities.Technician.list("name", 100),
    refetchInterval: 30000,
  });

  const { data: movimientos = [] } = useQuery({
    queryKey: ["admin-dash-movimientos"],
    queryFn: () => base44.entities.FinanzaMovimiento.list("-fecha", 1000),
    refetchInterval: 60000,
  });

  const { data: leads = [] } = useQuery({
    queryKey: ["admin-dash-leads"],
    queryFn: () => base44.entities.PipelineLead.list("-created_date", 200),
    refetchInterval: 30000,
  });

  // ── Finanzas KPIs ──
  const { from, to } = useMemo(() => getDateRange(period), [period]);

  // Finanzas totales (igual que la pestaña de Finanzas — sin filtro de período)
  const { ingresos, materiales, manoObra, gastosOp } = useMemo(() => {
    const sum = (tipo) => movimientos.filter(m => m.tipo === tipo).reduce((s, m) => s + (m.monto || 0), 0);
    return {
      ingresos:   sum("ing"),
      materiales: sum("mat"),
      manoObra:   sum("mob"),
      gastosOp:   sum("gop"),
    };
  }, [movimientos]);

  const gastos = materiales + manoObra + gastosOp;
  const utilidad = ingresos - gastos;
  const margen = ingresos > 0 ? Math.round((utilidad / ingresos) * 100) : 0;

  // Para el chart de 7 días (sigue usando filtro por fecha)
  const movPeriod = useMemo(() =>
    movimientos.filter(m => m.fecha >= from && m.fecha <= to),
  [movimientos, from, to]);

  // ── Órdenes KPIs ──
  const activeTechs = technicians.filter(t => t.active).length;
  const disponibles = technicians.filter(t => t.active && t.status === "disponible").length;
  const inProgressOrders = orders.filter(o =>
    ["confirmado", "tecnico_en_camino", "en_proceso"].includes(o.status)
  ).length;

  const periodOrders = useMemo(
    () => orders.filter(o => o.service_date >= from && o.service_date <= to),
    [orders, from, to]
  );
  const completedPeriod = periodOrders.filter(o => o.status === "completado");
  const avgTicket = completedPeriod.length
    ? Math.round(completedPeriod.reduce((s, o) => s + (o.total_price || 0), 0) / completedPeriod.length)
    : null;

  const last30rated = orders.filter(o => o.client_rating != null).slice(0, 30);
  const avgRating = last30rated.length
    ? (last30rated.reduce((s, o) => s + o.client_rating, 0) / last30rated.length).toFixed(1)
    : null;

  // ── Pipeline KPIs ──
  const leadsActivos = leads.filter(l => !["completados", "perdidos"].includes(l.stage)).length;
  const leadsProgramados = leads.filter(l => l.stage === "programados").length;
  const pipelineValue = leads.reduce((s, l) => s + (l.estimated_amount || 0), 0);

  // ── Today orders ──
  const todayOrders = useMemo(() => orders.filter(o => o.service_date === today), [orders, today]);

  // ── Revenue chart (últimos 7 días basado en movimientos de ingreso) ──
  const revenueChart = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const dateStr = d.toISOString().split("T")[0];
      const label = d.toLocaleDateString("es-MX", { weekday: "short", day: "numeric" });
      const ingDay = movimientos
        .filter(m => m.fecha === dateStr && m.tipo === "ing")
        .reduce((s, m) => s + (m.monto || 0), 0);
      const gastDay = movimientos
        .filter(m => m.fecha === dateStr && m.tipo !== "ing")
        .reduce((s, m) => s + (m.monto || 0), 0);
      return { label, ing: ingDay, gasto: gastDay };
    });
  }, [movimientos]);

  // ── Top services ──
  const topServices = useMemo(() => {
    const map = {};
    orders.forEach(o => {
      (o.services || []).forEach(s => {
        const name = s.service_name || "Desconocido";
        map[name] = (map[name] || 0) + 1;
      });
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([name, count]) => ({ name: name.length > 18 ? name.slice(0, 16) + "…" : name, count }));
  }, [orders]);

  const todayLabel = new Date().toLocaleDateString("es-MX", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });
  const todayCapital = todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1);

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      {!embedded && <AdminSidebar />}

      <div className={embedded ? "flex-1 flex flex-col min-w-0 overflow-x-hidden" : "flex-1 flex flex-col min-w-0 overflow-x-hidden md:ml-[220px] pt-16 md:pt-0"}>

        {/* ── Status bar ── */}
        <div className="sticky top-0 z-30 flex items-center gap-3 flex-wrap px-3 md:px-5 py-2 text-white text-xs font-medium"
          style={{ backgroundColor: "#013144" }}>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            {activeTechs} técnico{activeTechs !== 1 ? "s" : ""} activo{activeTechs !== 1 ? "s" : ""}
          </span>
          <span className="text-white/30">|</span>
          <span className="flex items-center gap-1.5">
            <ClipboardList className="w-3.5 h-3.5 opacity-70" />
            {inProgressOrders} en curso
          </span>
          <span className="text-white/30 hidden sm:inline">|</span>
          <span className="hidden sm:flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5 opacity-70" />
            {leadsActivos} leads activos · ${fmt(pipelineValue)} MXN pipeline
          </span>
          <span className="ml-auto flex items-center gap-1 text-white/50">
            <RefreshCw className="w-3 h-3" />
            {lastUpdated}s
          </span>
        </div>

        {/* ── Page header ── */}
        <div className="px-4 md:px-6 pt-4 md:pt-6 pb-3 md:pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold text-gray-900">Dashboard</h1>
            <p className="text-xs md:text-sm text-gray-400 mt-0.5">{todayCapital}</p>
          </div>
          {/* Period filter */}
          <div className="flex gap-1.5 flex-wrap">
            {PERIODS.map(p => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg transition-all"
                style={period === p.key
                  ? { backgroundColor: "#013144", color: "#fff" }
                  : { backgroundColor: "white", color: "#6B7280", border: "1px solid #D1D5DB" }
                }
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-3 md:px-6 pb-8 space-y-4">

          {/* ── Finanzas KPIs (totales históricos, igual que pestaña Finanzas) ── */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2 px-1">💰 Finanzas totales</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <KpiCard
                emoji="💵" label="Ingresos totales"
                value={`$${fmt(ingresos)}`}
                sub={`${movimientos.filter(m => m.tipo === "ing").length} movimientos`}
                accent="#10B981"
              />
              <KpiCard
                emoji="📤" label="Total gastos"
                value={`$${fmt(gastos)}`}
                sub={`Mat. $${fmt(materiales)} · MO $${fmt(manoObra)}`}
                accent="#EF4444"
              />
              <KpiCard
                emoji={utilidad >= 0 ? "📈" : "📉"} label="Utilidad neta"
                value={`$${fmt(Math.abs(utilidad))}`}
                sub={utilidad >= 0 ? "Ganancia" : "Pérdida"}
                subColor={utilidad >= 0 ? "#15803D" : "#DC2626"}
                accent={utilidad >= 0 ? "#1E3A8A" : "#F59E0B"}
              />
              <KpiCard
                emoji="🎯" label="Margen neto %"
                value={`${margen}%`}
                sub={ingresos > 0 ? "Sobre ingresos totales" : "Sin ingresos"}
                subColor={margen >= 30 ? "#15803D" : margen >= 0 ? "#92400E" : "#DC2626"}
                accent="#7C3AED"
              />
            </div>
          </div>

          {/* ── Operaciones KPIs ── */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2 px-1">📋 Operaciones</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <KpiCard
                emoji="📋" label="Pedidos"
                value={periodOrders.length}
                sub={`${completedPeriod.length} completados`}
                subColor="#15803D"
              />
              <KpiCard
                emoji="⭐" label="Rating"
                value={avgRating ? `${avgRating}/5` : "—"}
                sub="Últimas 30 reseñas"
              />
              <KpiCard
                emoji="👤" label="Técnicos"
                value={`${activeTechs}/${technicians.length}`}
                sub={`${disponibles} disponibles`}
                subColor="#15803D"
              />
              <KpiCard
                emoji="📈" label="Ticket Prom."
                value={avgTicket ? `$${fmt(avgTicket)}` : "—"}
                sub={avgTicket ? "Por servicio" : "Sin datos"}
              />
            </div>
          </div>

          {/* ── Pipeline KPIs ── */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-2 px-1">🔀 Pipeline</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <KpiCard emoji="🔥" label="Leads activos" value={leadsActivos} sub="En proceso" />
              <KpiCard emoji="📅" label="Programados" value={leadsProgramados} sub="Con fecha" subColor="#92400E" />
              <KpiCard
                emoji="💼" label="Valor pipeline"
                value={`$${fmt(pipelineValue)}`}
                sub="Estimado total"
                subColor="#1D4ED8"
              />
              <KpiCard
                emoji="✅" label="Completados"
                value={leads.filter(l => l.stage === "completados").length}
                sub="Total histórico"
                subColor="#15803D"
              />
            </div>
          </div>

          {/* ── Charts ── */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Ingresos vs Gastos 7 días */}
            <div className="bg-white rounded-xl p-4 md:p-5" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
              <h2 className="font-bold text-gray-800 text-sm mb-4">💰 Ingresos vs Gastos (7 días)</h2>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={revenueChart} barSize={14}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F0F0F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 9, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 9, fill: "#9CA3AF" }} axisLine={false} tickLine={false}
                    tickFormatter={v => v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`} />
                  <Tooltip formatter={(v, name) => [`$${v.toLocaleString()}`, name === "ing" ? "Ingreso" : "Gasto"]}
                    contentStyle={{ borderRadius: 8, border: "none", boxShadow: "0 2px 8px rgba(0,0,0,0.1)", fontSize: 12 }} />
                  <Bar dataKey="ing" name="ing" fill="#10B981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="gasto" name="gasto" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Top services */}
            <div className="bg-white rounded-xl p-4 md:p-5" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
              <h2 className="font-bold text-gray-800 text-sm mb-4">🔧 Top servicios por pedidos</h2>
              {topServices.length === 0 ? (
                <div className="flex items-center justify-center h-[200px] text-gray-300 text-sm">Sin datos</div>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={topServices} layout="vertical" barSize={16}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F0F0F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 9, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 9, fill: "#374151" }}
                      axisLine={false} tickLine={false} width={90} />
                    <Tooltip contentStyle={{ borderRadius: 8, border: "none", boxShadow: "0 2px 8px rgba(0,0,0,0.1)", fontSize: 12 }} />
                    <Bar dataKey="count" name="Pedidos" fill="#013144" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* ── Today's orders ── */}
          <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
            <div className="px-4 md:px-5 py-3 md:py-4 border-b border-gray-100 flex items-center justify-between">
              <h2 className="font-bold text-gray-800 text-sm">
                📅 Pedidos de hoy <span className="text-gray-400 font-normal">· {todayOrders.length}</span>
              </h2>
              <Link to="/admin/pedidos" className="text-xs font-semibold text-blue-600 hover:underline">
                Ver todos →
              </Link>
            </div>
            {todayOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-gray-400 gap-2">
                <span className="text-3xl">📭</span>
                <p className="text-sm">Sin pedidos agendados para hoy</p>
              </div>
            ) : (
              /* En móvil: cards apiladas. En desktop: tabla */
              <>
                {/* Mobile cards */}
                <div className="divide-y divide-gray-50 md:hidden">
                  {todayOrders.map(o => (
                    <div key={o.id} className="px-4 py-3 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-800 text-sm truncate">{o.client_name || o.client_email}</p>
                        <p className="text-xs text-gray-400 truncate mt-0.5">
                          {(o.services || []).map(s => s.service_name).join(", ") || "—"}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">{o.technician_name || "Sin asignar"} · {o.service_time || "—"}</p>
                      </div>
                      <StatusBadge status={o.status} />
                    </div>
                  ))}
                </div>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-400 uppercase tracking-wide">
                      <tr>
                        <th className="text-left px-5 py-3">#</th>
                        <th className="text-left px-3 py-3">Cliente</th>
                        <th className="text-left px-3 py-3">Servicio</th>
                        <th className="text-left px-3 py-3">Técnico</th>
                        <th className="text-left px-3 py-3">Hora</th>
                        <th className="text-left px-3 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {todayOrders.map((o, idx) => (
                        <tr key={o.id} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                          <td className="px-5 py-3 text-gray-400 text-xs">{idx + 1}</td>
                          <td className="px-3 py-3 font-medium text-gray-800 max-w-[140px] truncate">
                            {o.client_name || o.client_email}
                          </td>
                          <td className="px-3 py-3 text-gray-500 max-w-[160px] truncate">
                            {(o.services || []).map(s => s.service_name).join(", ") || "—"}
                          </td>
                          <td className="px-3 py-3 text-gray-500">{o.technician_name || "Sin asignar"}</td>
                          <td className="px-3 py-3 text-gray-500">{o.service_time || "—"}</td>
                          <td className="px-3 py-3"><StatusBadge status={o.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
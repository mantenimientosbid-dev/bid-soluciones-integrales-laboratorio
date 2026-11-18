import React, { useState, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, CartesianGrid,
} from "recharts";

const TABS = ["Por mes", "Distribución", "Tendencia"];

const COLORS = {
  ing: "#0f7a45",
  mat: "#f59e0b",
  mob: "#3b82f6",
  gop: "#c0392b",
};

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function fmtY(v) {
  if (v >= 1000000) return `$${(v / 1000000).toFixed(1)}M`;
  if (v >= 1000) return `$${(v / 1000).toFixed(0)}k`;
  return `$${v}`;
}

function fmtTooltip(v) {
  return [`$${Math.round(v).toLocaleString("es-MX")}`, ""];
}

function buildMonthlyData(movimientos) {
  const map = {};
  movimientos.forEach(m => {
    if (!m.fecha) return;
    const d = new Date(m.fecha + "T12:00:00");
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (!map[key]) map[key] = { key, label: MONTHS[d.getMonth()], ing: 0, mat: 0, mob: 0, gop: 0 };
    map[key][m.tipo] = (map[key][m.tipo] || 0) + (m.monto || 0);
  });
  return Object.values(map)
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12)
    .map(d => ({ ...d, gastos: d.mat + d.mob + d.gop, utilidad: d.ing - d.mat - d.mob - d.gop }));
}

function TabPorMes({ data }) {
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
        <YAxis tickFormatter={fmtY} tick={{ fontSize: 11 }} width={48} />
        <Tooltip formatter={(v) => [`$${Math.round(v).toLocaleString("es-MX")}`, ""]} />
        <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
        <Bar dataKey="ing" name="Ingresos" fill={COLORS.ing} radius={[3, 3, 0, 0]} />
        <Bar dataKey="gastos" name="Gastos" fill={COLORS.gop} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function TabDistribucion({ ingresos, materiales, manoObra, gastosOp }) {
  const data = [
    { name: "Ingresos",     value: ingresos,   color: COLORS.ing },
    { name: "Materiales",   value: materiales,  color: COLORS.mat },
    { name: "Mano de Obra", value: manoObra,    color: COLORS.mob },
    { name: "Gastos Op.",   value: gastosOp,    color: COLORS.gop },
  ].filter(d => d.value > 0);

  if (!data.length) return <Empty />;
  return (
    <div className="flex flex-col sm:flex-row items-center gap-4">
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie data={data} dataKey="value" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3}>
            {data.map((d, i) => <Cell key={i} fill={d.color} />)}
          </Pie>
          <Tooltip formatter={(v) => [`$${Math.round(v).toLocaleString("es-MX")}`, ""]} />
        </PieChart>
      </ResponsiveContainer>
      <div className="flex flex-col gap-2 min-w-[130px]">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ background: d.color }} />
            <span className="text-gray-600">{d.name}</span>
            <span className="ml-auto font-semibold text-gray-800">${Math.round(d.value).toLocaleString("es-MX")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TabTendencia({ data }) {
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
        <YAxis tickFormatter={fmtY} tick={{ fontSize: 11 }} width={48} />
        <Tooltip formatter={(v) => [`$${Math.round(v).toLocaleString("es-MX")}`, ""]} />
        <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
        <Line type="monotone" dataKey="ing" name="Ingresos" stroke={COLORS.ing} strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="utilidad" name="Utilidad" stroke="#7c3aed" strokeWidth={2} dot={false} strokeDasharray="4 2" />
      </LineChart>
    </ResponsiveContainer>
  );
}

function TopCategorias({ movimientos }) {
  const catMap = useMemo(() => {
    const map = {};
    movimientos.filter(m => m.tipo !== "ing" && m.categoria).forEach(m => {
      map[m.categoria] = (map[m.categoria] || 0) + (m.monto || 0);
    });
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }));
  }, [movimientos]);

  if (!catMap.length) return null;

  const max = catMap[0]?.value || 1;

  return (
    <div className="bg-white rounded-xl shadow-sm p-5 mt-4">
      <h3 className="font-bold text-gray-800 text-sm mb-4">Gastos por categoría (top 8)</h3>
      <div className="space-y-2">
        {catMap.map((c, i) => (
          <div key={i} className="flex items-center gap-3">
            <span className="text-xs text-gray-500 w-28 truncate shrink-0">{c.name}</span>
            <div className="flex-1 bg-gray-100 rounded-full h-2">
              <div
                className="h-2 rounded-full"
                style={{ width: `${(c.value / max) * 100}%`, background: COLORS.gop }}
              />
            </div>
            <span className="text-xs font-semibold text-gray-700 w-20 text-right tabular-nums">
              ${Math.round(c.value).toLocaleString("es-MX")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Empty() {
  return <div className="flex items-center justify-center h-40 text-gray-400 text-sm">Sin datos aún</div>;
}

export default function GraficasFinanzas({ movimientos, ingresos, materiales, manoObra, gastosOp }) {
  const [tab, setTab] = useState(0);
  const monthlyData = useMemo(() => buildMonthlyData(movimientos), [movimientos]);

  return (
    <div>
      <div className="bg-white rounded-xl shadow-sm p-5">
        <div className="flex gap-1 mb-4 flex-wrap">
          {TABS.map((t, i) => (
            <button
              key={i}
              onClick={() => setTab(i)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === i ? "bg-[#1E3A8A] text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === 0 && <TabPorMes data={monthlyData} />}
        {tab === 1 && <TabDistribucion ingresos={ingresos} materiales={materiales} manoObra={manoObra} gastosOp={gastosOp} />}
        {tab === 2 && <TabTendencia data={monthlyData} />}
      </div>
      <TopCategorias movimientos={movimientos} />
    </div>
  );
}
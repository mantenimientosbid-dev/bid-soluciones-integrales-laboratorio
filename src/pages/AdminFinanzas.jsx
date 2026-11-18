import React, { useState, useMemo } from "react";
import AdminSidebar from "../components/AdminSidebar";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { TrendingUp, TrendingDown, DollarSign, Percent } from "lucide-react";
import MovimientoForm from "../components/finanzas/MovimientoForm";
import EstadoResultados from "../components/finanzas/EstadoResultados";
import GraficasFinanzas from "../components/finanzas/GraficasFinanzas";
import TabMovimientos from "../components/finanzas/TabMovimientos";
import TabProyectos from "../components/finanzas/TabProyectos";
import TabRecibos from "../components/finanzas/TabRecibos";

const TABS = [
  { key: "general",     label: "General" },
  { key: "proyectos",   label: "Proyectos" },
  { key: "movimientos", label: "Movimientos" },
  { key: "recibos",     label: "Recibos" },
];

function KpiCard({ icon: Icon, iconBg, value, label }) {
  return (
    <div className="bg-white rounded-xl p-4 flex items-center gap-4 shadow-sm">
      <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: iconBg }}>
        <Icon className="w-5 h-5 text-white" />
      </div>
      <div>
        <p className="text-lg font-extrabold text-gray-900 leading-tight">{value}</p>
        <p className="text-xs text-gray-400 mt-0.5">{label}</p>
      </div>
    </div>
  );
}

function Proximamente() {
  return (
    <div className="flex flex-col items-center justify-center py-32 text-gray-400 gap-3">
      <p className="text-2xl font-bold">Próximamente</p>
      <p className="text-sm">Esta sección está en desarrollo</p>
    </div>
  );
}

function TabGeneral() {
  const { data: movimientos = [] } = useQuery({
    queryKey: ["finanza-movimientos"],
    queryFn: () => base44.entities.FinanzaMovimiento.list("-fecha", 1000),
  });

  const { ingresos, materiales, manoObra, gastosOp } = useMemo(() => {
    const sum = (tipo) => movimientos.filter(m => m.tipo === tipo).reduce((s, m) => s + (m.monto || 0), 0);
    return {
      ingresos:   sum("ing"),
      materiales: sum("mat"),
      manoObra:   sum("mob"),
      gastosOp:   sum("gop"),
    };
  }, [movimientos]);

  const totalGastos = materiales + manoObra + gastosOp;
  const utilNeta    = ingresos - totalGastos;
  const margenNeto  = ingresos > 0 ? Math.round((utilNeta / ingresos) * 100) : 0;

  const fmt = v => `$${Math.round(v).toLocaleString("es-MX")}`;

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard icon={TrendingUp}   iconBg="#16A34A" value={fmt(ingresos)}    label="Ingresos totales" />
        <KpiCard icon={TrendingDown} iconBg="#DC2626" value={fmt(totalGastos)} label="Total gastos" />
        <KpiCard icon={DollarSign}   iconBg="#1E3A8A" value={fmt(utilNeta)}    label="Utilidad neta" />
        <KpiCard icon={Percent}      iconBg="#7C3AED" value={`${margenNeto}%`} label="Margen neto %" />
      </div>

      {/* Formulario + Estado de Resultados */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <MovimientoForm />
        <EstadoResultados
          ingresos={ingresos}
          materiales={materiales}
          manoObra={manoObra}
          gastosOp={gastosOp}
        />
      </div>

      {/* Gráficas */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <GraficasFinanzas
          movimientos={movimientos}
          ingresos={ingresos}
          materiales={materiales}
          manoObra={manoObra}
          gastosOp={gastosOp}
        />
        <div />
      </div>
    </div>
  );
}

export default function AdminFinanzas() {
  const [tab, setTab] = useState("general");

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">

        {/* Header */}
        <div className="px-4 sm:px-6 pt-6 pb-4">
          <h1 className="text-2xl font-extrabold text-gray-900">Finanzas</h1>
          <p className="text-sm text-gray-400 mt-0.5">Gestión financiera del negocio</p>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 border-b border-gray-200 bg-white overflow-x-auto">
          <div className="flex gap-0 min-w-max">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-5 py-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  tab === t.key
                    ? "border-[#1E3A8A] text-[#1E3A8A]"
                    : "border-transparent text-gray-500 hover:text-gray-800"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 px-4 sm:px-6 py-6">
          {tab === "general"     && <TabGeneral />}
          {tab === "proyectos"   && <TabProyectos />}
          {tab === "movimientos" && <TabMovimientos />}
          {tab === "recibos"     && <TabRecibos />}
        </div>

      </div>
    </div>
  );
}
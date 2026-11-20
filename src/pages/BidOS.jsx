import React from "react";
import { Link } from "react-router-dom";
import {
  Users, HardHat, MapPin, Truck, Package, ShoppingCart, Boxes,
  UserCog, Building2, Sparkles, CalendarRange, LineChart, Layers
} from "lucide-react";
import AdminSidebar from "@/components/AdminSidebar";

const ACTIVE_MODULES = [
  { key: "clientes",    label: "Clientes",      desc: "Maestro de clientes",         icon: Users,      to: "/bidos/clientes" },
  { key: "biders",      label: "Biders",        desc: "Maestro de trabajadores",     icon: HardHat,    to: "/bidos/biders" },
  { key: "ciudades",    label: "Ciudades",      desc: "Regiones y sucursales",       icon: MapPin,     to: "/bidos/ciudades" },
  { key: "proveedores", label: "Proveedores",   desc: "Directorio de proveedores",   icon: Truck,      to: "/bidos/proveedores" },
  { key: "materiales",  label: "Materiales",    desc: "Catálogo maestro",            icon: Package,    to: "/bidos/materiales" },
  { key: "compras",     label: "Compras",       desc: "Órdenes de compra",          icon: ShoppingCart, to: "/bidos/compras" },
  { key: "inventario",  label: "Inventario",    desc: "Existencias por ciudad",      icon: Boxes,      to: "/bidos/inventario" },
  { key: "visual",      label: "Visual Studio AI", desc: "Simulación visual con IA", icon: Sparkles,   to: "/visual-studio" },
];

const COMING_SOON = [
  { label: "Portal Bider",      desc: "Acceso para biders",     icon: UserCog,      to: null },
  { label: "Portal Cliente",    desc: "Autogestión de clientes",icon: Building2,   to: null },
  { label: "IA BID",            desc: "Asistencia inteligente",  icon: Sparkles,     to: null },
  { label: "Calendario Maestro",desc: "Agenda unificada",        icon: CalendarRange,to: null },
  { label: "Reportes BI",       desc: "Inteligencia de negocio", icon: LineChart,    to: null },
];

export default function BidOS() {
  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-4 md:px-6 pt-5 md:pt-8 pb-5 border-b border-gray-200 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: "#013144" }}>
              <Layers className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 leading-none">BID OS</h1>
              <p className="text-sm text-gray-400 mt-1">Sistema operativo interno · Soluciones Integrales BID</p>
            </div>
          </div>
        </div>

        <div className="p-4 md:p-6 overflow-auto">
          {/* Módulos activos */}
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Módulos activos</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4 mb-8">
            {ACTIVE_MODULES.map(m => (
              <Link
                key={m.key}
                to={m.to}
                className="group bg-white rounded-2xl border border-gray-200 p-4 md:p-5 hover:shadow-lg hover:border-[#013144]/30 transition-all"
              >
                <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3 group-hover:scale-110 transition-transform" style={{ backgroundColor: "#013144" }}>
                  <m.icon className="w-5 h-5 text-white" />
                </div>
                <h3 className="font-bold text-gray-900 text-sm md:text-base">{m.label}</h3>
                <p className="text-xs text-gray-400 mt-0.5">{m.desc}</p>
              </Link>
            ))}
          </div>

          {/* Próximamente */}
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Próximamente</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
            {COMING_SOON.map(m => (
              <div key={m.label} className="bg-white/60 rounded-2xl border border-dashed border-gray-200 p-4 md:p-5 opacity-70">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3 bg-gray-100">
                  <m.icon className="w-5 h-5 text-gray-400" />
                </div>
                <h3 className="font-bold text-gray-500 text-sm md:text-base">{m.label}</h3>
                <p className="text-xs text-gray-400 mt-0.5">{m.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
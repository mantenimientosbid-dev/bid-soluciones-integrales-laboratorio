import React, { useState, useEffect } from "react";
import { Link, useLocation, Navigate } from "react-router-dom";
import {
  LayoutDashboard, ShoppingBag, Users, Wrench, UserCheck,
  Settings, Camera, DollarSign, BarChart2, LogOut, Cog, TrendingUp,
  CalendarDays, HardHat, Compass, Package, LineChart, Clock, Timer, Crown, FileText,
  Menu, X, Layers, MapPin, Truck, ShoppingCart, Boxes, Bell, ExternalLink, ClipboardCheck, Wallet, Brain, Sparkles
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAdminLiveNotifications } from "@/hooks/useAdminLiveNotifications";
import { useObraAccess } from "@/hooks/useObraAccess";
import { isArqPathAllowed } from "@/lib/arquitectoScope";
import CotizacionVozModal from "@/components/cotizacion/CotizacionVozModal";

const NAV_ITEMS = [
  { label: "Inicio",         icon: LayoutDashboard, to: "/admin/inicio" },
  { label: "Pipeline",       icon: TrendingUp,      to: "/admin/pipeline" },
  { label: "Técnicos",       icon: Wrench,          to: "/admin/tecnicos" },
  { label: "Solicitudes Bider", icon: UserCheck,     to: "/admin/solicitudes-bider" },
  { label: "Servicios",      icon: Settings,        to: "/admin/servicios" },
  { label: "Fichas info",    icon: FileText,        to: "/admin/fichas" },
  { label: "HomeScan",       icon: Camera,          to: "/admin/homescan-v2" },
  { label: "Finanzas",       icon: DollarSign,      to: "/admin/finanzas" },
  { label: "Configuración",  icon: Cog,             to: "/admin/configuracion" },
  { label: "Membresías",     icon: Crown,            to: "/admin/membresias" },
];

const OPS_ITEMS = [
  { label: "Responsable de obra", icon: HardHat, to: "/arquitecto" },
  { label: "Finanzas RO", icon: Wallet, to: "/arquitecto/finanzas" },
  { label: "Trabajos por asignar", icon: ClipboardCheck, to: "/admin/trabajos-por-asignar" },
  { label: "Calendario",     icon: CalendarDays,  to: "/OpsCalendar" },
  { label: "Recursos",       icon: HardHat,       to: "/OpsResources" },
  { label: "Ruta Crítica",   icon: Compass,       to: "/OpsCriticalPath" },
  { label: "Materiales",     icon: Package,       to: "/OpsMaterials" },
  { label: "Intelig. Materiales", icon: LineChart, to: "/materiales/inteligencia" },
  { label: "Aprendizaje BIDAI", icon: Brain,       to: "/aprendizaje-bidai" },
  { label: "Mapa GPS",       icon: MapPin,        to: "/admin/techmap" },
  { label: "Notificaciones", icon: Bell,          to: "/admin/notifications" },
  { label: "Historial",      icon: Clock,         to: "/OpsAudit" },
  { label: "Tiempos",         icon: Timer,         to: "/admin/tiempos" },
];

const BIDOS_ITEMS = [
  { label: "BID OS Hub",   icon: Layers,   to: "/bidos" },
  { label: "Clientes",     icon: Users,    to: "/bidos/clientes" },
  { label: "Ciudades",     icon: MapPin,   to: "/bidos/ciudades" },
  { label: "Proveedores",  icon: Truck,    to: "/bidos/proveedores" },
  { label: "Compras",      icon: ShoppingCart, to: "/bidos/compras" },
  { label: "Inventario",   icon: Boxes,    to: "/bidos/inventario" },
];

function SidebarContent({ user, initial, onNavigate, isArq }) {
  const location = useLocation();
  const [bidaiOpen, setBidaiOpen] = useState(false);
  const { unread } = useAdminLiveNotifications(true);
  const { data: pendingCount = 0 } = useQuery({
    queryKey: ["trabajos-por-asignar-count"],
    queryFn: async () => {
      try {
        const orders = await base44.entities.ServiceOrder.filter({ status: "confirmado" }, "-created_date", 200);
        return orders.filter(o => !o.technician_id).length;
      } catch { return 0; }
    },
    refetchInterval: 30000,
  });

  const renderLink = ({ label, icon: Icon, to }) => {
    const isActive = location.pathname === to || location.pathname.startsWith(to + "/");
    return (
      <Link
        key={to}
        to={to}
        onClick={onNavigate}
        className="flex items-center gap-3 text-sm font-medium transition-all rounded-lg"
        style={{
          padding: "10px 16px",
          borderRadius: 8,
          backgroundColor: isActive ? "#FFCC16" : "transparent",
          color: isActive ? "#013144" : "rgba(255,255,255,0.85)",
          fontWeight: isActive ? 700 : 500,
        }}
        onMouseEnter={e => { if (!isActive) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.08)"; }}
        onMouseLeave={e => { if (!isActive) e.currentTarget.style.backgroundColor = "transparent"; }}
      >
        <Icon className="w-4 h-4 shrink-0" style={{ opacity: isActive ? 1 : 0.7 }} />
        {label}
        {to === "/admin/notifications" && unread > 0 && (
          <span
            className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center"
            style={{ backgroundColor: "#EF4444", color: "#fff", fontSize: 10, fontWeight: 700 }}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
        {to === "/admin/trabajos-por-asignar" && pendingCount > 0 && (
          <span
            className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center"
            style={{ backgroundColor: "#FFCC16", color: "#013144", fontSize: 10, fontWeight: 800 }}
          >
            {pendingCount > 9 ? "9+" : pendingCount}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex flex-col h-full" style={{ backgroundColor: "#013144" }}>
      {/* Header */}
      <div className="px-5 pt-6 pb-5 border-b border-white/10">
        <p className="text-2xl font-extrabold text-white leading-none">BID</p>
        <p className="mt-1 text-white" style={{ fontSize: 11, opacity: 0.6 }}>
          {isArq ? "Panel de Obra" : "Panel de Administración"}
        </p>
      </div>

      {/* User Profile */}
      <div className="px-5 py-4 border-b border-white/10 flex items-center gap-3">
        <div
          className="flex items-center justify-center rounded-full shrink-0 font-bold"
          style={{ width: 36, height: 36, backgroundColor: "#FFCC16", color: "#013144", fontSize: 16 }}
        >
          {initial}
        </div>
        <div className="min-w-0">
          <p className="text-white font-bold text-sm truncate">
            {user?.full_name || "Administrador"}
          </p>
          <p className="text-white text-xs" style={{ opacity: 0.5 }}>{isArq ? "Responsable de obra" : "Administrador"}</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-3 px-3 space-y-0.5 overflow-y-auto">
        {(isArq ? [{ label: "Pipeline", icon: TrendingUp, to: "/admin/pipeline" }] : NAV_ITEMS).map(renderLink)}

        {/* Separador Operaciones */}
        <div className="pt-4 pb-1 px-2">
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", letterSpacing: "0.08em", fontWeight: 600 }}>
            OPERACIONES
          </p>
        </div>

        {isArq && (
          <button
            onClick={() => setBidaiOpen(true)}
            className="w-full flex items-center gap-3 text-sm font-bold transition-all rounded-lg mb-1"
            style={{
              padding: "10px 16px",
              borderRadius: 8,
              backgroundColor: "#FFCC16",
              color: "#013144",
            }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = "#FFD93D"}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = "#FFCC16"}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            BID AI
          </button>
        )}

        {OPS_ITEMS.map(renderLink)}

        {!isArq && (
          <>
            {/* Separador BID OS */}
            <div className="pt-4 pb-1 px-2">
              <p style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", letterSpacing: "0.08em", fontWeight: 600 }}>
                BID OS
              </p>
            </div>

            {BIDOS_ITEMS.map(renderLink)}
          </>
        )}
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t border-white/10">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-3 w-full rounded-lg text-xs font-medium transition-all mb-1"
          style={{ padding: "8px 16px", color: "rgba(255,255,255,0.4)" }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.08)"}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          Abrir sitio público
        </Link>
        <button
          onClick={() => { onNavigate?.(); base44.auth.logout("/"); }}
          className="flex items-center gap-3 w-full rounded-lg text-sm font-medium transition-all"
          style={{ padding: "10px 16px", color: "rgba(255,255,255,0.5)" }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.08)"}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = "transparent"}
        >
          <LogOut className="w-4 h-4 shrink-0" />
          Cerrar sesión
        </button>
      </div>

      {isArq && (
        <CotizacionVozModal
          open={bidaiOpen}
          onClose={() => setBidaiOpen(false)}
        />
      )}
    </div>
  );
}

export default function AdminSidebar() {
  const [user, setUser] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bidaiOpen, setBidaiOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const { data: access } = useObraAccess();
  const isArq = !!access?.canAccess && access?.role === "arquitecto";

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Guard: el arquitecto solo puede estar en su dashboard, Pipeline, Trabajos por
  // asignar y Operaciones. Cualquier otra ruta admin/BID OS por URL directa -> /arquitecto.
  if (isArq && !isArqPathAllowed(location.pathname)) {
    return <Navigate to="/arquitecto" replace />;
  }

  const initial = user?.full_name?.charAt(0)?.toUpperCase() || "A";

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className="hidden md:flex flex-col shrink-0 fixed left-0 top-0 bottom-0"
        style={{ width: 220, zIndex: 40 }}
      >
        <SidebarContent user={user} initial={initial} isArq={isArq} />
      </aside>

      {/* Mobile/tablet toggle button */}
      <div className="md:hidden fixed top-3 left-3 z-50">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              size="icon"
              className="w-11 h-11 rounded-xl shadow-lg"
              style={{ backgroundColor: "#013144" }}
            >
              <Menu className="w-5 h-5 text-white" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 p-0" style={{ backgroundColor: "#013144" }}>
            <SidebarContent user={user} initial={initial} isArq={isArq} onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      {/* Botón flotante BID AI — mismo comportamiento para admin y arquitecto.
          Abre CotizacionVozModal sin lead ligado (cotización por voz rápida). */}
      <button
        onClick={() => setBidaiOpen(true)}
        className="md:hidden fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full shadow-lg"
        style={{ backgroundColor: "#FFCC16", color: "#013144", padding: "12px 18px", fontWeight: 800 }}
      >
        <Sparkles className="w-5 h-5" />
        BID AI
      </button>
      <CotizacionVozModal
        open={bidaiOpen}
        onClose={() => setBidaiOpen(false)}
      />
    </>
  );
}
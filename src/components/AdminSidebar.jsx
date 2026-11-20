import React, { useState, useEffect } from "react";
import { Link, useLocation, Navigate } from "react-router-dom";
import { Menu, Sparkles, ExternalLink, LogOut } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAdminLiveNotifications } from "@/hooks/useAdminLiveNotifications";
import { useObraAccess } from "@/hooks/useObraAccess";
import { isArqPathAllowed } from "@/lib/arquitectoScope";
import { usePreview } from "@/lib/previewMode";
import { SIDEBAR_GROUPS } from "@/components/admin/sidebarNavConfig";
import SidebarNavGroup from "@/components/admin/SidebarNavGroup";
import TestProfilesPanel from "@/components/admin/TestProfilesPanel";
import CotizacionVozModal from "@/components/cotizacion/CotizacionVozModal";

// Cuenta administrativa maestra (misma regla que Layout.jsx).
const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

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

  const isAdmin = user?.role === "admin" || user?.email === ADMIN_EMAIL;

  // Vista previa: al simular Arquitecto la navegación se acota igual que la suya.
  // Es solo presentación; los permisos reales siguen siendo del admin conectado.
  const { profile } = usePreview();
  const arqView = isArq || profile?.id === "arquitecto";

  // Grupos visibles según el perfil mostrado: el arquitecto solo ve lo permitido
  // por arquitectoScope (misma regla que el guard de rutas).
  const groups = SIDEBAR_GROUPS
    .filter((g) => !arqView || !g.adminOnly)
    .map((g) => ({ ...g, items: g.items.filter((i) => !arqView || isArqPathAllowed(i.to)) }))
    .filter((g) => g.items.length > 0);

  const matches = (to) => location.pathname === to || location.pathname.startsWith(to + "/");
  const activeTo = groups
    .flatMap((g) => g.items)
    .filter((i) => matches(i.to))
    .sort((a, b) => b.to.length - a.to.length)[0]?.to;

  const [openGroups, setOpenGroups] = useState(() => {
    const initialOpen = { general: true };
    groups.forEach((g) => { if (g.items.some((i) => matches(i.to))) initialOpen[g.id] = true; });
    return initialOpen;
  });

  // El grupo de la ruta activa se abre solo.
  useEffect(() => {
    groups.forEach((g) => {
      if (g.items.some((i) => matches(i.to))) {
        setOpenGroups((prev) => (prev[g.id] ? prev : { ...prev, [g.id]: true }));
      }
    });
  }, [location.pathname]);

  const badges = { notifications: unread, pending: pendingCount };

  return (
    <div className="flex flex-col h-full" style={{ backgroundColor: "#013144" }}>
      {/* Header */}
      <div className="px-5 pt-6 pb-5 border-b border-white/10">
        <p className="text-2xl font-extrabold text-white leading-none">BID</p>
        <p className="mt-1 text-white" style={{ fontSize: 11, opacity: 0.6 }}>
          {arqView ? "Panel de Obra" : "Panel de Administración"}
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
          <p className="text-white text-xs" style={{ opacity: 0.5 }}>{arqView ? "Responsable de obra" : "Administrador"}</p>
        </div>
      </div>

      {/* Selector de perfiles de prueba — solo administradores */}
      {isAdmin && !isArq && (
        <div className="px-3 pt-3">
          <TestProfilesPanel onNavigate={onNavigate} />
        </div>
      )}

      {/* Nav */}
      <nav className="flex-1 py-3 px-3 overflow-y-auto">
        {groups.map((group) => (
          <SidebarNavGroup
            key={group.id}
            group={group}
            open={!!openGroups[group.id]}
            onToggle={() => setOpenGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
            activeTo={activeTo}
            onNavigate={onNavigate}
            badges={badges}
          />
        ))}

        {arqView && (
          <button
            onClick={() => setBidaiOpen(true)}
            className="w-full flex items-center gap-3 text-sm font-bold transition-all rounded-lg mt-3"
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

      {arqView && (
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
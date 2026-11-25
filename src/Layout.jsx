import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import UserMenu from "./components/UserMenu";
import { useBiderRole } from "@/hooks/useBiderRole";
import { useObraAccess } from "@/hooks/useObraAccess";
import { usePreview } from "@/lib/previewMode";
import {
  Home, Search, ClipboardList, Building2, User,
  Menu, LogOut, LayoutDashboard, Wrench, Camera, LayoutGrid, LogIn, UserPlus, MapPin,
  BarChart2, Settings, Users, MoreHorizontal, GitBranch, FileText, CreditCard, Calendar, HardHat, Crown,
  Info, Mail
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

const adminMobileMenuItems = [
  { name: "Inicio",        path: "/admin/inicio",       icon: LayoutDashboard },
  { name: "Pedidos",       path: "/admin/pedidos",       icon: ClipboardList },
  { name: "Pipeline",      path: "/admin/pipeline",      icon: GitBranch },
  { name: "Clientes",      path: "/bidos/clientes",      icon: Users },
  { name: "Técnicos",      path: "/admin/tecnicos",      icon: Users },
  { name: "Servicios",     path: "/admin/servicios",     icon: Search },
  { name: "HomeScan",      path: "/admin/homescan-v2",   icon: Camera },
  { name: "Finanzas",      path: "/admin/finanzas",      icon: LayoutGrid },
  { name: "Analytics",     path: "/admin/analytics",     icon: BarChart2 },
  { name: "Configuración", path: "/admin/configuracion", icon: Settings },
];

// Navegación primaria del cliente (escritorio, top bar limpia)
const clientPrimaryNav = [
  { name: "Inicio", path: "/", icon: Home },
  { name: "Mis servicios", page: "MyOrders", icon: ClipboardList },
  { name: "Mis cotizaciones", path: "/mis-cotizaciones", icon: FileText },
  { name: "Agendar", page: "BookService", icon: Calendar },
];

// Accesos secundarios (dentro del menú ☰)
const clientSecondaryNav = [
  { name: "Pagos", path: "/mis-pagos", icon: CreditCard },
  { name: "Propiedades", page: "MyProperties", icon: Building2 },
  { name: "Condominio", path: "/condo/landing", icon: Building2 },
  { name: "Catálogo de servicios", page: "ServiceCatalog", icon: Search },
  { name: "Mi membresía", path: "/mi-membresia", icon: Crown },
  { name: "Adquirir membresía", path: "/membresia", icon: Crown },
  { name: "Acerca de", path: "/about", icon: Info },
  { name: "Contacto", path: "/contact", icon: Mail },
  { name: "Perfil", page: "Profile", icon: User },
];

// Bottom tab bar del cliente (móvil)
const clientBottomNav = [
  { name: "Inicio", path: "/", icon: Home },
  { name: "Servicios", page: "MyOrders", icon: ClipboardList },
  { name: "Cotizaciones", path: "/mis-cotizaciones", icon: FileText },
  { name: "Pagos", path: "/mis-pagos", icon: CreditCard },
  { name: "Perfil", page: "Profile", icon: User },
];

const clientNav = clientPrimaryNav;

const adminNav = [
  { name: "Inicio", path: "/admin/inicio", icon: LayoutDashboard },
  { name: "Servicios", path: "/admin/servicios", icon: Search },
  { name: "Órdenes", path: "/admin/pedidos", icon: ClipboardList },
  { name: "Finanzas", path: "/admin/finanzas", icon: LayoutGrid },
  { name: "Clientes", path: "/bidos/clientes", icon: Users },
  { name: "Mapa GPS", path: "/admin/techmap", icon: MapPin },
];

export default function Layout({ children, currentPageName }) {
  const inVisualEditor = currentPageName === "VisualStudioSession";
  const [user, setUser] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  const ADMIN_EMAIL = "mantenimientosbid@gmail.com";
  const isAdmin = user?.role === "admin" || user?.email === ADMIN_EMAIL;
  const { isTechnician } = useBiderRole(user);
  const { data: obraAccess } = useObraAccess();
  const { isPreview } = usePreview();
  const isArquitecto = !!obraAccess?.canAccess && obraAccess?.role === "arquitecto";
  const isAdminPage = currentPageName?.startsWith("Admin") || location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/Ops") || location.pathname.startsWith("/bidos") ||
    location.pathname.startsWith("/visual-studio");
  const nav = isAdminPage ? adminNav : clientPrimaryNav;

  // Enrutado por rol al entrar: admin -> panel admin; técnico activo -> dashboard del técnico
  useEffect(() => {
    if (!user || isPreview) return; // en vista previa no se rebota al panel admin
    const landingPaths = ["/", "/Dashboard", "/Home"];
    if (!landingPaths.includes(location.pathname)) return;
    if (isAdmin) { navigate("/admin/inicio", { replace: true }); return; }
    if (isArquitecto) { navigate("/arquitecto", { replace: true }); return; }
    if (isTechnician) { navigate("/bider/dashboard", { replace: true }); }
  }, [user, isAdmin, isArquitecto, isTechnician, location.pathname]);

  const hiddenLayoutPages = ["BookService", "OrderTracking"];
  const hideNav = hiddenLayoutPages.includes(currentPageName);
  const hideFullHeader = false; // Header always visible on mobile

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top Header — always visible on mobile, hidden on desktop for certain pages */}
      <header className={`fixed top-0 left-0 right-0 z-50 bg-[#1E3A8A] backdrop-blur-xl border-b border-white/10 ${hideNav ? "lg:hidden" : ""}`}>
          <div className="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2">
              <img
                src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png"
                alt="BID Soluciones Integrales"
                className="h-16 w-auto"
              />
            </Link>

            {/* Desktop Nav — hidden on special pages */}
            <nav className={`${hideNav ? "hidden" : "hidden lg:flex"} items-center gap-1`}>
              {nav.map((item) => {
                const itemPath = item.path || createPageUrl(item.page);
                const isActive = location.pathname === itemPath;
                return (
                  <Link
                    key={item.name}
                    to={itemPath}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium transition-all ${
                      isActive
                        ? "bg-white/15 text-[#F59E0B]"
                      : "text-white/80 hover:text-white hover:bg-white/10"
                    }`}
                  >
                    <item.icon className="w-4 h-4" />
                    {item.name}
                  </Link>
                );
              })}
              {isAdmin && !isAdminPage && (
                <Link to="/admin/dashboard" className="ml-2 flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium text-white/70 hover:text-white hover:bg-white/10">
                  <LayoutDashboard className="w-4 h-4" />
                  Admin
                </Link>
              )}
              {isAdmin && isAdminPage && (
                <Link to={createPageUrl("Home")} className="ml-2 flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium text-white/70 hover:text-white hover:bg-white/10">
                  <Home className="w-4 h-4" />
                  App
                </Link>
              )}
              {!isAdminPage && (
                <>
                  <Link
                    to="/HomeScanLanding"
                    className="ml-2 flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-[#F59E0B] text-[#1E2A5A]"
                  >
                    <Camera className="w-4 h-4 text-blue-400" />
                    Home Scan
                  </Link>
                  {isTechnician ? (
                    <Link
                      to="/bider/dashboard"
                      className="ml-1 flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-white/15 text-[#F59E0B] hover:bg-white/20 transition-all"
                    >
                      <Wrench className="w-4 h-4" />
                      Mi trabajo
                    </Link>
                  ) : !user ? (
                    <Link
                      to="/bider"
                      className="ml-1 flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold border border-white/30 text-white hover:bg-white/10 transition-all"
                    >
                      <Wrench className="w-4 h-4" />
                      Quiero ser Bider
                    </Link>
                  ) : null}
                </>
              )}
            </nav>

            {/* Right side: Auth buttons always visible */}
            <div className="flex items-center gap-2">
              {user ? (
                <UserMenu user={user} />
              ) : (
                <>
                  <button
                    onClick={() => navigate("/auth")}
                    className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl text-white hover:bg-white/10 transition-all"
                  >
                    <LogIn className="w-5 h-5" />
                    <span className="text-[10px] font-medium">Iniciar sesión</span>
                  </button>
                  <button
                    onClick={() => navigate("/auth?mode=register")}
                    className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl text-[#F59E0B] hover:bg-white/10 transition-all"
                  >
                    <UserPlus className="w-5 h-5" />
                    <span className="text-[10px] font-medium">Crear cuenta</span>
                  </button>
                </>
              )}

              {/* Menu — always visible */}
              <div>
              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white">
                    <Menu className="w-6 h-6 text-white" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-72 p-0">
                  <div className="p-6">
                    <div className="flex items-center gap-2 mb-8">
                      <img
                        src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png"
                        alt="BID"
                        className="h-10 w-auto"
                        style={{filter: 'invert(1) sepia(1) saturate(3) hue-rotate(5deg)'}}
                      />
                    </div>
                    <nav className="space-y-1">
                      {(isAdmin ? adminMobileMenuItems : clientSecondaryNav.map(i => ({ name: i.name, path: i.path || createPageUrl(i.page), icon: i.icon }))).map((item) => {
                        const itemPath = item.path;
                        const isActive = location.pathname === itemPath;
                        return (
                          <Link
                            key={item.name}
                            to={itemPath}
                            onClick={() => setMobileOpen(false)}
                            className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                              isActive
                                ? "bg-[#1E3A8A]/10 text-[#1E3A8A]"
                                : "text-[#4A4A4A] hover:bg-[#F4F4F4]"
                            }`}
                          >
                            <item.icon className="w-5 h-5" />
                            {item.name}
                          </Link>
                        );
                      })}
                    </nav>
                    {!isAdmin && (
                      <Link
                        to="/HomeScanLanding"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 mt-3 rounded-xl text-sm font-semibold bg-[#F59E0B] text-[#1E2A5A]"
                      >
                        <Camera className="w-5 h-5 text-blue-400" />
                        BID Home Scan
                        <span className="ml-auto text-xs bg-blue-600 text-white px-2 py-0.5 rounded-full">Nuevo</span>
                      </Link>
                    )}
                    {!isAdmin && isTechnician && (
                      <Link
                        to="/bider/dashboard"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 mt-2 rounded-xl text-sm font-bold text-white"
                        style={{ backgroundColor: "#013144" }}
                      >
                        <Wrench className="w-5 h-5" style={{ color: "#FFCC16" }} />
                        Mi trabajo / Dashboard de técnico
                      </Link>
                    )}
                    {!isAdmin && isArquitecto && (
                      <Link
                        to="/arquitecto"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-3 px-4 py-3 mt-2 rounded-xl text-sm font-bold text-white"
                        style={{ backgroundColor: "#013144" }}
                      >
                        <HardHat className="w-5 h-5" style={{ color: "#FFCC16" }} />
                        Mi trabajo / Responsable de obra
                      </Link>
                    )}
                    {!user && (
                      <div className="mt-6 space-y-2">
                        <button
                          onClick={() => { setMobileOpen(false); navigate("/auth"); }}
                          className="w-full px-4 py-3 rounded-xl text-sm font-semibold border border-[#1E3A8A] text-[#1E3A8A] hover:bg-[#1E3A8A]/5 transition-all"
                        >
                          Iniciar sesión
                        </button>
                        <button
                          onClick={() => { setMobileOpen(false); navigate("/auth?mode=register"); }}
                          className="w-full px-4 py-3 rounded-xl text-sm font-bold bg-[#F59E0B] text-[#1E2A5A] hover:bg-[#fbbf24] transition-all"
                        >
                          Crear cuenta
                        </button>
                      </div>
                    )}
                    {user && (
                      <button
                        onClick={() => { setMobileOpen(false); base44.auth.logout("/"); }}
                        className="flex items-center gap-3 px-4 py-3 mt-6 text-sm text-red-500 hover:bg-red-50 rounded-xl w-full"
                      >
                        <LogOut className="w-5 h-5" />
                        Cerrar sesión
                      </button>
                    )}
                  </div>
                </SheetContent>
              </Sheet>
              </div>
            </div>
          </div>
        </header>

      {/* Main Content */}
      <main className={`font-sans pt-20 ${inVisualEditor ? "pb-[env(safe-area-inset-bottom)]" : "pb-20 lg:pb-8"} ${hideNav ? "lg:pt-0" : ""}`}>
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      {!inVisualEditor && <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#1E3A8A] border-t border-white/10 z-50 safe-area-bottom">
          <div className="flex items-center justify-around h-16 px-2">
            {isAdmin ? (
              <>
                {[
                  { label: "Inicio", icon: LayoutDashboard, to: "/admin/inicio" },
                  { label: "Pipeline",  icon: GitBranch,       to: "/admin/pipeline" },
                  { label: "Pedidos",   icon: ClipboardList,   to: "/admin/pedidos" },
                ].map((item) => {
                  const isActive = location.pathname === item.to;
                  return (
                    <Link
                      key={item.label}
                      to={item.to}
                      className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all ${
                        isActive ? "text-[#F59E0B]" : "text-white/50"
                      }`}
                    >
                      <item.icon className={`w-5 h-5 ${isActive ? "stroke-[2.5px]" : ""}`} />
                      <span className="text-[10px] font-medium">{item.label}</span>
                    </Link>
                  );
                })}
                <button
                  onClick={() => setMobileOpen(true)}
                  className="flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all text-white/50"
                >
                  <MoreHorizontal className="w-5 h-5" />
                  <span className="text-[10px] font-medium">Más</span>
                </button>
              </>
            ) : (
              user
                ? clientBottomNav.map((item) => {
                    const itemPath = item.path || createPageUrl(item.page);
                    const isActive = location.pathname === itemPath;
                    return (
                      <Link
                        key={item.name}
                        to={itemPath}
                        className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all ${
                          isActive ? "text-[#F59E0B]" : "text-white/50"
                        }`}
                      >
                        <item.icon className={`w-5 h-5 ${isActive ? "stroke-[2.5px]" : ""}`} />
                        <span className="text-[10px] font-medium">{item.name}</span>
                      </Link>
                    );
                  })
                : [
                    { label: "Inicio",      icon: Home,     to: createPageUrl("Home"),          auth: false },
                    { label: "Servicios",   icon: Wrench,   to: createPageUrl("ServiceCatalog"), auth: false },
                    { label: "Condominio",  icon: Building2, to: "/condo",                      auth: false },
                    { label: "Perfil",      icon: User,      to: "/Dashboard",                  auth: true  },
                  ].map((item) => {
                    const isActive = location.pathname === item.to;
                    const handleClick = (e) => {
                      if (item.auth && !user) {
                        e.preventDefault();
                        navigate("/auth");
                      }
                    };
                    return (
                      <Link
                        key={item.label}
                        to={item.to}
                        onClick={handleClick}
                        className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl transition-all ${
                          isActive ? "text-[#F59E0B]" : "text-white/50"
                        }`}
                      >
                        <item.icon className={`w-5 h-5 ${isActive ? "stroke-[2.5px]" : ""}`} />
                        <span className="text-[10px] font-medium">{item.label}</span>
                      </Link>
                    );
                  })
            )}
          </div>
        </nav>}
    </div>
  );
}

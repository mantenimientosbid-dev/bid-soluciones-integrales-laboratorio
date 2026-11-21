import {
  LayoutDashboard, TrendingUp, Bell, Clock,
  HardHat, ClipboardCheck, Wrench, UserCheck, CalendarDays, Compass, Timer,
  Layers, Camera, Sparkles, Brain,
  Users, Settings, FileText, Crown, DollarSign,
  Package, LineChart, ShoppingCart, Boxes, Truck, MapPin, Wallet, Cog,
} from "lucide-react";

// Navegación del panel BID en grupos plegables.
// adminOnly: grupos que solo ve el administrador (el arquitecto queda acotado
// por arquitectoScope.js y el guard del sidebar).
export const SIDEBAR_GROUPS = [
  {
    id: "general",
    title: "General",
    items: [
      { label: "Inicio", icon: LayoutDashboard, to: "/admin/inicio" },
      { label: "Pipeline", icon: TrendingUp, to: "/admin/pipeline" },
      { label: "Notificaciones", icon: Bell, to: "/admin/notifications", badgeKey: "notifications" },
      { label: "Historial", icon: Clock, to: "/OpsAudit" },
    ],
  },
  {
    id: "operaciones",
    title: "Operaciones",
    items: [
      { label: "Responsable de obra", icon: HardHat, to: "/arquitecto" },
      { label: "Trabajos por asignar", icon: ClipboardCheck, to: "/admin/trabajos-por-asignar", badgeKey: "pending" },
      { label: "Técnicos", icon: Wrench, to: "/admin/tecnicos" },
      { label: "Solicitudes Bider", icon: UserCheck, to: "/admin/solicitudes-bider" },
      { label: "Calendario", icon: CalendarDays, to: "/OpsCalendar" },
      { label: "Ruta Crítica", icon: Compass, to: "/OpsCriticalPath" },
      { label: "Visual Studio AI", icon: Sparkles, to: "/visual-studio" },
      { label: "Biblioteca constr.", icon: Layers, to: "/admin/biblioteca-constructiva" },
      { label: "Tiempos", icon: Timer, to: "/admin/tiempos" },
    ],
  },
  {
    id: "bid-intelligence",
    title: "BID Intelligence",
    adminOnly: true,
    items: [
      { label: "BID OS Hub", icon: Layers, to: "/bidos" },
      { label: "HomeScan", icon: Camera, to: "/admin/homescan-v2" },
      { label: "Aprendizaje BIDAI", icon: Brain, to: "/aprendizaje-bidai" },
    ],
  },
  {
    id: "comercial",
    title: "Gestión Comercial",
    adminOnly: true,
    items: [
      { label: "Clientes", icon: Users, to: "/bidos/clientes" },
      { label: "Servicios", icon: Settings, to: "/admin/servicios" },
      { label: "Fichas info", icon: FileText, to: "/admin/fichas" },
      { label: "Membresías", icon: Crown, to: "/admin/membresias" },
      { label: "Finanzas", icon: DollarSign, to: "/admin/finanzas" },
    ],
  },
  {
    id: "recursos",
    title: "Recursos y Administración",
    adminOnly: true,
    items: [
      { label: "Materiales", icon: Package, to: "/OpsMaterials" },
      { label: "Intelig. Materiales", icon: LineChart, to: "/materiales/inteligencia" },
      { label: "Compras", icon: ShoppingCart, to: "/bidos/compras" },
      { label: "Inventario", icon: Boxes, to: "/bidos/inventario" },
      { label: "Proveedores", icon: Truck, to: "/bidos/proveedores" },
      { label: "Recursos", icon: HardHat, to: "/OpsResources" },
      { label: "Ciudades", icon: MapPin, to: "/bidos/ciudades" },
      { label: "Mapa GPS", icon: MapPin, to: "/admin/techmap" },
      { label: "Finanzas RO", icon: Wallet, to: "/arquitecto/finanzas" },
      { label: "Configuración", icon: Cog, to: "/admin/configuracion" },
    ],
  },
];
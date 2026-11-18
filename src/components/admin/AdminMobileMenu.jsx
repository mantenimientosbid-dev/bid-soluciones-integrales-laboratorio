import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Menu, LogOut, LayoutDashboard, ClipboardList, GitBranch, FileSpreadsheet, Users, Search, Camera, LayoutGrid, BarChart2, Settings } from "lucide-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

const adminMobileMenuItems = [
  { name: "Dashboard",     path: "/admin/dashboard",    icon: LayoutDashboard },
  { name: "Pedidos",       path: "/admin/pedidos",       icon: ClipboardList },
  { name: "Pipeline",      path: "/admin/pipeline",      icon: GitBranch },
  { name: "CRM",           path: "/admin/crm",           icon: FileSpreadsheet },
  { name: "Técnicos",      path: "/admin/tecnicos",      icon: Users },
  { name: "Servicios",     path: "/admin/servicios",     icon: Search },
  { name: "HomeScan",      path: "/admin/homescan-v2",   icon: Camera },
  { name: "Finanzas",      path: "/admin/finanzas",      icon: LayoutGrid },
  { name: "Analytics",     path: "/admin/analytics",     icon: BarChart2 },
  { name: "Configuración", path: "/admin/configuracion", icon: Settings },
];

export default function AdminMobileMenu() {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="fixed top-4 right-4 z-50 md:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            size="icon"
            className="w-11 h-11 rounded-xl shadow-lg"
            style={{ backgroundColor: "#013144" }}
          >
            <Menu className="w-5 h-5 text-white" />
          </Button>
        </SheetTrigger>
        <SheetContent side="right" className="w-72 p-0">
          <div className="p-6">
            <div className="mb-6">
              <span className="text-lg font-extrabold text-[#013144]">BID Admin</span>
            </div>
            <nav className="space-y-1">
              {adminMobileMenuItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.name}
                    to={item.path}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                      isActive ? "bg-[#013144]/10 text-[#013144]" : "text-[#4A4A4A] hover:bg-[#F4F4F4]"
                    }`}
                  >
                    <item.icon className="w-5 h-5" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
            <button
              onClick={() => { setOpen(false); base44.auth.logout("/"); }}
              className="flex items-center gap-3 px-4 py-3 mt-6 text-sm text-red-500 hover:bg-red-50 rounded-xl w-full"
            >
              <LogOut className="w-5 h-5" />
              Cerrar sesión
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
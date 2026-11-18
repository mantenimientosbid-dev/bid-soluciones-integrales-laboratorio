import React, { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { createPageUrl } from "@/utils";
import { User, LayoutGrid, ClipboardList, Building2, LogOut, ChevronDown } from "lucide-react";

export default function UserMenu({ user }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const initials = user?.full_name
    ? user.full_name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase()
    : user?.email?.[0]?.toUpperCase() || "U";

  const menuItems = [
    { label: "Mi Dashboard", icon: LayoutGrid, href: "/Dashboard" },
    { label: "Mis Órdenes", icon: ClipboardList, href: createPageUrl("MyOrders") },
    { label: "Mis Propiedades", icon: Building2, href: createPageUrl("MyProperties") },
    { label: "Mi Perfil", icon: User, href: createPageUrl("Profile") },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-white/10 transition-all"
      >
        <div className="w-8 h-8 rounded-full bg-[#F59E0B] flex items-center justify-center text-[#1E2A5A] text-xs font-bold shadow-md">
          {initials}
        </div>
        <span className="hidden sm:block text-sm font-medium text-white/90 max-w-[100px] truncate">
          {user?.full_name?.split(" ")[0] || "Mi cuenta"}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-white/60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50">
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-gray-100 bg-gray-50">
            <p className="text-sm font-semibold text-gray-800 truncate">{user?.full_name || "Usuario"}</p>
            <p className="text-xs text-gray-500 truncate">{user?.email}</p>
          </div>

          {/* Menu items */}
          <div className="py-1.5">
            {menuItems.map((item) => (
              <Link
                key={item.label}
                to={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-blue-50 hover:text-[#1E3A8A] transition-colors"
              >
                <item.icon className="w-4 h-4 text-gray-400" />
                {item.label}
              </Link>
            ))}
          </div>

          {/* Logout */}
          <div className="border-t border-gray-100 py-1.5">
            <button
              onClick={() => { setOpen(false); base44.auth.logout(); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
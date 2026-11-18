import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import HeroSection from "../components/home/HeroSection";
import CategoryGrid from "../components/home/CategoryGrid";
import PopularServices from "../components/home/PopularServices";
import ValueProposition from "../components/home/ValueProposition";
import Dashboard from "./Dashboard";

import HomeScanPromo from "../components/home/HomeScanPromo";
import { Skeleton } from "@/components/ui/skeleton";

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

export default function Home() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    base44.auth.me().then(u => {
      setUser(u);
      setAuthChecked(true);
      if (u?.role === "admin" || u?.email === ADMIN_EMAIL) {
        navigate("/admin/dashboard", { replace: true });
      }
    }).catch(() => setAuthChecked(true));
  }, []);

  const isClient = !!user && user.role !== "admin" && user.email !== ADMIN_EMAIL;

  const { data: categories = [], isLoading: catLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: () => base44.entities.ServiceCategory.list("order", 20),
    enabled: !isClient,
  });

  const { data: services = [], isLoading: svcLoading } = useQuery({
    queryKey: ["services"],
    queryFn: () => base44.entities.Service.filter({ active: true, popular: true }, "-total_orders", 10),
    enabled: !isClient,
  });

  // Carga breve: evita parpadeo del landing para clientes logueados
  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="w-8 h-8 border-4 border-gray-100 border-t-[#013144] rounded-full animate-spin"></div>
      </div>
    );
  }

  // Cliente logueado: su dashboard (mismo destino que "Mi panel" → /Dashboard). Un solo inicio/panel.
  if (isClient) {
    return <Dashboard />;
  }

  return (
    <div className="min-h-screen">
      <HeroSection />

      <HomeScanPromo />

      {catLoading ? (
        <div className="max-w-7xl mx-auto px-4 py-12">
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
            {Array(5).fill(0).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        </div>
      ) : (
        <CategoryGrid categories={categories} />
      )}

      {svcLoading ? (
        <div className="max-w-7xl mx-auto px-4 py-12">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Array(3).fill(0).map((_, i) => (
              <Skeleton key={i} className="h-48 rounded-2xl" />
            ))}
          </div>
        </div>
      ) : (
        <PopularServices services={services} />
      )}

      <ValueProposition />
    </div>
  );
}
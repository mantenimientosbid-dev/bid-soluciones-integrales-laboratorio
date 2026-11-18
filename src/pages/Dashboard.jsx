import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createPageUrl, orderTrackingUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Home, AlertTriangle, CheckCircle, Clock, MapPin, Calendar,
  ChevronRight, Plus, FileText, Scan, Wrench, User, Building2,
  TrendingUp, Shield, Eye, Wallet, CreditCard, FileSignature
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import ClientOnboardingModal from "../components/client/ClientOnboardingModal";
import AgendarCotizacionModal from "../components/cotizacion/AgendarCotizacionModal";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const statusConfig = {
  solicitado: { label: "Solicitado", color: "bg-blue-100 text-blue-700" },
  confirmado: { label: "Confirmado", color: "bg-indigo-100 text-indigo-700" },
  tecnico_en_camino: { label: "En camino", color: "bg-amber-100 text-amber-700" },
  en_proceso: { label: "En proceso", color: "bg-yellow-100 text-yellow-700" },
  completado: { label: "Completado", color: "bg-green-100 text-green-700" },
  cancelado: { label: "Cancelado", color: "bg-red-100 text-red-700" },
};

function HomeHealthScore({ issues }) {
  if (issues === 0) return { label: "Bien", color: "text-green-600", bg: "bg-green-50", icon: CheckCircle, ring: "ring-green-200" };
  if (issues <= 3) return { label: "Atención", color: "text-yellow-600", bg: "bg-yellow-50", icon: AlertTriangle, ring: "ring-yellow-200" };
  return { label: "Urgente", color: "text-red-600", bg: "bg-red-50", icon: AlertTriangle, ring: "ring-red-200" };
}

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [agendarFor, setAgendarFor] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    base44.auth.me()
      .then(u => { setUser(u); setAuthChecked(true); })
      .catch(() => { setAuthChecked(true); navigate("/"); });
  }, []);

  useEffect(() => {
    if (user && user.role !== "admin" && !user.onboarding_completed) {
      setShowOnboarding(true);
    }
  }, [user]);

  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["dashboard-orders", user?.email],
    queryFn: () => base44.entities.ServiceOrder.filter({ client_email: user.email }, "-service_date", 20),
    enabled: !!user?.email,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 60000,
  });

  const { data: scans = [], isLoading: scansLoading } = useQuery({
    queryKey: ["dashboard-scans", user?.email],
    queryFn: () => base44.entities.HomeScan.filter({ owner_email: user.email }, "-created_date", 10),
    enabled: !!user?.email,
  });

  const { data: properties = [] } = useQuery({
    queryKey: ["dashboard-properties", user?.email],
    queryFn: () => base44.entities.Property.filter({ owner_email: user.email }),
    enabled: !!user?.email,
  });

  // Cotizaciones del cliente (vía service-role, solo las suyas). Doble ciego.
  const { data: cots = [] } = useQuery({
    queryKey: ["dashboard-cotizaciones", user?.email],
    queryFn: async () => {
      const r = await base44.functions.invoke("getMyCotizaciones", {});
      const d = r?.data ?? r;
      return Array.isArray(d) ? d : Array.isArray(r) ? r : [];
    },
    enabled: !!user?.email,
  });

  if (!authChecked) return null;

  const upcomingOrders = orders.filter(o => ["solicitado", "confirmado", "tecnico_en_camino", "en_proceso"].includes(o.status));
  const completedOrders = orders.filter(o => o.status === "completado");

  // PRÓXIMO servicio: el más cercano por fecha.
  const nextService = [...upcomingOrders].sort(
    (a, b) => (a.service_date || "").localeCompare(b.service_date || "")
  )[0];

  // COTIZACIONES pendientes por revisar/aceptar (solo vigentes/activas).
  const pendingCots = cots.filter(c => c.status === "activa");
  // Cotizaciones aceptadas pendientes de agendar (sin fecha/hora definidas en la orden ligada).
  const pendingScheduleCots = cots.filter(c => c.status === "aceptada" && !(c.scheduled_date && c.scheduled_time));

  // SALDO por pagar: anticipo pendiente de cotizaciones aceptadas + saldo de órdenes pendientes.
  const saldoAnticipo = cots
    .filter(c => c.status === "aceptada" && c.anticipo_status === "pendiente")
    .reduce((s, c) => s + (c.anticipo_amount || 0), 0);
  const pendingPayOrders = orders.filter(o => o.payment_status === "pendiente" && o.status !== "cancelado");
  const saldoOrders = pendingPayOrders.reduce((s, o) => s + (o.total_price || 0), 0);
  const saldoTotal = saldoAnticipo + saldoOrders;
  const primerOrdenPendiente = [...pendingPayOrders].sort(
    (a, b) => (a.service_date || "").localeCompare(b.service_date || "")
  )[0];

  const totalIssues = scans.reduce((sum, scan) => {
    try {
      const issues = JSON.parse(scan.validated_issues || "[]");
      return sum + issues.length;
    } catch { return sum; }
  }, 0);

  const health = HomeHealthScore({ issues: totalIssues });
  const HealthIcon = health.icon;

  const navTiles = [
    { name: "Mis cotizaciones", desc: "Revisa y acepta", to: "/mis-cotizaciones", icon: FileText, bg: "bg-white", border: "border-gray-100", color: BID_NAVY },
    { name: "Mis servicios", desc: "Historial y seguimiento", to: createPageUrl("MyOrders"), icon: Wrench, bg: "bg-white", border: "border-gray-100", color: BID_NAVY },
    { name: "Mis pagos", desc: "Anticipo y saldo", to: "/mis-pagos", icon: CreditCard, bg: "bg-white", border: "border-gray-100", color: BID_NAVY },
    { name: "Agendar servicio", desc: "Reserva una visita", to: "/BookService", icon: Calendar, bg: "bg-white", border: "border-gray-100", color: BID_NAVY },
    { name: "Home Scan IA", desc: "Diagnóstico de tu hogar", to: "/HomeScanLanding", icon: Scan, bg: "bg-white", border: "border-gray-100", color: BID_NAVY },
    { name: "Mi perfil", desc: "Datos y direcciones", to: createPageUrl("Profile"), icon: User, bg: "bg-white", border: "border-gray-100", color: BID_NAVY },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="max-w-4xl mx-auto px-4 py-8">

        {/* Welcome Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#1E3A8A]">
            {user ? `Hola, ${user.full_name?.split(" ")[0]} 👋` : "Mi Dashboard"}
          </h1>
          <p className="text-gray-500 text-sm mt-1">Tu portal BID: servicios, cotizaciones y pagos en un solo lugar.</p>
        </div>

        {/* ── RESUMEN ─────────────────────────────────────────── */}
        <section className="mb-6 space-y-3">
          {/* Próximo servicio */}
          <div className="rounded-2xl p-5 shadow-sm" style={{ background: BID_NAVY }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="flex items-center justify-center rounded-lg" style={{ width: 32, height: 32, background: "rgba(255,204,22,0.18)" }}>
                <Calendar className="w-4 h-4" style={{ color: BID_GOLD }} />
              </div>
              <h2 className="font-bold text-sm" style={{ color: BID_GOLD }}>Tu servicio agendado</h2>
            </div>
            {ordersLoading ? (
              <Skeleton className="h-16 rounded-xl" />
            ) : nextService ? (
              (() => {
                const st = statusConfig[nextService.status] || {};
                const nextServiceCot = cots.find(c => c.linked_order_id === nextService.id);
                return (
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-white text-base truncate">
                          {nextService.services?.map(s => s.service_name).join(", ") || "Servicio"}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-xs mt-1.5" style={{ color: "rgba(255,255,255,0.78)" }}>
                          <span className="flex items-center gap-1"><Calendar className="w-3 h-3" style={{ color: BID_GOLD }} />{nextService.service_date}{nextService.service_time ? ` · ${nextService.service_time}` : ""}</span>
                          {nextService.service_address && (
                            <span className="flex items-center gap-1 truncate"><MapPin className="w-3 h-3" style={{ color: BID_GOLD }} />{nextService.service_address}</span>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full shrink-0" style={{ background: "rgba(255,255,255,0.15)", color: "#fff" }}>{st.label}</span>
                    </div>
                    <div className={`mt-3 grid gap-2 ${nextServiceCot ? "grid-cols-2" : "grid-cols-1"}`}>
                      {nextServiceCot && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs font-bold"
                          style={{ borderColor: BID_GOLD, color: BID_GOLD, background: "transparent" }}
                          onClick={() => setAgendarFor(nextServiceCot)}
                        >
                          Reagendar
                        </Button>
                      )}
                      <Link to={orderTrackingUrl(nextService.id)}>
                        <Button size="sm" className="w-full text-xs font-bold" style={{ background: BID_GOLD, color: BID_NAVY }}>Dar seguimiento</Button>
                      </Link>
                    </div>
                  </div>
                );
              })()
            ) : pendingScheduleCots.length > 0 ? (
              <div>
                <p className="font-bold text-white text-base">Tienes un servicio por agendar</p>
                <p className="text-xs mt-0.5 truncate" style={{ color: "rgba(255,255,255,0.78)" }}>
                  {pendingScheduleCots[0].service_label || "Servicio"} · cotización {pendingScheduleCots[0].folio}
                </p>
                <Button
                  size="sm"
                  className="mt-3 w-full text-xs font-bold"
                  style={{ background: BID_GOLD, color: BID_NAVY }}
                  onClick={() => setAgendarFor(pendingScheduleCots[0])}
                >
                  Agendar servicio
                </Button>
              </div>
            ) : (
              <div className="text-center py-2">
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.78)" }}>No tienes servicios próximos.</p>
                <Link to="/BookService">
                  <Button size="sm" variant="outline" className="mt-2 text-xs" style={{ borderColor: BID_GOLD, color: BID_GOLD, background: "transparent" }}>Agendar servicio</Button>
                </Link>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Cotizaciones pendientes */}
            <Link to="/mis-cotizaciones" className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col hover:shadow-sm transition-shadow">
              <div className="flex items-center gap-2 mb-2">
                <FileSignature className="w-4 h-4" style={{ color: BID_NAVY }} />
                <span className="text-xs font-semibold text-gray-500">Cotizaciones pendientes</span>
              </div>
              <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{pendingCots.length}</p>
              <span className="text-xs text-gray-400 mt-1 flex items-center gap-1">
                Revisar <ChevronRight className="w-3 h-3" />
              </span>
            </Link>

            {/* Saldo por pagar */}
            <Link
              to="/mis-pagos"
              className="bg-white rounded-2xl border p-4 flex flex-col hover:shadow-sm transition-shadow"
              style={{ borderColor: saldoTotal > 0 ? "#FFCC16" : "#f1f5f9" }}
            >
              <div className="flex items-center gap-2 mb-2">
                <Wallet className="w-4 h-4" style={{ color: BID_NAVY }} />
                <span className="text-xs font-semibold text-gray-500">Saldo por pagar</span>
              </div>
              <p className="text-2xl font-extrabold" style={{ color: saldoTotal > 0 ? BID_NAVY : "#9ca3af" }}>
                ${saldoTotal.toLocaleString("es-MX")}
              </p>
              <span className="text-xs mt-1 flex items-center gap-1" style={{ color: saldoTotal > 0 ? BID_NAVY : "#9ca3af" }}>
                {saldoTotal > 0 ? "Pagar" : "Al día"} <ChevronRight className="w-3 h-3" />
              </span>
            </Link>
          </div>
        </section>

        {/* ── NAVEGACIÓN A SECCIONES ───────────────────────────── */}
        <section className="mb-6">
          <h2 className="font-bold text-[#1E3A8A] mb-3">Mis secciones</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {navTiles.map(t => (
              <Link
                key={t.name}
                to={t.to}
                className={`rounded-2xl p-4 flex flex-col gap-2 border ${t.border} ${t.bg} hover:shadow-sm transition-shadow`}
              >
                <div className="flex items-center justify-center rounded-xl" style={{ width: 40, height: 40, background: BID_NAVY }}>
                  <t.icon className="w-5 h-5" style={{ color: BID_GOLD }} />
                </div>
                <div>
                  <p className="text-sm font-bold" style={{ color: t.color }}>{t.name}</p>
                  <p className="text-xs text-gray-500">{t.desc}</p>
                </div>
              </Link>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-3 flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500" />
            Tu asistente BidBot está disponible abajo a la derecha cuando lo necesites.
          </p>
        </section>

        {/* Home Health Score (conservado) */}
        <div className={`rounded-2xl p-6 mb-6 ring-2 ${health.ring} ${health.bg}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500 mb-1">Estado de tu hogar</p>
              <div className="flex items-center gap-2">
                <HealthIcon className={`w-6 h-6 ${health.color}`} />
                <span className={`text-2xl font-bold ${health.color}`}>{health.label}</span>
              </div>
              <p className="text-sm text-gray-500 mt-1">
                {totalIssues > 0 ? `${totalIssues} problema${totalIssues > 1 ? "s" : ""} detectado${totalIssues > 1 ? "s" : ""}` : "Sin problemas pendientes"}
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-extrabold text-[#1E3A8A]">{completedOrders.length}</div>
              <div className="text-xs text-gray-500">servicios completados</div>
            </div>
          </div>
        </div>

        {/* Historial de diagnósticos (conservado) */}
        <section className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-[#1E3A8A]">Historial de diagnósticos</h2>
            <Link to="/HomeScanLanding" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
              Nuevo <ChevronRight className="w-3 h-3" />
            </Link>
          </div>
          {scansLoading ? (
            <Skeleton className="h-24 rounded-2xl" />
          ) : scans.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 p-6 text-center">
              <Scan className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-gray-500 text-sm">Aún no tienes diagnósticos</p>
              <Link to="/HomeScanLanding">
                <Button size="sm" className="mt-3 text-white" style={{ background: BID_NAVY }}>Iniciar diagnóstico</Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {scans.slice(0, 4).map(scan => {
                let issueCount = 0;
                try { issueCount = JSON.parse(scan.validated_issues || "[]").length; } catch {}
                return (
                  <div key={scan.id} className="bg-white rounded-2xl border border-gray-100 p-4 flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-[#1E3A8A] text-sm">
                        Diagnóstico {new Date(scan.created_date).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {issueCount > 0 ? `${issueCount} problema${issueCount > 1 ? "s" : ""} detectado${issueCount > 1 ? "s" : ""}` : "Sin problemas detectados"}
                      </p>
                    </div>
                    <Link to={`/HomeScanResults?scanId=${scan.id}`}>
                      <Button variant="outline" size="sm" className="text-xs flex items-center gap-1">
                        <Eye className="w-3 h-3" /> Ver
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Mi perfil (conservado) */}
        <section className="mb-6">
          <h2 className="font-bold text-[#1E3A8A] mb-3">Mi perfil</h2>
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg" style={{ background: BID_NAVY }}>
                {user?.full_name?.charAt(0) || "U"}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[#1E3A8A] truncate">{user?.full_name || "—"}</p>
                <p className="text-sm text-gray-500 truncate">{user?.email}</p>
              </div>
              <Link to={createPageUrl("Profile")} className="ml-auto shrink-0">
                <Button variant="outline" size="sm" className="text-xs">Editar</Button>
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#F8FAFC] rounded-xl p-3">
                <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                  <Building2 className="w-3.5 h-3.5" /> Propiedades
                </div>
                <p className="font-bold text-[#1E3A8A]">{properties.length}</p>
              </div>
              <div className="bg-[#F8FAFC] rounded-xl p-3">
                <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                  <Shield className="w-3.5 h-3.5" /> Servicios
                </div>
                <p className="font-bold text-[#1E3A8A]">{orders.length}</p>
              </div>
            </div>
          </div>
        </section>

      </div>

      {showOnboarding && (
        <ClientOnboardingModal user={user} onClose={() => setShowOnboarding(false)} />
      )}

      {agendarFor && (
        <AgendarCotizacionModal
          cotizacion={agendarFor}
          onClose={() => {
            setAgendarFor(null);
            queryClient.invalidateQueries({ queryKey: ["dashboard-orders"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard-cotizaciones"] });
          }}
        />
      )}
    </div>
  );
}
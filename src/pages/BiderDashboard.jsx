import React, { useState, useEffect, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Star, Wallet, User as UserIcon, ClipboardList, Loader2, Clock, CheckCircle2, CalendarCheck } from "lucide-react";
import JobCard from "../components/bider/JobCard";
import JobDetail from "../components/bider/JobDetail";
import GananciasView from "../components/bider/GananciasView";
import PerfilView from "../components/bider/PerfilView";
import MiDiaView from "../components/bider/MiDiaView";
import EnCursoSection from "../components/bider/EnCursoSection";
import { isCobrado, isActive } from "@/lib/biderStages";
import { dayPayForDate, shiftForDay, JORNADAS, dateForOrder, formatDuration } from "@/lib/biderEarnings";
import { usePreview } from "@/lib/previewMode";

const todayStr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" });

// Identidad de demostración para el modo vista previa del administrador.
// No existe en la base de datos: no permite operar, solo mostrar la interfaz.
const PREVIEW_TECHNICIAN = {
  name: "Bider (vista previa)",
  average_rating: 5,
  total_jobs: 0,
  accepting_orders: true,
  base_rate: 0,
};

export default function BiderDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [application, setApplication] = useState(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [view, setView] = useState("dia");
  const [selected, setSelected] = useState(null);
  const [toggling, setToggling] = useState(false);
  const [avail, setAvail] = useState(null);
  const [justCompletedId] = useState(() => location.state?.justCompletedId || null);
  const { isPreview } = usePreview();

  // Limpiar el state de navegación para que el resumen no reaparezca al cambiar de pestaña
  useEffect(() => {
    if (location.state?.justCompletedId) {
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, []);

  useEffect(() => {
    base44.auth.me()
      .then(async u => {
        setUser(u);
        const apps = await base44.entities.BiderApplication.filter({ email: u.email });
        if (apps.length) setApplication(apps[0]);
      })
      .catch(() => navigate("/bider"))
      .finally(() => setBootLoading(false));
  }, []);

  const { data, refetch } = useQuery({
    queryKey: ["bider-my-jobs"],
    queryFn: async () => { const res = await base44.functions.invoke("getMyJobs", {}); return res.data; },
    enabled: !!user,
  });

  const technician = data?.technician || (isPreview ? PREVIEW_TECHNICIAN : null);
  const orders = data?.orders || [];
  useEffect(() => { if (technician) setAvail(technician.accepting_orders !== false); }, [technician]);

  const today = todayStr();
  const isOpen = (o) => !isCobrado(o) && o.status !== "cancelado";
  const hasAssignToday = (o) => (o.bider_assign_dates || []).includes(today);
  const isToday = (o) => o.service_date === today || hasAssignToday(o);
  const todayOrders = useMemo(() => orders.filter(o => isToday(o) && isOpen(o)), [orders, today]);
  const sortedToday = useMemo(() => [...todayOrders].sort((a, b) => (a.service_time || "").localeCompare(b.service_time || "")), [todayOrders]);
  const upcomingOrders = useMemo(
    () => orders.filter(o => {
        if (!isOpen(o) || isToday(o)) return false;
        const dates = [o.service_date, ...(o.bider_assign_dates || [])].filter(Boolean);
        if (dates.length === 0) return true; // sin fecha -> próximos
        return dates.some(d => d > today);
      })
      .sort((a, b) => (a.service_date || "9999").localeCompare(b.service_date || "9999")),
    [orders, today]
  );
  // En curso: proyectos de varios días que están en servicio pero NO son de hoy
  // (accesibles cualquier día mientras sigan activos, con avance de etapas).
  const enCursoOrders = useMemo(
    () => orders.filter(o => o.status === "en_proceso" && !isToday(o) && isOpen(o))
      .sort((a, b) => (a.service_date || "").localeCompare(b.service_date || "")),
    [orders, today]
  );
  const activeOrder = useMemo(() => orders.find(isActive), [orders]);

  // Doble ciego: NO mostramos el precio al cliente ("Por cobrar" eliminado).
  // Pago del DÍA por jornada (tarifa de día completo/medio día), contado una vez por día.
  const completedToday = useMemo(() => orders.some(o => o.status === "completado" && dateForOrder(o) === today), [orders, today]);
  const dayPayToday = useMemo(() => (technician ? dayPayForDate(orders, technician, today) : 0), [orders, technician, today]);
  const dayShiftToday = useMemo(() => (technician ? shiftForDay(orders, today) : "jornada_completa"), [orders, technician, today]);

  // Ganado hoy: el pago del día cuenta solo si ya hay al menos un trabajo completado hoy.
  const earnedToday = useMemo(
    () => (technician && completedToday ? dayPayForDate(orders, technician, today) : 0),
    [orders, technician, today, completedToday]
  );
  const justCompletedOrder = useMemo(
    () => justCompletedId ? orders.find(o => o.id === justCompletedId) : null,
    [orders, justCompletedId]
  );
  const daySummary = useMemo(() => {
    const dur = justCompletedOrder?.work_duration_minutes ?? null;
    return {
      earnedToday,
      remaining: sortedToday.length,
      justCompleted: justCompletedOrder ? {
        name: justCompletedOrder.services?.[0]?.service_name || justCompletedOrder.client_name || "Servicio",
        durationLabel: formatDuration(dur),
      } : null,
      allDone: sortedToday.length === 0 && earnedToday > 0,
    };
  }, [earnedToday, sortedToday.length, justCompletedOrder]);

  const toggleAvailability = async () => {
    if (isPreview) return; // vista previa: sin operaciones reales
    setToggling(true);
    const next = !avail;
    try {
      await base44.functions.invoke("updateTechnicianAvailability", { accepting_orders: next });
      setAvail(next);
    } finally { setToggling(false); }
  };

  const handleRefresh = async () => {
    const res = await refetch();
    const all = res.data?.orders || [];
    let updated = all.find(o => o.id === selected?.id);
    // Transición proj:<pid> -> orden real: tras "Voy en camino" la orden
    // sintética desaparece (el proyecto se reconecta a una orden real).
    // Mantener al bider en el detalle emparejando por project_id.
    if (!updated && selected?._project_id) {
      updated = all.find(o => o._project_id === selected._project_id);
    }
    if (updated) setSelected(updated); else setSelected(null);
  };

  if (bootLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8]"><Loader2 className="w-8 h-8 animate-spin" style={{ color: "#013144" }} /></div>;
  }

  // Sin técnico aprobado aún
  if (!technician) {
    const status = application?.status || "recibida";
    const cfg = {
      aprobado: { icon: CheckCircle2, color: "#16A34A", title: "¡Aprobado!", text: "Tu cuenta está lista. Reinicia la app para ver tus trabajos." },
      rechazado: { icon: Clock, color: "#DC2626", title: "Solicitud rechazada", text: application?.rejection_reason || "Contáctanos para más información." },
      recibida: { icon: Clock, color: "#C2410C", title: "Solicitud recibida", text: "Estamos revisando tu información. Te avisaremos pronto." },
      en_revision: { icon: Clock, color: "#C2410C", title: "En revisión", text: "Estamos validando tus documentos." },
      en_prueba: { icon: Clock, color: "#1D4ED8", title: "En prueba", text: "Próximamente una prueba/entrevista." },
    }[status] || { icon: Clock, color: "#C2410C", title: "Registro pendiente", text: "Completa tu solicitud para unirte." };
    const Icon = cfg.icon;
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex flex-col">
        <div className="max-w-lg mx-auto w-full px-4 py-8">
          <button onClick={() => navigate("/bider")} className="text-sm text-gray-500 mb-6">← Volver</button>
          <div className="bg-white rounded-2xl p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: cfg.color + "20" }}>
              <Icon className="w-8 h-8" style={{ color: cfg.color }} />
            </div>
            <h1 className="text-xl font-bold" style={{ color: "#013144" }}>{cfg.title}</h1>
            <p className="text-sm text-gray-500 mt-2">{cfg.text}</p>
            {status === "recibida" && (
              <button onClick={() => navigate("/bider/register")} className="w-full mt-6 py-3.5 rounded-xl font-bold text-sm"
                style={{ backgroundColor: "#FFCC16", color: "#013144", minHeight: 56 }}>Completar mi solicitud</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Detalle del trabajo
  if (selected) {
    return <JobDetail order={selected} onBack={() => setSelected(null)} onRefresh={handleRefresh} technician={technician} orders={orders} />;
  }

  const NAV = [
    { key: "dia", label: "Mi día", icon: CalendarCheck },
    { key: "hoy", label: "Trabajos", icon: ClipboardList },
    { key: "ganancias", label: "Ganancias", icon: Wallet },
    { key: "perfil", label: "Perfil", icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-24">
      {/* Header */}
      <div className="text-white px-4 pt-5 pb-5" style={{ backgroundColor: "#013144" }}>
        <div className="flex items-center gap-3 max-w-lg mx-auto">
          {technician.photo_url ? (
            <img src={technician.photo_url} className="w-12 h-12 rounded-full object-cover border-2 border-white/20" alt={technician.name} />
          ) : (
            <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg border-2 border-white/20"
              style={{ backgroundColor: "#FFCC16", color: "#013144" }}>{technician.name?.charAt(0)}</div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-bold text-lg truncate">{technician.name}</p>
            <p className="text-xs text-white/70 flex items-center gap-1">
              <Star className="w-3.5 h-3.5 text-amber-400" /> {technician.average_rating?.toFixed(1) ?? "5.0"} · {technician.total_jobs ?? 0} trabajos
            </p>
          </div>
        </div>

        {/* Toggle disponibilidad */}
        <div className="max-w-lg mx-auto mt-4 bg-white/10 rounded-2xl p-3 flex items-center justify-between">
          <div>
            <p className="font-bold text-sm">{avail ? "Disponible" : "No disponible"}</p>
            <p className="text-xs text-white/60">{avail ? "Recibiendo trabajos" : "No recibiendo trabajos"}</p>
          </div>
          <button onClick={toggleAvailability} disabled={toggling || isPreview} title={isPreview ? "No disponible en vista previa" : undefined}
            className="relative inline-flex h-8 w-14 items-center rounded-full transition-colors disabled:opacity-60"
            style={{ backgroundColor: avail ? "#16A34A" : "#64748B" }}>
            {toggling ? <Loader2 className="w-4 h-4 absolute left-1/2 -translate-x-1/2 text-white animate-spin" /> :
              <span className="inline-block h-6 w-6 rounded-full bg-white transition-transform"
                style={{ transform: avail ? "translateX(30px)" : "translateX(4px)" }} />}
          </button>
        </div>
      </div>

      {/* Contenido por vista */}
      {view === "hoy" && (
        <div className="max-w-lg mx-auto">
          {/* Resumen del día */}
          <div className="px-4 pt-4">
            <div className="bg-white rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500">Trabajos de hoy</p>
                <p className="text-2xl font-extrabold" style={{ color: "#013144" }}>{sortedToday.length}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500">Lo que tocas hoy</p>
                <p className="text-2xl font-extrabold" style={{ color: "#013144" }}>${dayPayToday.toLocaleString("es-MX")}</p>
                <p className="text-[11px] text-gray-400">{(JORNADAS[dayShiftToday] || JORNADAS.jornada_completa).label}</p>
              </div>
            </div>
          </div>

          {/* Trabajo activo destacado */}
          {activeOrder && (
            <div className="px-4 mt-4">
              <p className="text-xs font-bold uppercase mb-1.5" style={{ color: "#C2410C" }}>● En curso ahora</p>
              <JobCard order={activeOrder} onOpen={setSelected} highlight />
            </div>
          )}

          {/* Lista de hoy */}
          <div className="px-4 mt-4 space-y-2.5">
            <p className="text-xs font-bold uppercase text-gray-400">Agenda de hoy</p>
            {sortedToday.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center">
                <ClipboardList className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="font-semibold text-gray-600">Sin trabajos hoy</p>
                <p className="text-sm text-gray-400">Revisa próximos o disfruta tu día.</p>
              </div>
            ) : sortedToday.map(o => (
              <JobCard key={o.id} order={o} onOpen={setSelected} />
            ))}
          </div>

          {/* En curso: proyectos de varios días (en servicio, no de hoy) */}
          <EnCursoSection orders={enCursoOrders} onOpen={setSelected} />

          {/* Próximos trabajos */}
          {upcomingOrders.length > 0 && (
            <div className="px-4 mt-6 space-y-2.5">
              <p className="text-xs font-bold uppercase text-gray-400">Próximos trabajos</p>
              {upcomingOrders.map(o => (
                <JobCard key={o.id} order={o} onOpen={setSelected} />
              ))}
            </div>
          )}
        </div>
      )}

      {view === "dia" && <MiDiaView jobs={sortedToday} onOpenJob={setSelected} daySummary={daySummary} onNextJob={sortedToday[0] ? () => setSelected(sortedToday[0]) : null} />}
      {view === "ganancias" && <GananciasView orders={orders} technician={technician} />}
      {view === "perfil" && <PerfilView technician={technician} available={avail} onToggleAvailability={toggleAvailability} toggling={toggling} />}

      {/* Bottom nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30">
        <div className="max-w-lg mx-auto bg-white border-t flex" style={{ minHeight: 64 }}>
          {NAV.map(item => {
            const on = view === item.key;
            const Icon = item.icon;
            return (
              <button key={item.key} onClick={() => setView(item.key)}
                className="flex-1 flex flex-col items-center justify-center gap-0.5 transition-colors"
                style={{ color: on ? "#013144" : "#9CA3AF" }}>
                <Icon className="w-6 h-6" style={{ strokeWidth: on ? 2.5 : 2 }} />
                <span className="text-[10px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
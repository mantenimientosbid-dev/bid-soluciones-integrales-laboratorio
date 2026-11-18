import React, { useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import AdminSidebar from "@/components/AdminSidebar";
import { Timer, Loader2, ShieldAlert } from "lucide-react";
import { aggregateBy, formatMin, getOrderTiempos } from "@/lib/tiempoUtils";

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

function StatTable({ title, rows }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
      <div className="px-4 py-3 border-b" style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}>
        <h3 className="text-sm font-bold text-gray-800">{title}</h3>
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-center text-sm text-gray-400">Sin trabajos con tiempos registrados</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 uppercase tracking-wide">
                <th className="px-4 py-2.5 font-medium">Grupo</th>
                <th className="px-3 py-2.5 font-medium text-right">Trabajos</th>
                <th className="px-3 py-2.5 font-medium text-right">Traslado prom.</th>
                <th className="px-3 py-2.5 font-medium text-right">Traslado min/máx</th>
                <th className="px-3 py-2.5 font-medium text-right">Servicio prom.</th>
                <th className="px-3 py-2.5 font-medium text-right">Servicio min/máx</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                  <td className="px-4 py-2.5 font-semibold text-gray-800">{r.key}</td>
                  <td className="px-3 py-2.5 text-right text-gray-600">{r.trabajos}</td>
                  <td className="px-3 py-2.5 text-right font-medium" style={{ color: "#013144" }}>
                    {formatMin(r.trasladoProm)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-500 text-xs">
                    {formatMin(r.trasladoMin)} / {formatMin(r.trasladoMax)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium" style={{ color: "#013144" }}>
                    {formatMin(r.duracionProm)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-gray-500 text-xs">
                    {formatMin(r.duracionMin)} / {formatMin(r.duracionMax)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminTiempos() {
  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: () => base44.auth.me().catch(() => null),
  });

  const isAdmin =
    user?.role === "admin" || user?.email === ADMIN_EMAIL;

  const { data: orders, isLoading } = useQuery({
    queryKey: ["admin-tiempos-orders"],
    queryFn: () => base44.entities.ServiceOrder.list("-updated_date", 500),
    enabled: !!isAdmin,
  });

  const ordersWithTimes = useMemo(() => {
    if (!orders) return [];
    return orders.filter((o) => {
      const { traslado, duracion } = getOrderTiempos(o);
      return traslado != null || duracion != null;
    });
  }, [orders]);

  const porTecnico = useMemo(
    () => aggregateBy(ordersWithTimes, (o) => o.technician_name || "Sin técnico"),
    [ordersWithTimes]
  );
  const porServicio = useMemo(() => {
    // Atribuye los tiempos de la orden a cada tipo de servicio listado en ella.
    const expanded = [];
    for (const o of ordersWithTimes) {
      const names = (o.services || []).map((s) => s.service_name).filter(Boolean);
      if (names.length === 0) {
        expanded.push({ ...o, _svc: "Sin servicio" });
      } else {
        for (const n of names) expanded.push({ ...o, _svc: n });
      }
    }
    return aggregateBy(expanded, (o) => o._svc);
  }, [ordersWithTimes]);
  const porZona = useMemo(
    () => aggregateBy(ordersWithTimes, (o) => o.city || "Sin zona"),
    [ordersWithTimes]
  );

  const totales = useMemo(() => {
    const t = aggregateBy(ordersWithTimes, () => "Total");
    return t[0] || null;
  }, [ordersWithTimes]);

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center max-w-sm">
          <ShieldAlert className="w-10 h-10 mx-auto mb-3 text-red-400" />
          <p className="text-sm font-semibold text-gray-700">Acceso restringido</p>
          <p className="text-xs text-gray-400 mt-1">Esta sección es solo para administradores.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8]">
      <AdminSidebar />
      <div className="md:ml-[220px] pt-16 md:pt-0">
        <div className="px-4 md:px-8 py-6 max-w-6xl mx-auto">
          <div className="flex items-center gap-2.5 mb-5">
            <div
              className="flex items-center justify-center rounded-xl"
              style={{ width: 40, height: 40, backgroundColor: "#013144" }}
            >
              <Timer className="w-5 h-5" style={{ color: "#FFCC16" }} />
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-extrabold text-gray-900 leading-none">
                Analítica de Tiempos por Trabajo
              </h1>
              <p className="text-xs text-gray-400 mt-1">
                Traslado y duración de servicio · solo admin · sin costo ni margen
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              {/* Resumen global */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <p className="text-xs text-gray-400 mb-1">Trabajos con tiempos</p>
                  <p className="text-2xl font-extrabold" style={{ color: "#013144" }}>
                    {totales?.trabajos ?? 0}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <p className="text-xs text-gray-400 mb-1">Traslado promedio</p>
                  <p className="text-2xl font-extrabold" style={{ color: "#013144" }}>
                    {formatMin(totales?.trasladoProm)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <p className="text-xs text-gray-400 mb-1">Servicio promedio</p>
                  <p className="text-2xl font-extrabold" style={{ color: "#013144" }}>
                    {formatMin(totales?.duracionProm)}
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-gray-100 p-4">
                  <p className="text-xs text-gray-400 mb-1">Traslado min / máx</p>
                  <p className="text-base font-bold text-gray-700">
                    {formatMin(totales?.trasladoMin)} / {formatMin(totales?.trasladoMax)}
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                <StatTable title="Por técnico" rows={porTecnico} />
                <StatTable title="Por tipo de servicio" rows={porServicio} />
                <StatTable title="Por zona (ciudad)" rows={porZona} />
              </div>

              <p className="text-xs text-gray-400 mt-5">
                Cálculo: Traslado = hora(Llegué) − hora(En camino) · Servicio = hora(Completado) − hora(Llegué).
                Trabajos viejos o incompletos sin horas se omiten.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
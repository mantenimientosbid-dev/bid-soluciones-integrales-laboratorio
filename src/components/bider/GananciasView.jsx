import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Zap } from "lucide-react";
import { earnedByDay, JORNADAS, dateForOrder } from "@/lib/biderEarnings";

const todayStr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" });

function weekRange(d) {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7;
  const monday = new Date(date); monday.setDate(date.getDate() - day);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  return { start: monday.toISOString().slice(0, 10), end: sunday.toISOString().slice(0, 10) };
}

export default function GananciasView({ orders, technician }) {
  const { data: bonos } = useQuery({
    queryKey: ["bider-my-bonos"],
    queryFn: () => base44.functions.invoke("getMyBonos", {}).then(r => r.data),
  });

  // Ganancias por DÍA (jornada), no por trabajo. Un día con N trabajos = un pago de jornada.
  // Doble ciego: solo usa la tarifa del bider, nunca el precio al cliente.
  const dayList = useMemo(() => {
    return earnedByDay(orders, technician).map(d => {
      const dayOrders = (orders || []).filter(o => dateForOrder(o) === d.date && o.status !== "cancelado");
      const paid = dayOrders.filter(o => o.status === "completado").every(o => o.payment_status === "pagado");
      return { ...d, paid: paid && dayOrders.some(o => o.status === "completado") };
    });
  }, [orders, technician]);

  const today = todayStr();
  const { start, end } = weekRange(new Date());
  const monthStr = today.slice(0, 7);

  const baseToday = dayList.filter(d => d.date === today).reduce((s, d) => s + d.pay, 0);
  const baseWeek = dayList.filter(d => d.date >= start && d.date <= end).reduce((s, d) => s + d.pay, 0);
  const baseMonth = dayList.filter(d => d.date.startsWith(monthStr)).reduce((s, d) => s + d.pay, 0);
  const pending = dayList.filter(d => !d.paid).reduce((s, d) => s + d.pay, 0);
  const totalCompleted = (orders || []).filter(o => o.status === "completado").length;

  const extraToday = bonos?.today || 0;
  const extraWeek = bonos?.week || 0;
  const extraMonth = bonos?.month || 0;
  const extraTotal = bonos?.total || 0;
  const extraItems = bonos?.items || [];

  const fmt = (n) => `$${Number(n || 0).toLocaleString("es-MX")}`;
  const fmtDate = (d) => {
    try { return new Date(d + "T00:00:00").toLocaleDateString("es-MX", { day: "numeric", month: "short" }); }
    catch { return d; }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
      <h1 className="text-2xl font-extrabold" style={{ color: "#013144" }}>Ganancias</h1>

      {/* Resumen por periodo (base + extra) */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white rounded-2xl p-3 text-center">
          <p className="text-[10px] text-gray-400 uppercase font-semibold">Hoy</p>
          <p className="text-lg font-extrabold" style={{ color: "#013144" }}>{fmt(baseToday + extraToday)}</p>
          {extraToday > 0 && <p className="text-[10px] text-amber-600">+{fmt(extraToday)} extra</p>}
        </div>
        <div className="bg-white rounded-2xl p-3 text-center">
          <p className="text-[10px] text-gray-400 uppercase font-semibold">Semana</p>
          <p className="text-lg font-extrabold" style={{ color: "#013144" }}>{fmt(baseWeek + extraWeek)}</p>
          {extraWeek > 0 && <p className="text-[10px] text-amber-600">+{fmt(extraWeek)} extra</p>}
        </div>
        <div className="bg-white rounded-2xl p-3 text-center">
          <p className="text-[10px] text-gray-400 uppercase font-semibold">Mes</p>
          <p className="text-lg font-extrabold" style={{ color: "#013144" }}>{fmt(baseMonth + extraMonth)}</p>
          {extraMonth > 0 && <p className="text-[10px] text-amber-600">+{fmt(extraMonth)} extra</p>}
        </div>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl p-4 text-white" style={{ backgroundColor: "#013144" }}>
          <p className="text-white/70 text-xs">Días trabajados</p>
          <p className="text-3xl font-extrabold">{dayList.length}</p>
        </div>
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs text-gray-400">Pendiente por cobrar</p>
          <p className="text-2xl font-extrabold" style={{ color: "#C2410C" }}>{fmt(pending)}</p>
        </div>
      </div>

      {/* Extra por productividad */}
      <div className="rounded-2xl p-4" style={{ background: "linear-gradient(135deg,#013144,#0e4d63)", color: "#fff" }}>
        <div className="flex items-center gap-2 mb-1">
          <Zap className="w-5 h-5" style={{ color: "#FFCC16" }} />
          <p className="font-bold text-sm">Extra por productividad</p>
          <span className="ml-auto text-2xl font-extrabold" style={{ color: "#FFCC16" }}>{fmt(extraTotal)}</span>
        </div>
        <p className="text-xs text-white/70 mb-2">
          {bonos?.count || 0} actividad(es) adelantada(s) · {fmt(extraToday)} hoy · {fmt(extraWeek)} semana · {fmt(extraMonth)} mes
        </p>
        <p className="text-[11px] text-white/50">Pago extra separado de tu pago base (sale del margen).</p>
      </div>

      {/* Lista por DÍA (pago de jornada, no por trabajo) */}
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase text-gray-400">Ganancias por día</p>
        {dayList.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center">
            <p className="font-semibold text-gray-600">Sin días trabajados</p>
            <p className="text-sm text-gray-400">Tus ganancias por jornada aparecerán aquí.</p>
          </div>
        ) : dayList.map(d => {
          const j = JORNADAS[d.shift] || JORNADAS.jornada_completa;
          return (
            <div key={d.date} className="bg-white rounded-2xl p-3.5 flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm" style={{ color: "#013144" }}>{fmtDate(d.date)}</p>
                <p className="text-xs text-gray-500">
                  {d.count} trabajo{d.count > 1 ? "s" : ""} · {j.label.toLowerCase()}
                  {d.count > 1 && <span className="text-gray-400"> · pago del día</span>}
                </p>
              </div>
              <div className="text-right ml-2 shrink-0">
                <p className="font-extrabold" style={{ color: "#16A34A" }}>{fmt(d.pay)}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: d.paid ? "#DCFCE7" : "#FEF9C3", color: d.paid ? "#15803D" : "#92400E" }}>
                  {d.paid ? "Cobrado" : "Pendiente"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Detalle de bonos */}
      {extraItems.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase text-gray-400">Bonos por adelantar</p>
          {extraItems.map((b, i) => (
            <div key={i} className="bg-white rounded-2xl p-3.5 flex items-center justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm truncate" style={{ color: "#013144" }}>{b.stage_name}</p>
                <p className="text-xs text-gray-500 truncate">{b.project_title}</p>
                <p className="text-xs text-gray-400">{b.date}</p>
              </div>
              <div className="text-right ml-2 shrink-0">
                <p className="font-extrabold" style={{ color: "#C2410C" }}>+{fmt(b.amount)}</p>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#FEF9C3", color: "#92400E" }}>+{b.points} pts</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
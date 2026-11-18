import React, { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Bell, CheckCheck, UserX, CreditCard, Calendar, X, ChevronRight } from "lucide-react";
import moment from "moment";
import AdminSidebar from "../components/AdminSidebar";

// ── Type icons ────────────────────────────────────────────────────────────────
const TYPE_ICON = {
  new_order: "🔔",
  payment: "💰",
  cancellation: "❌",
  alert: "⚠️",
};

// ── Relative time ─────────────────────────────────────────────────────────────
function relTime(date) {
  return moment(date).fromNow();
}

// ── Order Detail Modal ────────────────────────────────────────────────────────
function OrderModal({ order, onClose }) {
  if (!order) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-900 text-lg">Detalle de Orden</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-2 text-sm">
          <p><span className="text-gray-400">Cliente:</span> <span className="font-semibold">{order.client_name}</span></p>
          <p><span className="text-gray-400">Email:</span> {order.client_email}</p>
          <p><span className="text-gray-400">Teléfono:</span> {order.client_phone || "—"}</p>
          <p><span className="text-gray-400">Fecha:</span> {order.service_date} {order.service_time || ""}</p>
          <p><span className="text-gray-400">Dirección:</span> {order.service_address}</p>
          <p><span className="text-gray-400">Técnico:</span> {order.technician_name || "Sin asignar"}</p>
          <p><span className="text-gray-400">Estado:</span> <span className="font-semibold capitalize">{order.status}</span></p>
          <p><span className="text-gray-400">Pago:</span> <span className="font-semibold capitalize">{order.payment_status}</span></p>
          {order.total_price > 0 && (
            <p><span className="text-gray-400">Total:</span> <span className="font-bold text-green-600">${order.total_price.toLocaleString()} MXN</span></p>
          )}
          {order.services?.length > 0 && (
            <div>
              <p className="text-gray-400 mb-1">Servicios:</p>
              <ul className="list-disc list-inside space-y-0.5">
                {order.services.map((s, i) => <li key={i}>{s.service_name}</li>)}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Assign Technician Modal ───────────────────────────────────────────────────
function AssignModal({ order, technicians, onAssign, onClose }) {
  const [selected, setSelected] = useState("");
  if (!order) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full mx-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-gray-900">Asignar Técnico</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-sm text-gray-500 mb-3">Orden de <span className="font-semibold">{order.client_name}</span> — {order.service_date}</p>
        <div className="space-y-2 max-h-48 overflow-y-auto mb-4">
          {technicians.map(t => (
            <label key={t.id} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${selected === t.id ? "border-[#013144] bg-blue-50" : "border-gray-200 hover:bg-gray-50"}`}>
              <input type="radio" name="tech" value={t.id} checked={selected === t.id} onChange={() => setSelected(t.id)} className="accent-[#013144]" />
              <div>
                <p className="font-semibold text-sm">{t.name}</p>
                <p className="text-xs text-gray-400">{t.city} · {t.specialties?.join(", ") || "General"}</p>
              </div>
            </label>
          ))}
        </div>
        <button
          disabled={!selected}
          onClick={() => onAssign(order, technicians.find(t => t.id === selected))}
          className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40"
          style={{ backgroundColor: "#013144" }}>
          Confirmar asignación
        </button>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AdminNotifications() {
  const qc = useQueryClient();
  const [orderModal, setOrderModal] = useState(null);
  const [assignModal, setAssignModal] = useState(null);
  const [pushStatus, setPushStatus] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const [dismissedIds, setDismissedIds] = useState(new Set());
  const [showAll, setShowAll] = useState(false);

  const requestPush = async () => {
    if (typeof Notification === "undefined") return;
    try {
      const perm = await Notification.requestPermission();
      setPushStatus(perm);
    } catch (_) {}
  };

  const today = new Date().toISOString().slice(0, 10);

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ["admin-notifications"],
    queryFn: () => base44.entities.AdminNotification.list("-created_date", 100),
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["admin-orders-notif"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 300),
  });

  const { data: technicians = [] } = useQuery({
    queryKey: ["technicians-active"],
    queryFn: () => base44.entities.Technician.filter({ active: true }),
  });

  // Stats
  const todayOrders = useMemo(() =>
    orders.filter(o => o.service_date === today && o.status === "solicitado").length,
    [orders, today]);

  const noTech = useMemo(() =>
    orders.filter(o => !o.technician_id && o.status === "solicitado"),
    [orders]);

  const pendingPayments = useMemo(() =>
    orders.filter(o => o.payment_status !== "pagado").length,
    [orders]);

  const unreadCount = notifications.filter(n => !n.read).length;

  // Mark all read
  const markAllRead = useMutation({
    mutationFn: async () => {
      // Bulk update de TODAS las no leídas (no solo las 100 cargadas) en una sola llamada.
      await base44.entities.AdminNotification.updateMany({ read: false }, { $set: { read: true } });
    },
    onSuccess: () => {
      setDismissedIds(new Set(notifications.map(n => n.id)));
      qc.invalidateQueries({ queryKey: ["admin-notifications"] });
    },
  });

  // Mark one read
  const markRead = async (notif) => {
    if (!notif.read) await base44.entities.AdminNotification.update(notif.id, { read: true });
    qc.invalidateQueries({ queryKey: ["admin-notifications"] });
    if (notif.order_id) {
      const order = orders.find(o => o.id === notif.order_id);
      if (order) setOrderModal(order);
    }
  };

  // Cerrar (X): oculta INMEDIATAMENTE en pantalla y marca leída después.
  // El cierre NUNCA depende de la red: si el guardado falla, el recuadro ya está cerrado.
  const dismissOne = (e, notif) => {
    e.stopPropagation();
    setDismissedIds(prev => new Set([...prev, notif.id]));
    if (!notif.read) {
      base44.entities.AdminNotification.update(notif.id, { read: true })
        .then(() => qc.invalidateQueries({ queryKey: ["admin-notifications"] }))
        .catch(err => console.error("[AdminNotification] mark read failed:", err));
    }
  };

  const visibleNotifications = notifications.filter(n => showAll ? true : (!n.read && !dismissedIds.has(n.id)));

  // Assign technician
  const assignMutation = useMutation({
    mutationFn: ({ order, tech }) =>
      base44.entities.ServiceOrder.update(order.id, {
        technician_id: tech.id,
        technician_name: tech.name,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-orders-notif"] });
      setAssignModal(null);
    },
  });

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-6 pt-7 pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-extrabold text-gray-900">Notificaciones</h1>
            {unreadCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: "#013144" }}>
                {unreadCount}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              onClick={() => markAllRead.mutate()}
              disabled={markAllRead.isPending}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 bg-white hover:bg-gray-50 transition-all">
              <CheckCheck className="w-4 h-4" /> Marcar todas leídas ({unreadCount})
            </button>
          )}
          <button
            onClick={() => setShowAll(s => !s)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 bg-white hover:bg-gray-50 transition-all">
            {showAll ? "Ver pendientes" : "Ver leídas"}
          </button>
          <button
            onClick={requestPush}
            disabled={pushStatus === "unsupported"}
            title="Aviso emergente del navegador cuando se acepta una cotización (mientras estés en la app)"
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border border-gray-200 bg-white hover:bg-gray-50 transition-all disabled:opacity-50">
            <Bell className="w-4 h-4" />
            {pushStatus === "granted" ? "Avisos activos" : pushStatus === "denied" ? "Avisos bloqueados" : pushStatus === "unsupported" ? "Sin avisos" : "Activar avisos"}
          </button>
        </div>

        <div className="px-6 pb-8 flex gap-6">
          {/* Left: Stats + Notifications */}
          <div className="flex-1 min-w-0 space-y-5">
            {/* Stats */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "Solicitadas hoy", value: todayOrders, icon: Calendar, color: "#013144" },
                { label: "Sin técnico", value: noTech.length, icon: UserX, color: "#DC2626" },
                { label: "Pagos pendientes", value: pendingPayments, icon: CreditCard, color: "#B45309" },
              ].map(({ label, value, icon: Icon, color }) => (
                <div key={label} className="bg-white rounded-xl p-4 flex items-center gap-4"
                  style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }}>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: `${color}15` }}>
                    <Icon className="w-5 h-5" style={{ color }} />
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold" style={{ color }}>{value}</p>
                    <p className="text-xs text-gray-400">{label}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Notifications */}
            <div className="space-y-2">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="bg-white rounded-xl h-16 animate-pulse" />
                ))
              ) : visibleNotifications.length === 0 ? (
                <div className="bg-white rounded-xl p-10 text-center text-gray-400">
                  <Bell className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                  {showAll ? "No hay notificaciones" : "Sin notificaciones pendientes"}
                </div>
              ) : (
                visibleNotifications.map(n => (
                  <div
                    key={n.id}
                    onClick={() => markRead(n)}
                    className="relative flex items-start gap-4 pl-5 pr-12 py-4 rounded-xl cursor-pointer transition-all hover:shadow-sm"
                    style={{
                      backgroundColor: n.read ? "#FFFFFF" : "#FFF9E6",
                      boxShadow: "0 1px 4px rgba(0,0,0,0.06)",
                    }}>
                    {!n.read && (
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-blue-500" />
                    )}
                    <div className="text-xl shrink-0 mt-0.5">
                      {TYPE_ICON[n.type] || "📌"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-gray-900 text-sm">{n.title}</p>
                      <p className="text-sm text-gray-600 leading-snug">{n.message}</p>
                      {n.client_name && <p className="text-xs text-gray-400 mt-0.5">{n.client_name}</p>}
                      {n.amount > 0 && (
                        <p className="text-sm font-bold text-green-600 mt-0.5">${n.amount.toLocaleString()} MXN</p>
                      )}
                      <p className="text-xs text-gray-400 mt-1">{relTime(n.created_date)}</p>
                    </div>
                    <button
                      onClick={(e) => dismissOne(e, n)}
                      className="absolute right-2 top-2 p-2 rounded-lg hover:bg-gray-100 transition-colors"
                      title="Cerrar">
                      <X className="w-4 h-4 text-gray-400 hover:text-gray-700" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Panel: Requieren Atención */}
          <div className="w-72 shrink-0">
            <div className="bg-white rounded-xl overflow-hidden"
              style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="font-bold text-gray-900 text-sm">⚠️ Requieren Atención</p>
                <p className="text-xs text-gray-400">Sin técnico asignado</p>
              </div>

              {noTech.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-gray-500">✅ Todo al día</div>
              ) : (
                <div className="divide-y divide-gray-50 max-h-[65vh] overflow-y-auto">
                  {noTech.map(o => (
                    <div key={o.id} className="px-4 py-3 space-y-1.5">
                      <p className="font-semibold text-sm text-gray-900">{o.client_name}</p>
                      <p className="text-xs text-gray-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> {o.service_date} {o.service_time || ""}
                      </p>
                      {o.services?.[0] && (
                        <p className="text-xs text-gray-400 truncate">{o.services[0].service_name}</p>
                      )}
                      <button
                        onClick={() => setAssignModal(o)}
                        className="w-full py-1.5 rounded-lg text-xs font-bold text-white"
                        style={{ backgroundColor: "#013144" }}>
                        Asignar técnico
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {orderModal && <OrderModal order={orderModal} onClose={() => setOrderModal(null)} />}
      {assignModal && (
        <AssignModal
          order={assignModal}
          technicians={technicians}
          onAssign={(order, tech) => assignMutation.mutate({ order, tech })}
          onClose={() => setAssignModal(null)}
        />
      )}
    </div>
  );
}
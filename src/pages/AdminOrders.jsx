import React, { useState, useMemo, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search, Download, X, MapPin, Mail, Phone,
  Star, Send, Image, RefreshCw, Plus, Calendar, Clock, Trash2, GitBranch, Camera
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AdminSidebar from "../components/AdminSidebar";
import CreateOrderModal from "../components/admin/CreateOrderModal";
import { checkOrderCanComplete } from "@/lib/workProofGate";

// ─── Configs ─────────────────────────────────────────────────────────────────
const STATUS_CFG = {
  solicitado:        { label: "Solicitado",   bg: "#E5E7EB", color: "#374151" },
  confirmado:        { label: "Confirmado",   bg: "#FEF9C3", color: "#92400E" },
  tecnico_en_camino: { label: "En camino",    bg: "#FFEDD5", color: "#C2410C" },
  en_proceso:        { label: "En servicio",  bg: "#DCFCE7", color: "#166534" },
  completado:        { label: "Completado",   bg: "#BBF7D0", color: "#15803D" },
  cancelado:         { label: "Cancelado",    bg: "#FEE2E2", color: "#DC2626" },
};

const PAYMENT_CFG = {
  pagado:     { label: "Pagado",    bg: "#DCFCE7", color: "#15803D" },
  pendiente:  { label: "Pendiente", bg: "#FFEDD5", color: "#C2410C" },
  reembolsado:{ label: "Reemb.",    bg: "#F3E8FF", color: "#7C3AED" },
};

const TABS = [
  { key: "all",              label: "Todos" },
  { key: "solicitado",       label: "Nuevo" },
  { key: "confirmado",       label: "Confirmado" },
  { key: "tecnico_en_camino",label: "En camino" },
  { key: "en_proceso",       label: "En servicio" },
  { key: "completado",       label: "Completado" },
  { key: "cancelado",        label: "Cancelado" },
];

function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] || STATUS_CFG.solicitado;
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  );
}

function PayBadge({ status }) {
  const cfg = PAYMENT_CFG[status] || PAYMENT_CFG.pendiente;
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  );
}

// ─── CSV export ───────────────────────────────────────────────────────────────
function exportCSV(orders) {
  const headers = ["ID","Cliente","Email","Fecha","Hora","Técnico","Servicios","Total","Pago","Estado"];
  const rows = orders.map(o => [
    o.id?.slice(0, 8),
    o.client_name || "",
    o.client_email || "",
    o.service_date || "",
    o.service_time || "",
    o.technician_name || "Sin asignar",
    (o.services || []).map(s => s.service_name).join(" | "),
    o.total_price || 0,
    o.payment_status || "",
    o.status || "",
  ]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = "ordenes.csv"; a.click();
  URL.revokeObjectURL(url);
}

// ─── Assign Tech Modal ────────────────────────────────────────────────────────
function AssignTechModal({ open, technicians, onClose, onAssign }) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Asignar técnico</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 mt-2">
          {technicians.filter(t => t.active).map(t => (
            <button
              key={t.id}
              onClick={() => { onAssign(t); onClose(); }}
              className="w-full flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:border-yellow-400 hover:bg-yellow-50 transition-all text-left"
            >
              <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white text-sm shrink-0"
                style={{ backgroundColor: "#013144" }}>
                {t.name?.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-gray-900">{t.name}</p>
                <div className="flex flex-wrap gap-1 mt-1">
                  {(t.specialties || []).slice(0, 3).map((sp, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{sp}</span>
                  ))}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className="flex items-center gap-0.5 text-sm font-bold text-amber-500">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />{t.average_rating || "—"}
                </span>
                <span className="text-xs text-gray-400">{t.total_jobs || 0} trabajos</span>
              </div>
            </button>
          ))}
          {technicians.filter(t => t.active).length === 0 && (
            <p className="text-center py-6 text-gray-400 text-sm">Sin técnicos activos</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Order Drawer ─────────────────────────────────────────────────────────────
function OrderDrawer({ order, technicians, onClose, onStatusChange, onAssignTech }) {
  const [showAssign, setShowAssign] = useState(false);
  const [gateBlocked, setGateBlocked] = useState(false);
  const navigate = useNavigate();

  const handleStatusSelect = async (status) => {
    if (status === "completado") {
      const check = await checkOrderCanComplete(order.id);
      if (!check.allowed) {
        setGateBlocked(true);
        toast.error("Falta registrar la evidencia del servicio (fotos + firma)");
        return;
      }
    }
    setGateBlocked(false);
    onStatusChange(status);
  };

  if (!order) return null;

  const handleNotify = async () => {
    try {
      await base44.functions.invoke("notifyOrderStatus", {
        event: { type: "update" },
        data: { ...order },
        old_data: {},
        changed_fields: ["technician_id"],
      });
      toast.success("Notificación enviada ✅");
    } catch (e) {
      toast.error("Error: " + e.message);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={onClose} />
      <div className="fixed right-0 top-0 bottom-0 z-50 bg-white flex flex-col overflow-hidden shadow-2xl"
        style={{ width: 420, maxWidth: "95vw" }}>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10"
          style={{ backgroundColor: "#013144" }}>
          <div>
            <p className="text-white font-bold text-sm">Orden #{order.id?.slice(0, 8)}</p>
            <p className="text-white/60 text-xs mt-0.5">{order.service_date} {order.service_time}</p>
          </div>
          <button onClick={onClose} className="text-white/70 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">

          {/* Sin técnico: alerta prominente */}
          {!order.technician_name && (
            <div className="rounded-xl p-4 flex items-center justify-between gap-3"
              style={{ backgroundColor: "#FEF2F2", border: "1px solid #FECACA" }}>
              <div>
                <p className="text-sm font-bold text-red-700">⚠️ Sin técnico asignado</p>
                <p className="text-xs text-red-500 mt-0.5">Esta orden necesita asignación</p>
              </div>
              <button
                onClick={() => setShowAssign(true)}
                className="px-4 py-2 rounded-lg text-white text-xs font-bold shrink-0"
                style={{ backgroundColor: "#DC2626" }}>
                Asignar ahora
              </button>
            </div>
          )}

          {/* Cliente */}
          <section>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Cliente</p>
            <div className="bg-gray-50 rounded-xl p-4 space-y-2">
              <p className="font-bold text-gray-900">{order.client_name || "Sin nombre"}</p>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <Mail className="w-3.5 h-3.5 text-gray-400" />{order.client_email}
              </div>
              {order.client_phone && (
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Phone className="w-3.5 h-3.5 text-gray-400" />{order.client_phone}
                </div>
              )}
              <div className="flex items-start gap-2 text-sm text-gray-600">
                <MapPin className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0" />
                <span>{order.service_address}{order.city ? `, ${order.city}` : ""}</span>
              </div>
            </div>
          </section>

          {/* Servicios */}
          <section>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Servicios</p>
            <div className="bg-gray-50 rounded-xl overflow-hidden">
              {(order.services || []).map((s, i) => (
                <div key={i} className="flex justify-between items-center px-4 py-2.5 border-b border-gray-100 last:border-0">
                  <span className="text-sm text-gray-700">{s.service_name}</span>
                  <span className="text-sm font-bold">${(s.price || 0).toLocaleString()}</span>
                </div>
              ))}
              <div className="flex justify-between px-4 py-2.5 bg-gray-100 font-bold text-sm">
                <span>Total</span>
                <span style={{ color: "#15803D" }}>${(order.total_price || 0).toLocaleString()} MXN</span>
              </div>
            </div>
          </section>

          {/* Técnico */}
          <section>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Técnico</p>
            <div className="bg-gray-50 rounded-xl p-4">
              {order.technician_name ? (
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-900">{order.technician_name}</p>
                  <button onClick={handleNotify}
                    className="flex items-center gap-1 text-xs font-semibold text-white px-3 py-1.5 rounded-lg"
                    style={{ backgroundColor: "#013144" }}>
                    <Send className="w-3 h-3" /> Notificar
                  </button>
                </div>
              ) : (
                <p className="text-sm text-red-500 font-medium">Sin asignar</p>
              )}
              <button
                onClick={() => setShowAssign(true)}
                className="mt-3 text-xs font-semibold underline"
                style={{ color: "#013144" }}>
                {order.technician_name ? "Cambiar técnico →" : "Asignar técnico →"}
              </button>
            </div>
          </section>

          {/* Estado */}
          <section>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Estado</p>
            <Select value={order.status} onValueChange={handleStatusSelect}>
              <SelectTrigger className="rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATUS_CFG).map(([k, v]) => (
                  <SelectItem key={k} value={k}>{v.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {gateBlocked && (
              <div className="mt-2 rounded-xl p-3" style={{ backgroundColor: "#FFF3CD", border: "1px solid #FFCC16" }}>
                <p className="text-xs font-bold text-[#92400E] mb-2">
                  ⚠️ Falta registrar la evidencia del servicio (fotos + firma)
                </p>
                <button
                  onClick={() => navigate(`/WorkProofCapture?order_id=${order.id}`)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg font-bold text-xs"
                  style={{ backgroundColor: "#013144", color: "#FFCC16", minHeight: 44 }}
                >
                  <Camera className="w-4 h-4" /> Registrar evidencia
                </button>
              </div>
            )}
          </section>

          {/* Evidencia (botón en En servicio) */}
          {order.status === "en_proceso" && (
            <section>
              <button
                onClick={() => navigate(`/WorkProofCapture?order_id=${order.id}`)}
                className="w-full flex items-center justify-center gap-2 py-4 rounded-xl font-bold text-sm transition-all active:scale-95"
                style={{ minHeight: 56, backgroundColor: "#FFCC16", color: "#013144" }}
              >
                <Camera className="w-5 h-5" />
                Registrar evidencia y finalizar
              </button>
            </section>
          )}

          {/* Notas técnico */}
          {order.technician_notes && (
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Notas del técnico</p>
              <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-4">{order.technician_notes}</p>
            </section>
          )}

          {/* Rating */}
          {order.client_rating != null && (
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Calificación</p>
              <div className="bg-yellow-50 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-1">
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={`w-4 h-4 ${i < order.client_rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
                  ))}
                  <span className="text-sm font-bold text-gray-700">{order.client_rating}/5</span>
                </div>
                {order.rating_comment && <p className="text-sm text-gray-600 italic">"{order.rating_comment}"</p>}
              </div>
            </section>
          )}

          {/* Fotos */}
          {((order.photos_before?.length > 0) || (order.photos_after?.length > 0)) && (
            <section>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                <Image className="w-3.5 h-3.5" /> Fotos
              </p>
              {order.photos_before?.length > 0 && (
                <div className="mb-2">
                  <p className="text-xs text-gray-400 mb-1">Antes</p>
                  <div className="flex gap-2 flex-wrap">
                    {order.photos_before.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noreferrer">
                        <img src={url} className="w-20 h-20 object-cover rounded-lg border border-gray-200" alt="antes" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
              {order.photos_after?.length > 0 && (
                <div>
                  <p className="text-xs text-gray-400 mb-1">Después</p>
                  <div className="flex gap-2 flex-wrap">
                    {order.photos_after.map((url, i) => (
                      <a key={i} href={url} target="_blank" rel="noreferrer">
                        <img src={url} className="w-20 h-20 object-cover rounded-lg border border-gray-200" alt="después" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <AssignTechModal
        open={showAssign}
        technicians={technicians}
        onClose={() => setShowAssign(false)}
        onAssign={onAssignTech}
      />
    </>
  );
}

const SUPER_ADMIN_EMAIL = "mantenimientosbid@gmail.com";

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AdminOrders() {
  const queryClient = useQueryClient();
  const today = new Date().toISOString().split("T")[0];

  const [search, setSearch]       = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [dateFilter, setDate]     = useState("");
  const [selected, setSelected]   = useState(null);
  const [showAssignFor, setShowAssignFor] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState(null);
  const [migratingPipeline, setMigratingPipeline] = useState(false);

  useEffect(() => {
    base44.auth.me().then(u => setCurrentUserEmail(u?.email || null)).catch(() => {});
  }, []); // order for quick-assign from table

  const { data: orders = [], refetch } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: () => base44.entities.ServiceOrder.list("-created_date", 400),
  });

  const { data: technicians = [] } = useQuery({
    queryKey: ["admin-technicians"],
    queryFn: () => base44.entities.Technician.list("-average_rating", 100),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ServiceOrder.update(id, data),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      setSelected(prev => prev ? { ...prev, ...vars.data } : null);
      toast.success("Actualizado ✅");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.ServiceOrder.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      toast.success("Orden eliminada");
    },
  });

  const handleDelete = (o) => {
    if (window.confirm(`¿Eliminar la orden #${o.id?.slice(0, 8)} de ${o.client_name || "este cliente"}? Esta acción no se puede deshacer.`)) {
      deleteMutation.mutate(o.id);
    }
  };

  const canDelete = currentUserEmail === SUPER_ADMIN_EMAIL;

  const createMutation = useMutation({
    mutationFn: (data) => base44.functions.invoke("createManualOrder", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
      setShowCreateModal(false);
      toast.success("Pedido creado ✅");
    },
    onError: (err) => {
      toast.error("Error al crear: " + (err?.message || "desconocido"));
    },
  });

  const handleCreateOrder = (data) => {
    createMutation.mutate(data);
  };

  const handleMigratePipeline = async () => {
    setMigratingPipeline(true);
    try {
      const res = await base44.functions.invoke("migratePipelineLeads", {});
      const { processed } = res.data;
      if (processed === 0) {
        toast.info("No hay leads pendientes de sincronizar.");
      } else {
        toast.success(`${processed} lead(s) del pipeline sincronizados con órdenes ✅`);
        refetch();
      }
    } catch (e) {
      toast.error("Error al sincronizar: " + e.message);
    } finally {
      setMigratingPipeline(false);
    }
  };

  // Stats for chips
  const nuevos      = orders.filter(o => ["solicitado"].includes(o.status)).length;
  const buscando    = orders.filter(o => o.status === "confirmado").length;
  const enServicio  = orders.filter(o => o.status === "en_proceso").length;
  const completadosHoy = orders.filter(o => o.status === "completado" && o.service_date === today).length;

  // Tab counts
  const countFor = key => key === "all" ? orders.length : orders.filter(o => o.status === key).length;

  // Filtered
  const filtered = useMemo(() => {
    return orders.filter(o => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        o.client_name?.toLowerCase().includes(q) ||
        o.client_email?.toLowerCase().includes(q) ||
        o.service_address?.toLowerCase().includes(q) ||
        o.id?.toLowerCase().includes(q);
      const matchTab  = activeTab === "all" || o.status === activeTab;
      const matchDate = !dateFilter || o.service_date === dateFilter;
      return matchSearch && matchTab && matchDate;
    });
  }, [orders, search, activeTab, dateFilter]);

  const handleStatusChange = (status) => {
    updateMutation.mutate({ id: selected.id, data: { status } });
  };

  const handleAssignTech = (tech) => {
    const orderId = showAssignFor || selected?.id;
    if (!orderId) return;
    updateMutation.mutate({ id: orderId, data: { technician_id: tech.id, technician_name: tech.name } });
    setShowAssignFor(null);
  };

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden md:ml-[220px] pt-16 md:pt-0">

        {/* ── Header ── */}
        <div className="px-6 pt-6 pb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-gray-900 mr-auto">Pedidos</h1>
          <button
            onClick={() => refetch()}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all"
          >
            <RefreshCw className="w-4 h-4" /> Refrescar
          </button>
          <button
            onClick={() => exportCSV(filtered)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all"
          >
            <Download className="w-4 h-4" /> Exportar CSV
          </button>
          <button
            onClick={handleMigratePipeline}
            disabled={migratingPipeline}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 transition-all disabled:opacity-50"
            title="Importar leads programados/en ejecución del pipeline como órdenes"
          >
            <GitBranch className="w-4 h-4" />
            {migratingPipeline ? "Sincronizando..." : "Sync Pipeline"}
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: "#013144" }}
          >
            <Plus className="w-4 h-4" /> Crear Pedido Manual
          </button>
        </div>

        {/* ── Stats chips ── */}
        <div className="px-6 pb-4 flex flex-wrap gap-2">
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#FEF9C3", color: "#92400E" }}>
            🗒 {nuevos} nuevos
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#DBEAFE", color: "#1D4ED8" }}>
            🔵 {buscando} confirmados
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>
            🔧 {enServicio} en servicio
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#BBF7D0", color: "#14532D" }}>
            ✅ {completadosHoy} completados hoy
          </span>
        </div>

        {/* ── Tabs ── */}
        <div className="px-6 border-b border-gray-200 overflow-x-auto">
          <div className="flex gap-0 min-w-max">
            {TABS.map(tab => {
              const isActive = activeTab === tab.key;
              const count = countFor(tab.key);
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className="flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap transition-all border-b-2"
                  style={{
                    borderBottomColor: isActive ? "#013144" : "transparent",
                    color: isActive ? "#013144" : "#9CA3AF",
                    fontWeight: isActive ? 700 : 500,
                  }}
                >
                  {tab.label}
                  <span className="text-xs px-1.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: isActive ? "#013144" : "#E5E7EB",
                      color: isActive ? "#fff" : "#6B7280",
                    }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Filters ── */}
        <div className="px-6 py-3 flex flex-wrap gap-3 items-center bg-white border-b border-gray-100">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por ID, cliente o dirección..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/40"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={e => setDate(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/40"
          />
          {(search || dateFilter) && (
            <button onClick={() => { setSearch(""); setDate(""); }}
              className="text-xs text-gray-400 hover:text-gray-600 underline">
              Limpiar
            </button>
          )}
          <span className="ml-auto text-xs text-gray-400">{filtered.length} resultados</span>
        </div>

        {/* ── Table ── */}
        <div className="flex-1 px-6 py-4 overflow-auto">
          <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-400 uppercase tracking-wide bg-gray-50 border-b border-gray-100">
                    <th className="text-left px-4 py-3 font-semibold">ID</th>
                    <th className="text-left px-4 py-3 font-semibold">Cliente</th>
                    <th className="text-left px-4 py-3 font-semibold">Servicio</th>
                    <th className="text-left px-4 py-3 font-semibold">Fecha / Hora</th>
                    <th className="text-left px-4 py-3 font-semibold">Técnico</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-left px-4 py-3 font-semibold">Precio</th>
                    <th className="text-left px-4 py-3 font-semibold">Pago</th>
                    <th className="text-left px-4 py-3 font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-center py-14 text-gray-400">
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-3xl">📭</span>
                          <p>Sin órdenes</p>
                        </div>
                      </td>
                    </tr>
                  )}
                  {filtered.map(o => (
                    <tr key={o.id} className="border-t border-gray-50 hover:bg-yellow-50/30 transition-colors">
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
                          {o.id?.slice(0, 8)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-gray-900 max-w-[130px] truncate">{o.client_name || "—"}</p>
                        <p className="text-xs text-gray-400 max-w-[130px] truncate">{o.client_email}</p>
                      </td>
                      <td className="px-4 py-3 max-w-[160px]">
                        <p className="text-xs text-gray-600 truncate">
                          {(o.services || []).map(s => s.service_name).join(", ") || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                        <div className="flex items-center gap-1 text-xs">
                          <Calendar className="w-3 h-3" />{o.service_date || "—"}
                        </div>
                        {o.service_time && (
                          <div className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                            <Clock className="w-3 h-3" />{o.service_time}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {o.technician_name
                          ? <span className="text-xs text-gray-700">{o.technician_name}</span>
                          : <span className="text-xs font-medium text-red-500">Sin asignar</span>
                        }
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={o.status} /></td>
                      <td className="px-4 py-3">
                        <span className="font-bold text-sm" style={{ color: "#15803D" }}>
                          ${(o.total_price || 0).toLocaleString()}
                        </span>
                      </td>
                      <td className="px-4 py-3"><PayBadge status={o.payment_status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setSelected(o)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all"
                          >
                            Ver
                          </button>
                          <button
                            onClick={() => { setSelected(o); }}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg text-white transition-all"
                            style={{ backgroundColor: o.technician_name ? "#013144" : "#DC2626" }}
                            onMouseEnter={e => e.currentTarget.style.opacity = "0.85"}
                            onMouseLeave={e => e.currentTarget.style.opacity = "1"}
                          >
                            Asignar
                          </button>
                          {canDelete && (
                            <button
                              onClick={() => handleDelete(o)}
                              className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                              title="Eliminar orden"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Drawer */}
      {selected && (
        <OrderDrawer
          order={selected}
          technicians={technicians}
          onClose={() => setSelected(null)}
          onStatusChange={handleStatusChange}
          onAssignTech={handleAssignTech}
        />
      )}

      {/* Create Order Modal */}
      <CreateOrderModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSave={handleCreateOrder}
        isPending={createMutation.isPending}
      />

      {/* Quick assign from table */}
      {showAssignFor && (
        <AssignTechModal
          open={true}
          technicians={technicians}
          onClose={() => setShowAssignFor(null)}
          onAssign={handleAssignTech}
        />
      )}
    </div>
  );
}
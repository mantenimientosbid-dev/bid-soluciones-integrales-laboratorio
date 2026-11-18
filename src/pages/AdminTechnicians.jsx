import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search, MapPin, Star, Phone, Mail, Plus, X,
  RefreshCw, Briefcase, Pencil, Trash2
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import AdminSidebar from "../components/AdminSidebar";
import EditTechnicianModal from "../components/admin/EditTechnicianModal";
import ProductividadPanel from "../components/admin/ProductividadPanel";

// ─── Configs ──────────────────────────────────────────────────────────────────
const TABS = [
  { key: "all",         label: "Todos" },
  { key: "activo",      label: "Activos" },
  { key: "en_servicio", label: "En Servicio" },
  { key: "inactivo",    label: "Inactivos" },
  { key: "sin_verificar", label: "Sin Verificar" },
];

const ORDER_STATUS = {
  solicitado:        { label: "Solicitado",  bg: "#DBEAFE", color: "#1D4ED8" },
  confirmado:        { label: "Confirmado",  bg: "#FEF9C3", color: "#92400E" },
  tecnico_en_camino: { label: "En camino",   bg: "#FFEDD5", color: "#C2410C" },
  en_proceso:        { label: "En servicio", bg: "#DCFCE7", color: "#166534" },
  completado:        { label: "Completado",  bg: "#BBF7D0", color: "#15803D" },
  cancelado:         { label: "Cancelado",   bg: "#FEE2E2", color: "#DC2626" },
};

// ─── Detail Modal ─────────────────────────────────────────────────────────────
function DetailModal({ tech, onClose }) {
  const { data: orders = [] } = useQuery({
    queryKey: ["tech-orders", tech.id],
    queryFn: () => base44.entities.ServiceOrder.filter({ technician_id: tech.id }, "-service_date", 5),
    enabled: !!tech,
  });

  return (
    <Dialog open={!!tech} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            {tech.photo_url ? (
              <img src={tech.photo_url} alt={tech.name}
                className="w-10 h-10 rounded-full object-cover border border-gray-100" />
            ) : (
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm"
                style={{ backgroundColor: "#013144" }}>
                {tech.name?.charAt(0)}
              </div>
            )}
            <div>
              <p className="font-bold text-gray-900">{tech.name}</p>
              <p className="text-xs text-gray-400 font-normal">{tech.email}</p>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 mt-2">
          {/* Basic info */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            {tech.phone && (
              <div className="flex items-center gap-2 text-gray-600">
                <Phone className="w-3.5 h-3.5 text-gray-400" />{tech.phone}
              </div>
            )}
            {tech.city && (
              <div className="flex items-center gap-2 text-gray-600">
                <MapPin className="w-3.5 h-3.5 text-gray-400" />{tech.city}
              </div>
            )}
            {tech.work_zone && (
              <div className="flex items-center gap-2 text-gray-600">
                <Briefcase className="w-3.5 h-3.5 text-gray-400" />Zona: {tech.work_zone}
              </div>
            )}
            {tech.years_experience != null && (
              <div className="flex items-center gap-2 text-gray-600">
                <Star className="w-3.5 h-3.5 text-gray-400" />{tech.years_experience} años exp.
              </div>
            )}
          </div>

          {/* Verification badges */}
          <div className="flex gap-2 flex-wrap">
            <span className="text-xs font-semibold px-3 py-1 rounded-full"
              style={tech.identity_verified
                ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                : { backgroundColor: "#FEE2E2", color: "#DC2626" }}>
              {tech.identity_verified ? "✅ Identidad verificada" : "❌ Identidad pendiente"}
            </span>
            <span className="text-xs font-semibold px-3 py-1 rounded-full"
              style={tech.background_checked
                ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                : { backgroundColor: "#FEF9C3", color: "#92400E" }}>
              {tech.background_checked ? "✅ Antecedentes OK" : "⚠️ Antecedentes pendientes"}
            </span>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "Rating", value: `⭐ ${tech.average_rating ?? "—"}` },
              { label: "Trabajos", value: tech.total_jobs ?? 0 },
              { label: "Disponibilidad", value: tech.status === "disponible" ? "🟢" : tech.status === "en_servicio" ? "🟠" : "⚫" },
            ].map(({ label, value }) => (
              <div key={label} className="bg-gray-50 rounded-xl p-3 text-center">
                <p className="text-lg font-extrabold text-gray-900">{value}</p>
                <p className="text-xs text-gray-400 mt-0.5">{label}</p>
              </div>
            ))}
          </div>

          {/* Bio */}
          {tech.bio && (
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Bio</p>
              <p className="text-sm text-gray-700 bg-gray-50 rounded-xl p-3">{tech.bio}</p>
            </div>
          )}

          {/* Specialties */}
          {tech.specialties?.length > 0 && (
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Especialidades</p>
              <div className="flex flex-wrap gap-1.5">
                {tech.specialties.map((s, i) => (
                  <span key={i} className="text-xs font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: "#FFCC16", color: "#013144" }}>{s}</span>
                ))}
              </div>
            </div>
          )}

          {/* Certifications */}
          {tech.certifications?.length > 0 && (
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Certificaciones</p>
              <div className="flex flex-wrap gap-1.5">
                {tech.certifications.map((c, i) => (
                  <span key={i} className="text-xs font-medium px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">{c}</span>
                ))}
              </div>
            </div>
          )}

          {/* Historial de cursos / certificaciones */}
          {tech.certification_history?.length > 0 && (
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Historial de cursos</p>
              <div className="space-y-1.5">
                {tech.certification_history.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-blue-50 border border-blue-100">
                    <span className="text-sm font-medium text-gray-800">{c.name}</span>
                    {c.date && <span className="text-xs text-gray-400">{c.date}</span>}
                    {c.notes && <span className="text-xs text-gray-400 truncate">· {c.notes}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tarifas */}
          {(tech.base_rate != null || tech.tarifa_dia_completo != null || tech.tarifa_medio_dia != null || tech.specialty_rates?.length > 0) && (
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Tarifas</p>
              <div className="text-sm space-y-1 bg-gray-50 rounded-xl p-3">
                {tech.base_rate != null && <p>Base: <span className="font-bold">${Number(tech.base_rate).toLocaleString("es-MX")}</span></p>}
                {tech.tarifa_dia_completo != null && <p>Día completo: <span className="font-bold">${Number(tech.tarifa_dia_completo).toLocaleString("es-MX")}</span></p>}
                {tech.tarifa_medio_dia != null && <p>Medio día: <span className="font-bold">${Number(tech.tarifa_medio_dia).toLocaleString("es-MX")}</span></p>}
                {tech.specialty_rates?.map((r, i) => (
                  <p key={i} className="text-gray-600 capitalize">{r.service}: ${Number(r.rate).toLocaleString("es-MX")}</p>
                ))}
              </div>
            </div>
          )}

          {/* GPS */}
          {(tech.lat || tech.lng) && (
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Última ubicación GPS</p>
              <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3 font-mono">
                {tech.lat?.toFixed(6)}, {tech.lng?.toFixed(6)}
                {tech.location_updated_at && <span className="ml-2 text-gray-400 text-xs">— {tech.location_updated_at}</span>}
              </p>
            </div>
          )}

          {/* Recent orders */}
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Últimas 5 órdenes</p>
            {orders.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4 bg-gray-50 rounded-xl">Sin órdenes registradas</p>
            ) : (
              <div className="rounded-xl overflow-hidden border border-gray-100">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-400 uppercase">
                    <tr>
                      <th className="text-left px-3 py-2">Fecha</th>
                      <th className="text-left px-3 py-2">Cliente</th>
                      <th className="text-left px-3 py-2">Total</th>
                      <th className="text-left px-3 py-2">Estado</th>
                      <th className="text-left px-3 py-2">Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map(o => {
                      const s = ORDER_STATUS[o.status] || ORDER_STATUS.solicitado;
                      return (
                        <tr key={o.id} className="border-t border-gray-50 hover:bg-gray-50">
                          <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{o.service_date}</td>
                          <td className="px-3 py-2 font-medium text-gray-800 max-w-[100px] truncate">{o.client_name || o.client_email}</td>
                          <td className="px-3 py-2 font-bold text-green-700">${(o.total_price || 0).toLocaleString()}</td>
                          <td className="px-3 py-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: s.bg, color: s.color }}>{s.label}</span>
                          </td>
                          <td className="px-3 py-2 text-amber-500">{o.client_rating != null ? `⭐ ${o.client_rating}` : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── New Tech Modal ───────────────────────────────────────────────────────────
const emptyForm = {
  name: "", email: "", phone: "", city: "", work_zone: "",
  specialties: "", certifications: "", bio: "", years_experience: "",
  identity_verified: false, background_checked: false, active: true,
};

function NewTechModal({ open, onClose, onSave }) {
  const [form, setForm] = useState(emptyForm);
  const f = k => e => setForm(p => ({ ...p, [k]: e.target.value }));
  const fc = k => e => setForm(p => ({ ...p, [k]: e.target.checked }));

  const handleSave = () => {
    onSave({
      ...form,
      years_experience: form.years_experience ? Number(form.years_experience) : undefined,
      specialties: form.specialties ? form.specialties.split(",").map(s => s.trim()).filter(Boolean) : [],
      certifications: form.certifications ? form.certifications.split(",").map(s => s.trim()).filter(Boolean) : [],
    });
    setForm(emptyForm);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Agregar técnico</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-2">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Nombre *</Label><Input className="mt-1" value={form.name} onChange={f("name")} /></div>
            <div><Label>Email *</Label><Input className="mt-1" value={form.email} onChange={f("email")} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Teléfono</Label><Input className="mt-1" value={form.phone} onChange={f("phone")} /></div>
            <div><Label>Ciudad</Label><Input className="mt-1" value={form.city} onChange={f("city")} /></div>
          </div>
          <div><Label>Zona de trabajo</Label><Input className="mt-1" value={form.work_zone} onChange={f("work_zone")} /></div>
          <div><Label>Especialidades (separadas por coma)</Label><Input className="mt-1" placeholder="Electricidad, Plomería" value={form.specialties} onChange={f("specialties")} /></div>
          <div><Label>Certificaciones (separadas por coma)</Label><Input className="mt-1" value={form.certifications} onChange={f("certifications")} /></div>
          <div><Label>Años de experiencia</Label><Input className="mt-1" type="number" value={form.years_experience} onChange={f("years_experience")} /></div>
          <div><Label>Bio</Label><Textarea className="mt-1" value={form.bio} onChange={f("bio")} /></div>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.identity_verified} onChange={fc("identity_verified")} />
              Identidad verificada
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={form.background_checked} onChange={fc("background_checked")} />
              Antecedentes OK
            </label>
          </div>
          <button
            onClick={handleSave}
            disabled={!form.name || !form.email}
            className="w-full py-2.5 rounded-lg text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#013144" }}>
            Guardar técnico
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Availability badge ───────────────────────────────────────────────────────
function AvailBadge({ status }) {
  const cfg = {
    disponible:    { label: "Disponible",  bg: "#DCFCE7", color: "#15803D" },
    en_servicio:   { label: "En servicio", bg: "#FFEDD5", color: "#C2410C" },
    no_disponible: { label: "Inactivo",    bg: "#F3F4F6", color: "#6B7280" },
  }[status] || { label: status || "—", bg: "#F3F4F6", color: "#6B7280" };
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ backgroundColor: cfg.bg, color: cfg.color }}>
      {cfg.label}
    </span>
  );
}

// ─── Toggle switch ────────────────────────────────────────────────────────────
function Toggle({ checked, onChange }) {
  return (
    <button
      onClick={onChange}
      className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
      style={{ backgroundColor: checked ? "#013144" : "#D1D5DB" }}
    >
      <span
        className="inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform"
        style={{ transform: checked ? "translateX(18px)" : "translateX(2px)" }}
      />
    </button>
  );
}

// ─── GPS Map Modal ─────────────────────────────────────────────────────────────
function GpsMapModal({ technicians, onClose }) {
  const withGps = technicians.filter(t => t.lat && t.lng);
  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>📍 Ubicaciones GPS de técnicos</DialogTitle>
        </DialogHeader>
        <div className="mt-3 space-y-2">
          {withGps.length === 0 ? (
            <p className="text-center py-8 text-gray-400 text-sm">Sin técnicos con GPS activo</p>
          ) : withGps.map(t => (
            <div key={t.id} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-gray-900">{t.name}</p>
                <p className="text-xs text-gray-400 font-mono">{t.lat?.toFixed(5)}, {t.lng?.toFixed(5)}</p>
              </div>
              <a
                href={`https://maps.google.com/?q=${t.lat},${t.lng}`}
                target="_blank" rel="noreferrer"
                className="text-xs font-semibold text-blue-600 hover:underline shrink-0"
              >
                Ver en Maps →
              </a>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function AdminTechnicians() {
  const queryClient = useQueryClient();
  const now = new Date();
  const monthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [search, setSearch]     = useState("");
  const [activeTab, setTab]     = useState("all");
  const [detail, setDetail]     = useState(null);
  const [editTech, setEditTech] = useState(null);
  const [deleteTech, setDeleteTech] = useState(null);
  const [showNew, setShowNew]   = useState(false);
  const [showMap, setShowMap]   = useState(false);

  const { data: technicians = [], refetch } = useQuery({
    queryKey: ["admin-technicians"],
    queryFn: () => base44.entities.Technician.list("-average_rating", 100),
  });

  const { data: orders = [] } = useQuery({
    queryKey: ["admin-tech-orders-month"],
    queryFn: () => base44.entities.ServiceOrder.list("-service_date", 500),
  });

  const { data: rates = [] } = useQuery({
    queryKey: ["OpBiderRate"],
    queryFn: () => base44.entities.OpBiderRate.filter({ active: true }),
  });

  // Tarifa vigente (más reciente por effective_from) por bider
  const rateByBider = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const map = {};
    rates
      .filter(r => !r.effective_from || r.effective_from <= today)
      .sort((a, b) => (b.effective_from || "").localeCompare(a.effective_from || ""))
      .forEach(r => {
        if (!map[r.bider_id]) map[r.bider_id] = r;
      });
    return map;
  }, [rates]);

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Technician.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-technicians"] }),
  });

  const createMutation = useMutation({
    mutationFn: data => base44.entities.Technician.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-technicians"] });
      setShowNew(false);
      toast.success("Técnico agregado ✅");
    },
  });

  const editMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Technician.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-technicians"] });
      toast.success("Técnico actualizado ✅");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: id => base44.entities.Technician.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-technicians"] });
      setDeleteTech(null);
      toast.success("Técnico eliminado");
    },
  });

  // Jobs this month per technician
  const jobsThisMonth = useMemo(() => {
    const map = {};
    orders.forEach(o => {
      if (o.technician_id && o.service_date?.startsWith(monthStr)) {
        map[o.technician_id] = (map[o.technician_id] || 0) + 1;
      }
    });
    return map;
  }, [orders, monthStr]);

  // Stats
  const activos        = technicians.filter(t => t.active).length;
  const enServicio     = technicians.filter(t => t.status === "en_servicio").length;
  const conGps         = technicians.filter(t => t.lat && t.lng).length;
  const sinVerificar   = technicians.filter(t => !t.identity_verified).length;

  // Tab filter function
  const matchTab = (t, tab) => {
    if (tab === "all") return true;
    if (tab === "activo") return t.active;
    if (tab === "en_servicio") return t.status === "en_servicio";
    if (tab === "inactivo") return !t.active;
    if (tab === "sin_verificar") return !t.identity_verified;
    return true;
  };

  const countTab = key => technicians.filter(t => matchTab(t, key)).length;

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return technicians.filter(t => {
      const matchSearch = !q ||
        t.name?.toLowerCase().includes(q) ||
        t.phone?.toLowerCase().includes(q) ||
        (t.specialties || []).some(s => s.toLowerCase().includes(q));
      return matchSearch && matchTab(t, activeTab);
    });
  }, [technicians, search, activeTab]);

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden md:ml-[220px] pt-16 md:pt-0">

        {/* ── Header ── */}
        <div className="px-6 pt-6 pb-4 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-gray-900 mr-auto">Técnicos</h1>
          <button onClick={() => refetch()}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={() => setShowMap(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-all">
            <MapPin className="w-4 h-4" /> Ver mapa GPS
          </button>
          <button onClick={() => setShowNew(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: "#013144" }}>
            <Plus className="w-4 h-4" /> Agregar Técnico
          </button>
        </div>

        {/* ── Stats chips ── */}
        <div className="px-6 pb-4 flex flex-wrap gap-2">
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#FEF9C3", color: "#92400E" }}>
            🟡 {activos} activos
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#DCFCE7", color: "#15803D" }}>
            🟢 {enServicio} en servicio
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#DBEAFE", color: "#1D4ED8" }}>
            🔴 {conGps} con GPS activo
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold"
            style={{ backgroundColor: "#FEE2E2", color: "#DC2626" }}>
            ⚠️ {sinVerificar} sin verificar
          </span>
        </div>

        {/* ── Productividad / Bono / Ranking ── */}
        <ProductividadPanel />

        {/* ── Tabs ── */}
        <div className="px-6 border-b border-gray-200 overflow-x-auto">
          <div className="flex gap-0 min-w-max">
            {TABS.map(tab => {
              const isActive = activeTab === tab.key;
              const count = countTab(tab.key);
              return (
                <button key={tab.key} onClick={() => setTab(tab.key)}
                  className="flex items-center gap-1.5 px-4 py-3 text-sm whitespace-nowrap transition-all border-b-2"
                  style={{
                    borderBottomColor: isActive ? "#013144" : "transparent",
                    color: isActive ? "#013144" : "#9CA3AF",
                    fontWeight: isActive ? 700 : 500,
                  }}>
                  {tab.label}
                  <span className="text-xs px-1.5 py-0.5 rounded-full"
                    style={{ backgroundColor: isActive ? "#013144" : "#E5E7EB", color: isActive ? "#fff" : "#6B7280" }}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Search ── */}
        <div className="px-6 py-3 bg-white border-b border-gray-100">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar por nombre, WhatsApp o especialidad..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/40"
            />
          </div>
        </div>

        {/* ── Table ── */}
        <div className="flex-1 px-6 py-4 overflow-auto">
          <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-gray-400 uppercase tracking-wide bg-gray-50 border-b border-gray-100">
                    <th className="text-left px-4 py-3 font-semibold">Técnico</th>
                    <th className="text-left px-4 py-3 font-semibold">Especialidades</th>
                    <th className="text-left px-4 py-3 font-semibold">Disponibilidad</th>
                    <th className="text-right px-4 py-3 font-semibold">Costo día</th>
                    <th className="text-right px-4 py-3 font-semibold">Costo ½ día</th>
                    <th className="text-center px-4 py-3 font-semibold">GPS</th>
                    <th className="text-center px-4 py-3 font-semibold">Rating</th>
                    <th className="text-center px-4 py-3 font-semibold">Jobs mes</th>
                    <th className="text-center px-4 py-3 font-semibold">Acepta</th>
                    <th className="text-left px-4 py-3 font-semibold">Status</th>
                    <th className="text-left px-4 py-3 font-semibold">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={11} className="text-center py-14 text-gray-400">
                        <div className="flex flex-col items-center gap-2">
                          <span className="text-3xl">👤</span>
                          <p>Sin técnicos que coincidan</p>
                        </div>
                      </td>
                    </tr>
                  )}
                  {filtered.map(tech => (
                    <tr key={tech.id} className="border-t border-gray-50 hover:bg-gray-50/60 transition-colors">
                      {/* Técnico */}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {tech.photo_url ? (
                            <img src={tech.photo_url} alt={tech.name}
                              className="w-9 h-9 rounded-full object-cover shrink-0 border border-gray-200" />
                          ) : (
                            <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                              style={{ backgroundColor: "#013144" }}>
                              {tech.name?.charAt(0)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 truncate max-w-[120px]">{tech.name}</p>
                            <p className="text-xs text-gray-400 truncate max-w-[120px]">{tech.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Especialidades */}
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[160px]">
                          {(tech.specialties || []).slice(0, 3).map((s, i) => (
                            <span key={i} className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                              style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
                              {s}
                            </span>
                          ))}
                          {(tech.specialties?.length || 0) > 3 && (
                            <span className="text-[10px] text-gray-400">+{tech.specialties.length - 3}</span>
                          )}
                        </div>
                      </td>

                      {/* Disponibilidad */}
                      <td className="px-4 py-3"><AvailBadge status={tech.status} /></td>

                      {/* Costo día */}
                      <td className="px-4 py-3 text-right">
                        <span className="font-semibold text-gray-800 text-sm whitespace-nowrap">
                          {tech.tarifa_dia_completo != null
                            ? `$${Number(tech.tarifa_dia_completo).toLocaleString("es-MX", { minimumFractionDigits: 0 })}`
                            : rateByBider[tech.id]?.rate_day != null
                              ? `$${Number(rateByBider[tech.id].rate_day).toLocaleString("es-MX", { minimumFractionDigits: 0 })}`
                              : <span className="text-gray-400 font-normal">—</span>}
                        </span>
                      </td>

                      {/* Costo medio día */}
                      <td className="px-4 py-3 text-right">
                        <span className="font-semibold text-gray-800 text-sm whitespace-nowrap">
                          {tech.tarifa_medio_dia != null
                            ? `$${Number(tech.tarifa_medio_dia).toLocaleString("es-MX", { minimumFractionDigits: 0 })}`
                            : rateByBider[tech.id]?.rate_half_day != null
                              ? `$${Number(rateByBider[tech.id].rate_half_day).toLocaleString("es-MX", { minimumFractionDigits: 0 })}`
                              : <span className="text-gray-400 font-normal">—</span>}
                        </span>
                      </td>

                      {/* GPS */}
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block w-2.5 h-2.5 rounded-full ${tech.lat && tech.lng ? "bg-green-400" : "bg-gray-300"}`} />
                      </td>

                      {/* Rating */}
                      <td className="px-4 py-3 text-center">
                        <span className="font-bold text-amber-500 text-sm">
                          ⭐ {tech.average_rating != null ? Number(tech.average_rating).toFixed(1) : "—"}
                        </span>
                      </td>

                      {/* Jobs mes */}
                      <td className="px-4 py-3 text-center">
                        <span className="font-bold text-gray-800">{jobsThisMonth[tech.id] || 0}</span>
                      </td>

                      {/* Acepta toggle */}
                      <td className="px-4 py-3 text-center">
                        <Toggle
                          checked={!!tech.accepting_orders}
                          onChange={() => updateMutation.mutate({ id: tech.id, data: { accepting_orders: !tech.accepting_orders } })}
                        />
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={tech.active
                            ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                            : { backgroundColor: "#F3F4F6", color: "#6B7280" }}>
                          {tech.active ? "Activo" : "Inactivo"}
                        </span>
                      </td>

                      {/* Acciones */}
                      <td className="px-4 py-3">
                       <div className="flex items-center gap-1">
                         <button
                           onClick={() => setDetail(tech)}
                           className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all">
                           Ver
                         </button>
                         <button
                           onClick={() => setEditTech(tech)}
                           className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all"
                           title="Editar">
                           <Pencil className="w-3.5 h-3.5" />
                         </button>
                         <button
                           onClick={() => updateMutation.mutate({ id: tech.id, data: { active: !tech.active } })}
                           className="px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all"
                           style={tech.active
                             ? { backgroundColor: "#FEE2E2", color: "#DC2626" }
                             : { backgroundColor: "#DCFCE7", color: "#15803D" }}>
                           {tech.active ? "Desactivar" : "Activar"}
                         </button>
                         <button
                           onClick={() => setDeleteTech(tech)}
                           className="p-1.5 rounded-lg border border-red-100 text-red-400 hover:bg-red-50 hover:text-red-600 transition-all"
                           title="Eliminar">
                           <Trash2 className="w-3.5 h-3.5" />
                         </button>
                       </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-gray-400 mt-2 pl-1">{filtered.length} resultados</p>
        </div>
      </div>

      {detail && <DetailModal tech={detail} onClose={() => setDetail(null)} />}
      <NewTechModal open={showNew} onClose={() => setShowNew(false)} onSave={createMutation.mutate} />
      {showMap && <GpsMapModal technicians={technicians} onClose={() => setShowMap(false)} />}
      {editTech && (
        <EditTechnicianModal
          tech={editTech}
          currentRate={rateByBider[editTech.id]}
          onClose={() => setEditTech(null)}
          onSave={async (data) => { await editMutation.mutateAsync({ id: editTech.id, data }); }}
          onRateSaved={() => queryClient.invalidateQueries({ queryKey: ["OpBiderRate"] })}
        />
      )}
      {deleteTech && (
        <Dialog open={!!deleteTech} onOpenChange={() => setDeleteTech(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>¿Eliminar técnico?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-gray-600 mt-2">
              ¿Estás seguro que deseas eliminar a <strong>{deleteTech.name}</strong>? Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => setDeleteTech(null)}
                className="flex-1 py-2.5 rounded-lg text-sm font-semibold border border-gray-200 text-gray-700 hover:bg-gray-50">
                Cancelar
              </button>
              <button
                onClick={() => deleteMutation.mutate(deleteTech.id)}
                disabled={deleteMutation.isPending}
                className="flex-1 py-2.5 rounded-lg text-sm font-bold text-white bg-red-500 hover:bg-red-600 disabled:opacity-60 transition-colors">
                {deleteMutation.isPending ? "Eliminando..." : "Sí, eliminar"}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
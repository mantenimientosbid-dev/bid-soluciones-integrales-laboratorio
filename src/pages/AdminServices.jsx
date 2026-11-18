import React, { useState, useMemo, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus, Pencil, Clock, Zap, Star, ToggleLeft, ToggleRight, Wrench, Trash2
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import AdminSidebar from "../components/AdminSidebar";

// ── Stat Chip ────────────────────────────────────────────────────────────────
function StatChip({ label, value }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-semibold"
      style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
      <span style={{ color: "#013144" }}>{value}</span>
      <span className="text-gray-400 font-normal">{label}</span>
    </div>
  );
}

// ── Empty form ────────────────────────────────────────────────────────────────
const emptyForm = {
  name: "", category_name: "", subcategory: "", description: "",
  client_price: "", internal_tokens: "", estimated_duration_minutes: "",
  difficulty_level: "basico", required_tools: "", common_materials: "",
  requires_quote: false, is_addon: false, active: true, popular: false,
};

// ── Service Form Modal ────────────────────────────────────────────────────────
function ServiceModal({ open, onClose, editing, onSave, categories, isPending }) {
  const [form, setForm] = useState(emptyForm);

  // Sync form when editing changes
  React.useEffect(() => {
    if (editing) {
      setForm({
        name: editing.name || "",
        category_name: editing.category_name || "",
        subcategory: editing.subcategory || "",
        description: editing.description || "",
        client_price: editing.client_price ?? "",
        internal_tokens: editing.internal_tokens ?? "",
        estimated_duration_minutes: editing.estimated_duration_minutes ?? "",
        difficulty_level: editing.difficulty_level || "basico",
        required_tools: editing.required_tools || "",
        common_materials: editing.common_materials || "",
        requires_quote: editing.requires_quote || false,
        is_addon: editing.is_addon || false,
        active: editing.active !== false,
        popular: editing.popular || false,
      });
    } else {
      setForm(emptyForm);
    }
  }, [editing, open]);

  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const fc = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.checked }));
  const fv = (k) => (v) => setForm(p => ({ ...p, [k]: v }));

  const handleSave = () => {
    onSave({
      ...form,
      client_price: Number(form.client_price),
      internal_tokens: form.internal_tokens !== "" ? Number(form.internal_tokens) : undefined,
      estimated_duration_minutes: form.estimated_duration_minutes !== "" ? Number(form.estimated_duration_minutes) : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar servicio" : "Agregar servicio"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          {/* Name */}
          <div>
            <Label>Nombre del servicio</Label>
            <Input className="mt-1 rounded-xl" value={form.name} onChange={f("name")} />
          </div>

          {/* Category + Subcategory */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Categoría</Label>
              <Select value={form.category_name} onValueChange={fv("category_name")}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>
                  {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Subcategoría</Label>
              <Input className="mt-1 rounded-xl" value={form.subcategory} onChange={f("subcategory")} />
            </div>
          </div>

          {/* Price + Tokens + Duration */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Precio ($MXN)</Label>
              <Input type="number" className="mt-1 rounded-xl" value={form.client_price} onChange={f("client_price")} />
            </div>
            <div>
              <Label>Tokens</Label>
              <Input type="number" className="mt-1 rounded-xl" value={form.internal_tokens} onChange={f("internal_tokens")} />
            </div>
            <div>
              <Label>Duración (min)</Label>
              <Input type="number" className="mt-1 rounded-xl" value={form.estimated_duration_minutes} onChange={f("estimated_duration_minutes")} />
            </div>
          </div>

          {/* Difficulty */}
          <div>
            <Label>Dificultad</Label>
            <Select value={form.difficulty_level} onValueChange={fv("difficulty_level")}>
              <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="basico">Básico</SelectItem>
                <SelectItem value="intermedio">Intermedio</SelectItem>
                <SelectItem value="avanzado">Avanzado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Description */}
          <div>
            <Label>Descripción</Label>
            <Textarea className="mt-1 rounded-xl" value={form.description} onChange={f("description")} rows={3} />
          </div>

          {/* Materials + Tools */}
          <div>
            <Label>Materiales comunes</Label>
            <Textarea className="mt-1 rounded-xl" value={form.common_materials} onChange={f("common_materials")} rows={2} />
          </div>
          <div>
            <Label>Herramientas requeridas</Label>
            <Textarea className="mt-1 rounded-xl" value={form.required_tools} onChange={f("required_tools")} rows={2} />
          </div>

          {/* Checkboxes */}
          <div className="flex flex-wrap gap-5">
            {[
              ["popular", "⭐ Popular"],
              ["active", "✅ Activo"],
              ["is_addon", "🔧 Es complemento"],
              ["requires_quote", "💬 Requiere cotización"],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={form[key]} onChange={fc(key)} className="rounded" />
                {label}
              </label>
            ))}
          </div>

          <button
            onClick={handleSave}
            disabled={!form.name || !form.client_price || isPending}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "#013144" }}>
            {isPending ? "Guardando..." : editing ? "Guardar cambios" : "Crear servicio"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Service Card ──────────────────────────────────────────────────────────────
function ServiceCard({ svc, onEdit, onToggleActive, onDelete, canDelete }) {
  return (
    <div className="bg-white rounded-xl flex flex-col overflow-hidden transition-all hover:shadow-md"
      style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.07)" }}>
      {/* Image or icon */}
      <div className="h-32 relative flex items-center justify-center"
        style={{ backgroundColor: "#F4F6F8" }}>
        {svc.image_url ? (
          <img src={svc.image_url} alt={svc.name} className="w-full h-full object-cover" />
        ) : (
          <Wrench className="w-12 h-12 text-gray-300" />
        )}
        {/* Popular badge */}
        {svc.popular && (
          <span className="absolute top-2 left-2 text-xs font-bold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
            Popular
          </span>
        )}
        {/* Active toggle overlay */}
        <button
          onClick={() => onToggleActive(svc)}
          className="absolute top-2 right-2 flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full shadow-sm"
          style={svc.active
            ? { backgroundColor: "#DCFCE7", color: "#15803D" }
            : { backgroundColor: "#F3F4F6", color: "#6B7280" }}>
          {svc.active ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />}
          {svc.active ? "Activo" : "Inactivo"}
        </button>
      </div>

      {/* Body */}
      <div className="p-4 flex flex-col flex-1 gap-2">
        {/* Category badge */}
        {svc.subcategory && (
          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 self-start">
            {svc.subcategory}
          </span>
        )}

        <p className="font-bold text-gray-900 leading-snug">{svc.name}</p>

        {/* Price */}
        <p className="text-xl font-extrabold" style={{ color: "#013144" }}>
          ${(svc.client_price || 0).toLocaleString()} <span className="text-sm font-normal text-gray-400">MXN</span>
        </p>

        {/* Meta */}
        <div className="flex flex-wrap gap-3 text-xs text-gray-500">
          {svc.estimated_duration_minutes > 0 && (
            <span className="flex items-center gap-1"><Clock className="w-3 h-3" />~{svc.estimated_duration_minutes} min</span>
          )}
          {svc.internal_tokens > 0 && (
            <span className="flex items-center gap-1"><Zap className="w-3 h-3" />{svc.internal_tokens} tokens</span>
          )}
          {svc.average_rating > 0 && (
            <span className="flex items-center gap-1 text-amber-500 font-semibold">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />{svc.average_rating}
            </span>
          )}
        </div>

        {/* Edit + Delete buttons */}
        <div className="mt-auto flex gap-2">
          <button
            onClick={() => onEdit(svc)}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-all">
            <Pencil className="w-3.5 h-3.5" /> Editar
          </button>
          {canDelete && (
            <button
              onClick={() => onDelete(svc)}
              className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-sm font-semibold text-red-500 hover:bg-red-50 transition-all">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
const SUPER_ADMIN_EMAIL = "mantenimientosbid@gmail.com";

export default function AdminServices() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("Todos");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [currentUserEmail, setCurrentUserEmail] = useState(null);

  useEffect(() => {
    base44.auth.me().then(u => setCurrentUserEmail(u?.email || null)).catch(() => {});
  }, []);

  const { data: services = [] } = useQuery({
    queryKey: ["admin-services"],
    queryFn: () => base44.entities.Service.list("name", 200),
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Service.create(data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-services"] }); closeModal(); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Service.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["admin-services"] }); closeModal(); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Service.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-services"] }),
  });

  const openNew = () => { setEditing(null); setShowModal(true); };
  const openEdit = (svc) => { setEditing(svc); setShowModal(true); };
  const closeModal = () => { setShowModal(false); setEditing(null); };

  const toggleActive = (svc) => {
    updateMutation.mutate({ id: svc.id, data: { active: !svc.active } });
  };

  const handleSave = (formData) => {
    if (editing) updateMutation.mutate({ id: editing.id, data: formData });
    else createMutation.mutate(formData);
  };

  const handleDelete = (svc) => {
    if (window.confirm(`¿Eliminar el servicio "${svc.name}"? Esta acción no se puede deshacer.`)) {
      deleteMutation.mutate(svc.id);
    }
  };

  const canDelete = currentUserEmail === SUPER_ADMIN_EMAIL;

  // Categories from data
  const categories = useMemo(() => {
    return [...new Set(services.filter(Boolean).map(s => s?.category_name).filter(Boolean))].sort();
  }, [services]);

  // Tabs: Todos + unique categories
  const tabs = ["Todos", ...categories];

  // Filtered services
  const filtered = useMemo(() => {
    const valid = services.filter(Boolean);
    return activeTab === "Todos"
      ? valid
      : valid.filter(s => s?.category_name === activeTab);
  }, [services, activeTab]);

  // Stats
  const activeServices = services.filter(s => s?.active);
  const avgPrice = activeServices.length
    ? Math.round(activeServices.reduce((sum, s) => sum + (s?.client_price || 0), 0) / activeServices.length)
    : 0;
  const validServices = services.filter(Boolean);
  const topService = validServices.length
    ? validServices.reduce((a, b) => ((a?.total_orders || 0) >= (b?.total_orders || 0) ? a : b))
    : null;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-6 pt-7 pb-4 flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-gray-900">Catálogo de Servicios</h1>
          <button
            onClick={openNew}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white"
            style={{ backgroundColor: "#013144" }}>
            <Plus className="w-4 h-4" /> Agregar Servicio
          </button>
        </div>

        <div className="px-6 pb-8 space-y-5">
          {/* Stats */}
          <div className="flex flex-wrap gap-3">
            <StatChip label="servicios activos" value={activeServices.length} />
            <StatChip label="precio promedio" value={`$${avgPrice.toLocaleString()} MXN`} />
            {topService && <StatChip label="más solicitado" value={topService.name} />}
          </div>

          {/* Tabs */}
          <div className="flex gap-1 overflow-x-auto pb-1">
            {tabs.map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className="px-4 py-1.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all"
                style={activeTab === tab
                  ? { backgroundColor: "#013144", color: "#FFCC16" }
                  : { backgroundColor: "#fff", color: "#6B7280", border: "1px solid #E5E7EB" }}>
                {tab}
              </button>
            ))}
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(svc => (
              <ServiceCard
                key={svc.id}
                svc={svc}
                onEdit={openEdit}
                onToggleActive={toggleActive}
                onDelete={handleDelete}
                canDelete={canDelete}
              />
            ))}
          </div>

          {filtered.length === 0 && (
            <div className="text-center py-16 text-gray-400 text-sm">Sin servicios en esta categoría</div>
          )}
        </div>
      </div>

      {/* Modal */}
      <ServiceModal
        open={showModal}
        onClose={closeModal}
        editing={editing}
        onSave={handleSave}
        categories={categories}
        isPending={createMutation.isPending || updateMutation.isPending}
      />
    </div>
  );
}
import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2, Plus, X, Home, MapPin, Ruler, BedDouble, Pencil, Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle
} from "@/components/ui/dialog";

const propertyTypes = [
  { value: "casa", label: "Casa" },
  { value: "departamento", label: "Departamento" },
  { value: "condominio", label: "Condominio" },
  { value: "oficina", label: "Oficina" },
  { value: "restaurante", label: "Restaurante" },
  { value: "consultorio", label: "Consultorio" },
  { value: "tienda", label: "Tienda" },
  { value: "airbnb", label: "Airbnb" },
];

const typeIcons = { casa: Home, departamento: Building2, oficina: Building2, restaurante: Building2 };

export default function MyProperties() {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingProp, setEditingProp] = useState(null);
  const [form, setForm] = useState({ name: "", property_type: "", address: "", city: "", zip_code: "", square_meters: "", rooms: "", notes: "" });

  useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);

  const { data: properties = [], isLoading } = useQuery({
    queryKey: ["my-properties", user?.email],
    queryFn: () => base44.entities.Property.filter({ owner_email: user.email }),
    enabled: !!user?.email,
  });

  const createMutation = useMutation({
    mutationFn: (data) => base44.entities.Property.create({ ...data, owner_email: user.email }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["my-properties"] }); closeForm(); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Property.update(id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["my-properties"] }); closeForm(); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.Property.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-properties"] }),
  });

  const openEdit = (prop) => {
    setEditingProp(prop);
    setForm({
      name: prop.name || "",
      property_type: prop.property_type || "",
      address: prop.address || "",
      city: prop.city || "",
      zip_code: prop.zip_code || "",
      square_meters: prop.square_meters || "",
      rooms: prop.rooms || "",
      notes: prop.notes || "",
    });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingProp(null);
    setForm({ name: "", property_type: "", address: "", city: "", zip_code: "", square_meters: "", rooms: "", notes: "" });
  };

  const handleSubmit = () => {
    const data = { ...form, square_meters: form.square_meters ? Number(form.square_meters) : undefined, rooms: form.rooms ? Number(form.rooms) : undefined };
    if (editingProp) {
      updateMutation.mutate({ id: editingProp.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-[#0A1628]">Mis propiedades</h1>
          <p className="text-gray-500 mt-1">Registra tus inmuebles para un servicio más rápido</p>
        </div>
        <Button onClick={() => setShowForm(true)} className="bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl">
          <Plus className="w-4 h-4 mr-2" /> Agregar
        </Button>
      </div>

      {properties.length === 0 && !isLoading ? (
        <div className="text-center py-20">
          <Building2 className="w-14 h-14 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-700 mb-1">Sin propiedades</h3>
          <p className="text-gray-500 mb-4">Registra tu primera propiedad para agilizar tus servicios</p>
          <Button onClick={() => setShowForm(true)} variant="outline" className="rounded-xl">
            <Plus className="w-4 h-4 mr-2" /> Agregar propiedad
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {properties.map((prop) => {
            const Icon = typeIcons[prop.property_type] || Building2;
            return (
              <motion.div
                key={prop.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                      <Icon className="w-5 h-5 text-[#2563EB]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-[#0A1628] text-sm">{prop.name}</h3>
                      <Badge variant="secondary" className="text-xs mt-0.5">{prop.property_type}</Badge>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(prop)} className="p-1.5 hover:bg-gray-50 rounded-lg">
                      <Pencil className="w-3.5 h-3.5 text-gray-400" />
                    </button>
                    <button onClick={() => deleteMutation.mutate(prop.id)} className="p-1.5 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-sm text-gray-500">
                  <MapPin className="w-3.5 h-3.5" />
                  <span className="truncate">{prop.address}</span>
                </div>
                {prop.city && <p className="text-xs text-gray-400 ml-5">{prop.city}</p>}
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Form Dialog */}
      <Dialog open={showForm} onOpenChange={closeForm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingProp ? "Editar propiedad" : "Nueva propiedad"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label>Nombre</Label>
              <Input placeholder="Ej: Mi Casa" value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="mt-1 rounded-xl" />
            </div>
            <div>
              <Label>Tipo</Label>
              <Select value={form.property_type} onValueChange={v => setForm({...form, property_type: v})}>
                <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                <SelectContent>
                  {propertyTypes.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Dirección</Label>
              <Input placeholder="Calle, número, colonia" value={form.address} onChange={e => setForm({...form, address: e.target.value})} className="mt-1 rounded-xl" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Ciudad</Label>
                <Input value={form.city} onChange={e => setForm({...form, city: e.target.value})} className="mt-1 rounded-xl" />
              </div>
              <div>
                <Label>C.P.</Label>
                <Input value={form.zip_code} onChange={e => setForm({...form, zip_code: e.target.value})} className="mt-1 rounded-xl" />
              </div>
            </div>
            <div>
              <Label>Notas</Label>
              <Textarea placeholder="Instrucciones de acceso, etc." value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} className="mt-1 rounded-xl" />
            </div>
            <Button
              onClick={handleSubmit}
              disabled={!form.name || !form.address || !form.property_type || createMutation.isPending || updateMutation.isPending}
              className="w-full h-12 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl font-semibold"
            >
              {editingProp ? "Guardar cambios" : "Agregar propiedad"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
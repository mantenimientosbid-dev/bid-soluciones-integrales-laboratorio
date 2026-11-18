import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { HardHat, Plus, Search, Pencil, Trash2 } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import BidCrudModal from "@/components/bidos/BidCrudModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FIELDS = [
  { key: "full_name", label: "Nombre completo", full: true },
  { key: "email", label: "Email" },
  { key: "phone", label: "Teléfono" },
  { key: "specialty", label: "Especialidad", type: "select", options: ["plomeria", "electricidad", "pintura", "impermeabilizacion", "carpinteria", "cerrajeria", "mantenimiento_general", "general"], default: "general" },
  { key: "status", label: "Estatus", type: "select", options: ["activo", "inactivo", "suspendido"], default: "activo" },
  { key: "city_name", label: "Ciudad" },
  { key: "hire_date", label: "Fecha de ingreso" },
  { key: "technician_id", label: "ID de técnico (opcional)" },
  { key: "notes", label: "Notas", type: "textarea", full: true },
];

const STATUS_COLOR = {
  activo: "bg-green-100 text-green-700",
  inactivo: "bg-gray-100 text-gray-500",
  suspendido: "bg-red-100 text-red-600",
};

export default function BidOSBiders() {
  const qc = useQueryClient();
  const { data: biders = [], isLoading } = useQuery({
    queryKey: ["bidos-biders"],
    queryFn: () => base44.entities.Bider.list("-created_date", 500),
  });
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return biders.filter(b =>
      b.full_name?.toLowerCase().includes(q) || b.email?.toLowerCase().includes(q) || b.specialty?.toLowerCase().includes(q)
    );
  }, [biders, search]);

  const openNew = () => { setEditing(null); setForm({}); setModalOpen(true); };
  const openEdit = (b) => { setEditing(b); setForm(b); setModalOpen(true); };

  const save = async () => {
    setSaving(true);
    try {
      if (editing) await base44.entities.Bider.update(editing.id, form);
      else await base44.entities.Bider.create(form);
      qc.invalidateQueries({ queryKey: ["bidos-biders"] });
      setModalOpen(false);
    } finally { setSaving(false); }
  };

  const remove = async (b) => {
    if (!confirm(`¿Eliminar a ${b.full_name}?`)) return;
    await base44.entities.Bider.delete(b.id);
    qc.invalidateQueries({ queryKey: ["bidos-biders"] });
  };

  return (
    <BidOSPage title="Biders" subtitle="Maestro de trabajadores BID OS" icon={HardHat}
      action={<Button onClick={openNew} style={{ backgroundColor: "#013144", color: "white" }}><Plus className="w-4 h-4 mr-1" />Nuevo</Button>}>
      <div className="mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar por nombre, email o especialidad..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Nombre</th>
              <th className="text-left px-4 py-3 font-semibold">Especialidad</th>
              <th className="text-left px-4 py-3 font-semibold">Teléfono</th>
              <th className="text-left px-4 py-3 font-semibold">Ciudad</th>
              <th className="text-left px-4 py-3 font-semibold">Estatus</th>
              <th className="text-right px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(b => (
              <tr key={b.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{b.full_name}</td>
                <td className="px-4 py-3 text-gray-600 capitalize">{b.specialty || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{b.phone || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{b.city_name || "—"}</td>
                <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs capitalize ${STATUS_COLOR[b.status] || "bg-gray-100"}`}>{b.status || "—"}</span></td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(b)} className="p-1.5 rounded hover:bg-gray-200"><Pencil className="w-4 h-4 text-gray-600" /></button>
                  <button onClick={() => remove(b)} className="p-1.5 rounded hover:bg-red-50"><Trash2 className="w-4 h-4 text-red-500" /></button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin biders"}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <BidCrudModal open={modalOpen} onOpenChange={setModalOpen} title={editing ? "Editar bider" : "Nuevo bider"}
        fields={FIELDS} values={form} onChange={setForm} onSave={save} saving={saving} />
    </BidOSPage>
  );
}
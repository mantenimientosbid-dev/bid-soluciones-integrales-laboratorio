import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { MapPin, Plus, Search, Pencil, Trash2 } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import BidCrudModal from "@/components/bidos/BidCrudModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FIELDS = [
  { key: "name", label: "Ciudad", full: true },
  { key: "state", label: "Estado" },
  { key: "code", label: "Código corto" },
  { key: "country", label: "País", default: "México" },
  { key: "active", label: "Activo", type: "select", options: ["true", "false"], default: "true" },
];

export default function BidOSCities() {
  const qc = useQueryClient();
  const { data: cities = [], isLoading } = useQuery({
    queryKey: ["bidos-cities"],
    queryFn: () => base44.entities.City.list("name", 200),
  });
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return cities.filter(c =>
      c.name?.toLowerCase().includes(q) || c.state?.toLowerCase().includes(q) || c.code?.toLowerCase().includes(q)
    );
  }, [cities, search]);

  const openNew = () => { setEditing(null); setForm({ country: "México" }); setModalOpen(true); };
  const openEdit = (c) => { setEditing(c); setForm({ ...c, active: String(c.active ?? true) }); setModalOpen(true); };

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form, active: form.active === "true" || form.active === true };
      if (editing) await base44.entities.City.update(editing.id, payload);
      else await base44.entities.City.create(payload);
      qc.invalidateQueries({ queryKey: ["bidos-cities"] });
      setModalOpen(false);
    } finally { setSaving(false); }
  };

  const remove = async (c) => {
    if (!confirm(`¿Eliminar la ciudad ${c.name}?`)) return;
    await base44.entities.City.delete(c.id);
    qc.invalidateQueries({ queryKey: ["bidos-cities"] });
  };

  return (
    <BidOSPage title="Ciudades" subtitle="Regiones y sucursales BID OS" icon={MapPin}
      action={<Button onClick={openNew} style={{ backgroundColor: "#013144", color: "white" }}><Plus className="w-4 h-4 mr-1" />Nueva</Button>}>
      <div className="mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar ciudad, estado o código..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[520px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Ciudad</th>
              <th className="text-left px-4 py-3 font-semibold">Estado</th>
              <th className="text-left px-4 py-3 font-semibold">Código</th>
              <th className="text-left px-4 py-3 font-semibold">País</th>
              <th className="text-left px-4 py-3 font-semibold">Activa</th>
              <th className="text-right px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(c => (
              <tr key={c.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{c.name}</td>
                <td className="px-4 py-3 text-gray-600">{c.state || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{c.code || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{c.country || "México"}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs ${c.active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                    {c.active ? "Sí" : "No"}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-gray-200"><Pencil className="w-4 h-4 text-gray-600" /></button>
                  <button onClick={() => remove(c)} className="p-1.5 rounded hover:bg-red-50"><Trash2 className="w-4 h-4 text-red-500" /></button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin ciudades"}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <BidCrudModal open={modalOpen} onOpenChange={setModalOpen} title={editing ? "Editar ciudad" : "Nueva ciudad"}
        fields={FIELDS} values={form} onChange={setForm} onSave={save} saving={saving} />
    </BidOSPage>
  );
}
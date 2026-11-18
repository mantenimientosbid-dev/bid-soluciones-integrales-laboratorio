import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Truck, Plus, Search, Pencil, Trash2, FileUp } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import BidCrudModal from "@/components/bidos/BidCrudModal";
import ImportarPreciosModal from "@/components/bidos/ImportarPreciosModal";
import FichasTecnicasSection from "@/components/bidos/FichasTecnicasSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FIELDS = [
  { key: "name", label: "Proveedor", full: true },
  { key: "contact_name", label: "Contacto" },
  { key: "phone", label: "Teléfono" },
  { key: "email", label: "Email" },
  { key: "category", label: "Categoría" },
  { key: "city_name", label: "Ciudad" },
  { key: "payment_terms", label: "Condiciones de pago" },
  { key: "active", label: "Activo", type: "select", options: ["true", "false"], default: "true" },
  { key: "notes", label: "Notas", type: "textarea", full: true },
];

export default function BidOSSuppliers() {
  const qc = useQueryClient();
  const { data: suppliers = [], isLoading } = useQuery({
    queryKey: ["bidos-suppliers"],
    queryFn: () => base44.entities.Supplier.list("-created_date", 500),
  });
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return suppliers.filter(s =>
      s.name?.toLowerCase().includes(q) || s.contact_name?.toLowerCase().includes(q) || s.category?.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const openNew = () => { setEditing(null); setForm({ active: "true" }); setModalOpen(true); };
  const openEdit = (s) => { setEditing(s); setForm({ ...s, active: String(s.active ?? true) }); setModalOpen(true); };

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form, active: form.active === "true" || form.active === true };
      if (editing) await base44.entities.Supplier.update(editing.id, payload);
      else await base44.entities.Supplier.create(payload);
      qc.invalidateQueries({ queryKey: ["bidos-suppliers"] });
      setModalOpen(false);
    } finally { setSaving(false); }
  };

  const remove = async (s) => {
    if (!confirm(`¿Eliminar al proveedor ${s.name}?`)) return;
    await base44.entities.Supplier.delete(s.id);
    qc.invalidateQueries({ queryKey: ["bidos-suppliers"] });
  };

  return (
    <BidOSPage title="Proveedores" subtitle="Directorio de proveedores BID OS" icon={Truck}
      action={<div className="flex gap-2">
        <Button onClick={() => setImportOpen(true)} variant="outline" style={{ borderColor: "#013144", color: "#013144" }}><FileUp className="w-4 h-4 mr-1" />Importar lista</Button>
        <Button onClick={openNew} style={{ backgroundColor: "#013144", color: "white" }}><Plus className="w-4 h-4 mr-1" />Nuevo</Button>
      </div>}>
      <div className="mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar proveedor, contacto o categoría..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Proveedor</th>
              <th className="text-left px-4 py-3 font-semibold">Contacto</th>
              <th className="text-left px-4 py-3 font-semibold">Teléfono</th>
              <th className="text-left px-4 py-3 font-semibold">Categoría</th>
              <th className="text-left px-4 py-3 font-semibold">Ciudad</th>
              <th className="text-right px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(s => (
              <tr key={s.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{s.name}</td>
                <td className="px-4 py-3 text-gray-600">{s.contact_name || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{s.phone || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{s.category || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{s.city_name || "—"}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(s)} className="p-1.5 rounded hover:bg-gray-200"><Pencil className="w-4 h-4 text-gray-600" /></button>
                  <button onClick={() => remove(s)} className="p-1.5 rounded hover:bg-red-50"><Trash2 className="w-4 h-4 text-red-500" /></button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin proveedores"}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <BidCrudModal open={modalOpen} onOpenChange={setModalOpen} title={editing ? "Editar proveedor" : "Nuevo proveedor"}
        fields={FIELDS} values={form} onChange={setForm} onSave={save} saving={saving} />
      <FichasTecnicasSection />
      <ImportarPreciosModal open={importOpen} onOpenChange={setImportOpen} />
    </BidOSPage>
  );
}
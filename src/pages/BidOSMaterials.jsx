import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Package, Plus, Search, Pencil, Trash2, FileUp } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import BidCrudModal from "@/components/bidos/BidCrudModal";
import ImportarPreciosModal from "@/components/bidos/ImportarPreciosModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FIELDS = [
  { key: "name", label: "Material", full: true },
  { key: "sku", label: "SKU" },
  { key: "category", label: "Categoría" },
  { key: "unit", label: "Unidad", type: "select", options: ["pieza", "metro", "kg", "litro", "bolsa", "caja", "rollo", "m2", "m3"] },
  { key: "cost_unit", label: "Costo unitario (MXN)", type: "number" },
  { key: "supplier_name", label: "Proveedor preferido" },
  { key: "min_stock", label: "Stock mínimo", type: "number", default: 0 },
  { key: "active", label: "Activo", type: "select", options: ["true", "false"], default: "true" },
  { key: "notes", label: "Notas", type: "textarea", full: true },
];

export default function BidOSMaterials() {
  const qc = useQueryClient();
  const { data: materials = [], isLoading } = useQuery({
    queryKey: ["bidos-materials"],
    queryFn: () => base44.entities.MaterialItem.list("-created_date", 500),
  });
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return materials.filter(m =>
      m.name?.toLowerCase().includes(q) || m.sku?.toLowerCase().includes(q) || m.category?.toLowerCase().includes(q)
    );
  }, [materials, search]);

  const openNew = () => { setEditing(null); setForm({ active: "true", min_stock: 0 }); setModalOpen(true); };
  const openEdit = (m) => { setEditing(m); setForm({ ...m, active: String(m.active ?? true) }); setModalOpen(true); };

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form, active: form.active === "true" || form.active === true };
      if (editing) await base44.entities.MaterialItem.update(editing.id, payload);
      else await base44.entities.MaterialItem.create(payload);
      qc.invalidateQueries({ queryKey: ["bidos-materials"] });
      setModalOpen(false);
    } finally { setSaving(false); }
  };

  const remove = async (m) => {
    if (!confirm(`¿Eliminar el material ${m.name}?`)) return;
    await base44.entities.MaterialItem.delete(m.id);
    qc.invalidateQueries({ queryKey: ["bidos-materials"] });
  };

  return (
    <BidOSPage title="Materiales" subtitle="Catálogo maestro de materiales BID OS" icon={Package}
      action={<div className="flex gap-2">
        <Button onClick={() => setImportOpen(true)} variant="outline" style={{ borderColor: "#013144", color: "#013144" }}><FileUp className="w-4 h-4 mr-1" />Importar lista</Button>
        <Button onClick={openNew} style={{ backgroundColor: "#013144", color: "white" }}><Plus className="w-4 h-4 mr-1" />Nuevo</Button>
      </div>}>
      <div className="mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar material, SKU o categoría..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Material</th>
              <th className="text-left px-4 py-3 font-semibold">SKU</th>
              <th className="text-left px-4 py-3 font-semibold">Categoría</th>
              <th className="text-left px-4 py-3 font-semibold">Unidad</th>
              <th className="text-right px-4 py-3 font-semibold">Costo</th>
              <th className="text-left px-4 py-3 font-semibold">Proveedor</th>
              <th className="text-right px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(m => (
              <tr key={m.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{m.name}</td>
                <td className="px-4 py-3 text-gray-500">{m.sku || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{m.category || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{m.unit || "—"}</td>
                <td className="px-4 py-3 text-right text-gray-600">${(m.cost_unit || 0).toLocaleString()}</td>
                <td className="px-4 py-3 text-gray-600">{m.supplier_name || "—"}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(m)} className="p-1.5 rounded hover:bg-gray-200"><Pencil className="w-4 h-4 text-gray-600" /></button>
                  <button onClick={() => remove(m)} className="p-1.5 rounded hover:bg-red-50"><Trash2 className="w-4 h-4 text-red-500" /></button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin materiales"}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <BidCrudModal open={modalOpen} onOpenChange={setModalOpen} title={editing ? "Editar material" : "Nuevo material"}
        fields={FIELDS} values={form} onChange={setForm} onSave={save} saving={saving} />
      <ImportarPreciosModal open={importOpen} onOpenChange={setImportOpen} />
    </BidOSPage>
  );
}
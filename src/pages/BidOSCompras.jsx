import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { ShoppingCart, Plus, Search, Pencil, Trash2 } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import PurchaseOrderModal from "@/components/bidos/PurchaseOrderModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATUS_COLOR = {
  borrador: "bg-gray-100 text-gray-600",
  enviada: "bg-blue-100 text-blue-700",
  recibida_parcial: "bg-amber-100 text-amber-700",
  recibida: "bg-green-100 text-green-700",
  cancelada: "bg-red-100 text-red-600",
};

export default function BidOSCompras() {
  const qc = useQueryClient();
  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["bidos-purchase-orders"],
    queryFn: () => base44.entities.PurchaseOrder.list("-order_date", 500),
  });
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return orders.filter(o =>
      o.supplier_name?.toLowerCase().includes(q) || o.project_name?.toLowerCase().includes(q) || o.folio?.toLowerCase().includes(q)
    );
  }, [orders, search]);

  const openNew = () => { setEditing(null); setModalOpen(true); };
  const openEdit = (o) => { setEditing(o); setModalOpen(true); };

  const save = async (payload) => {
    if (editing) await base44.entities.PurchaseOrder.update(editing.id, payload);
    else {
      const count = orders.length;
      const folio = `OC-${new Date().toISOString().slice(2, 7).replace("-", "")}-${String(count + 1).padStart(3, "0")}`;
      await base44.entities.PurchaseOrder.create({ ...payload, folio });
    }
    qc.invalidateQueries({ queryKey: ["bidos-purchase-orders"] });
  };

  const remove = async (o) => {
    if (!confirm(`¿Eliminar la orden de compra ${o.folio || ""}?`)) return;
    await base44.entities.PurchaseOrder.delete(o.id);
    qc.invalidateQueries({ queryKey: ["bidos-purchase-orders"] });
  };

  return (
    <BidOSPage title="Compras" subtitle="Órdenes de compra BID OS" icon={ShoppingCart}
      action={<Button onClick={openNew} style={{ backgroundColor: "#013144", color: "white" }}><Plus className="w-4 h-4 mr-1" />Nueva orden</Button>}>
      <div className="mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar por folio, proveedor o proyecto..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Folio</th>
              <th className="text-left px-4 py-3 font-semibold">Proveedor</th>
              <th className="text-left px-4 py-3 font-semibold">Proyecto</th>
              <th className="text-left px-4 py-3 font-semibold">Fecha</th>
              <th className="text-right px-4 py-3 font-semibold">Total</th>
              <th className="text-left px-4 py-3 font-semibold">Estatus</th>
              <th className="text-right px-4 py-3 font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(o => (
              <tr key={o.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-3 font-medium text-gray-900">{o.folio || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{o.supplier_name || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{o.project_name || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{o.order_date || "—"}</td>
                <td className="px-4 py-3 text-right text-gray-900 font-semibold">${(o.total || 0).toLocaleString()}</td>
                <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs ${STATUS_COLOR[o.status] || "bg-gray-100"}`}>{o.status || "—"}</span></td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(o)} className="p-1.5 rounded hover:bg-gray-200"><Pencil className="w-4 h-4 text-gray-600" /></button>
                  <button onClick={() => remove(o)} className="p-1.5 rounded hover:bg-red-50"><Trash2 className="w-4 h-4 text-red-500" /></button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin órdenes de compra"}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <PurchaseOrderModal open={modalOpen} onOpenChange={setModalOpen} editing={editing} onSave={save} />
    </BidOSPage>
  );
}
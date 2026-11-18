import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Boxes, Search, ArrowDownUp, AlertTriangle } from "lucide-react";
import BidOSPage from "@/components/bidos/BidOSPage";
import InventoryMovementModal from "@/components/bidos/InventoryMovementModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function BidOSInventario() {
  const qc = useQueryClient();
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["bidos-inventory"],
    queryFn: () => base44.entities.InventoryItem.list("-last_updated", 500),
  });
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [presetItem, setPresetItem] = useState(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return items.filter(i =>
      i.material_name?.toLowerCase().includes(q) || i.city_name?.toLowerCase().includes(q) || i.sku?.toLowerCase().includes(q) || i.warehouse?.toLowerCase().includes(q)
    );
  }, [items, search]);

  const openNewMovement = () => { setPresetItem(null); setModalOpen(true); };
  const openItemMovement = (item) => { setPresetItem(item); setModalOpen(true); };

  const onDone = () => {
    qc.invalidateQueries({ queryKey: ["bidos-inventory"] });
    qc.invalidateQueries({ queryKey: ["bidos-inventory-movements"] });
  };

  const lowStock = items.filter(i => (i.quantity_on_hand || 0) <= (i.min_stock || 0));

  return (
    <BidOSPage title="Inventario" subtitle="Existencias por ciudad y almacén" icon={Boxes}
      action={<Button onClick={openNewMovement} style={{ backgroundColor: "#013144", color: "white" }}><ArrowDownUp className="w-4 h-4 mr-1" />Movimiento</Button>}>
      {lowStock.length > 0 && (
        <div className="mb-4 flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{lowStock.length} material(es) con stock bajo el mínimo</span>
        </div>
      )}
      <div className="mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input placeholder="Buscar material, SKU, ciudad o almacén..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[680px]">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Material</th>
              <th className="text-left px-4 py-3 font-semibold">SKU</th>
              <th className="text-left px-4 py-3 font-semibold">Ciudad</th>
              <th className="text-left px-4 py-3 font-semibold">Almacén</th>
              <th className="text-right px-4 py-3 font-semibold">Existencia</th>
              <th className="text-right px-4 py-3 font-semibold">Mínimo</th>
              <th className="text-right px-4 py-3 font-semibold">Acción</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(i => {
              const low = (i.quantity_on_hand || 0) <= (i.min_stock || 0);
              return (
                <tr key={i.id} className="border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{i.material_name}</td>
                  <td className="px-4 py-3 text-gray-500">{i.sku || "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{i.city_name || "—"}</td>
                  <td className="px-4 py-3 text-gray-600">{i.warehouse || "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={`font-semibold ${low ? "text-amber-600" : "text-gray-900"}`}>
                      {i.quantity_on_hand || 0} {i.unit || ""}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-gray-500">{i.min_stock || 0}</td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => openItemMovement(i)}>
                      <ArrowDownUp className="w-3.5 h-3.5 mr-1" />Mover
                    </Button>
                  </td>
                </tr>
              );
            })}
            {!filtered.length && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-gray-400">{isLoading ? "Cargando..." : "Sin items de inventario. Registra un movimiento para crear."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <InventoryMovementModal open={modalOpen} onOpenChange={setModalOpen} presetItem={presetItem} onDone={onDone} />
    </BidOSPage>
  );
}